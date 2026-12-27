//! SQLite store: saved classes, the append-only snapshot log, its hash chain, and the audit trail.
//!
//! One writer per class is the repository invariant, so a save may name the revision it expects to
//! replace. A second window that is out of date gets [`StoreError::StaleRevision`] instead of silently
//! overwriting the newer class.

use std::fmt;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// Bump only with a migration step in [`migrate`].
pub const SCHEMA_VERSION: i64 = 1;

/// A board snapshot is a few kilobytes; anything this large is a bug, not a class.
pub const MAX_SNAPSHOT_BYTES: usize = 4 * 1024 * 1024;
pub const MAX_ID_LEN: usize = 128;
pub const MAX_TITLE_LEN: usize = 200;

/// Snapshots kept per class. The newest ones are what a teacher can reopen; older ones are pruned so a
/// term of autosaves does not grow without limit. Verification reports when the head was pruned.
pub const RETAINED_EVENTS: i64 = 200;

#[derive(Debug)]
pub enum StoreError {
    InvalidId(String),
    InvalidTitle,
    SnapshotTooLarge(usize),
    SnapshotNotJson(String),
    SnapshotNotObject,
    StaleRevision { expected: i64, found: i64 },
    NotFound(String),
    Sqlite(rusqlite::Error),
    Io(std::io::Error),
}

impl fmt::Display for StoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            StoreError::InvalidId(why) => write!(f, "invalid session id: {why}"),
            StoreError::InvalidTitle => write!(f, "title is empty or longer than {MAX_TITLE_LEN} characters"),
            StoreError::SnapshotTooLarge(n) => {
                write!(f, "snapshot is {n} bytes, the limit is {MAX_SNAPSHOT_BYTES}")
            }
            StoreError::SnapshotNotJson(why) => write!(f, "snapshot is not JSON: {why}"),
            StoreError::SnapshotNotObject => write!(f, "snapshot must be a JSON object"),
            StoreError::StaleRevision { expected, found } => write!(
                f,
                "this window expected revision {expected} but the class is at {found}; reload before saving"
            ),
            StoreError::NotFound(id) => write!(f, "no saved class {id}"),
            StoreError::Sqlite(e) => write!(f, "database error: {e}"),
            StoreError::Io(e) => write!(f, "storage error: {e}"),
        }
    }
}

impl std::error::Error for StoreError {}

impl From<rusqlite::Error> for StoreError {
    fn from(e: rusqlite::Error) -> Self {
        StoreError::Sqlite(e)
    }
}

impl From<std::io::Error> for StoreError {
    fn from(e: std::io::Error) -> Self {
        StoreError::Io(e)
    }
}

/// What the app asks to store. `snapshot` and `tape` are the JSON the app already produced.
#[derive(Debug, Clone, Deserialize)]
pub struct SaveRequest {
    pub id: String,
    pub title: String,
    pub snapshot: String,
    #[serde(default)]
    pub tape: Option<String>,
    /// The revision this window last saw. `None` means "write regardless" (a new class).
    #[serde(default)]
    pub expected_revision: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SavedSession {
    pub id: String,
    pub title: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub revision: i64,
    pub checksum: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SessionSummary {
    pub id: String,
    pub title: String,
    pub updated_at: i64,
    pub revision: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct VerifyReport {
    pub session_id: String,
    pub revision: i64,
    pub retained_events: i64,
    /// The retained part of the log hashes to the checksum the class claims.
    pub chain_ok: bool,
    /// Older snapshots were pruned, so the chain is checked from the oldest retained frame.
    pub pruned_head: bool,
    pub stored_checksum: String,
    pub recomputed_checksum: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AuditEntry {
    pub id: i64,
    pub at: i64,
    pub action: String,
    pub session_id: Option<String>,
    pub detail: Option<String>,
}

pub struct Store {
    conn: Connection,
}

impl Store {
    /// Opens (or creates) the classroom database and applies migrations.
    pub fn open(path: impl AsRef<Path>) -> Result<Self, StoreError> {
        let path = path.as_ref();
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent)?;
            }
        }
        let conn = Connection::open(path)?;
        Self::prepare(conn)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, StoreError> {
        Self::prepare(Connection::open_in_memory()?)
    }

    fn prepare(conn: Connection) -> Result<Self, StoreError> {
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "synchronous", "FULL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        let mut store = Store { conn };
        store.migrate()?;
        Ok(store)
    }

    /// Forward-only migrations keyed by `user_version`, matching the SQL convention in
    /// `infrastructure/database/schema/`.
    fn migrate(&mut self) -> Result<(), StoreError> {
        let current: i64 = self.conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
        if current > SCHEMA_VERSION {
            return Err(StoreError::InvalidId(format!(
                "database schema {current} is newer than this build ({SCHEMA_VERSION})"
            )));
        }
        if current < 1 {
            let tx = self.conn.transaction()?;
            tx.execute_batch(
                r#"
                CREATE TABLE IF NOT EXISTS sessions (
                    id         TEXT PRIMARY KEY,
                    title      TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL,
                    revision   INTEGER NOT NULL,
                    snapshot   TEXT NOT NULL,
                    tape       TEXT,
                    checksum   TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS session_events (
                    session_id TEXT NOT NULL,
                    seq        INTEGER NOT NULL,
                    at         INTEGER NOT NULL,
                    revision   INTEGER NOT NULL,
                    frame_checksum TEXT NOT NULL,
                    chain_checksum TEXT NOT NULL,
                    PRIMARY KEY (session_id, seq),
                    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
                );
                CREATE TABLE IF NOT EXISTS audit (
                    id         INTEGER PRIMARY KEY AUTOINCREMENT,
                    at         INTEGER NOT NULL,
                    action     TEXT NOT NULL,
                    session_id TEXT,
                    detail     TEXT
                );
                "#,
            )?;
            tx.pragma_update(None, "user_version", SCHEMA_VERSION)?;
            tx.commit()?;
        }
        Ok(())
    }

    pub fn schema_version(&self) -> Result<i64, StoreError> {
        Ok(self.conn.pragma_query_value(None, "user_version", |row| row.get(0))?)
    }

    /// Writes one snapshot of a class. Returns the new revision and the chain checksum.
    pub fn save(&mut self, req: &SaveRequest) -> Result<SavedSession, StoreError> {
        validate_id(&req.id)?;
        let title = req.title.trim();
        if title.is_empty() || title.chars().count() > MAX_TITLE_LEN {
            return Err(StoreError::InvalidTitle);
        }
        validate_json_object(&req.snapshot)?;
        let tape = match &req.tape {
            Some(raw) => {
                serde_json::from_str::<serde_json::Value>(raw)
                    .map_err(|e| StoreError::SnapshotNotJson(e.to_string()))?;
                Some(raw.as_str())
            }
            None => None,
        };

        let at = now_ms();
        let tx = self.conn.transaction()?;

        let existing: Option<(i64, i64, String)> = tx
            .query_row(
                "SELECT revision, created_at, checksum FROM sessions WHERE id = ?1",
                params![req.id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()?;

        let (current_revision, created_at, prev_checksum) = match existing {
            Some((revision, created_at, checksum)) => (revision, created_at, checksum),
            None => (0, at, String::new()),
        };

        if let Some(expected) = req.expected_revision {
            if expected != current_revision {
                return Err(StoreError::StaleRevision { expected, found: current_revision });
            }
        }

        let revision = current_revision + 1;
        let frame = frame_checksum(&req.snapshot, tape);
        let checksum = link_checksum(&prev_checksum, &frame, &req.id, revision);

        tx.execute(
            r#"
            INSERT INTO sessions (id, title, created_at, updated_at, revision, snapshot, tape, checksum)
            VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                updated_at = excluded.updated_at,
                revision = excluded.revision,
                snapshot = excluded.snapshot,
                tape = excluded.tape,
                checksum = excluded.checksum
            "#,
            params![req.id, title, created_at, revision, req.snapshot, tape, checksum],
        )?;
        tx.execute(
            "INSERT INTO session_events (session_id, seq, at, revision, frame_checksum, chain_checksum)
             VALUES (?1, ?2, ?3, ?3, ?4, ?5)",
            params![req.id, revision, at, frame, checksum],
        )?;
        tx.execute(
            "DELETE FROM session_events WHERE session_id = ?1 AND seq <= ?2",
            params![req.id, revision - RETAINED_EVENTS],
        )?;
        tx.execute(
            "INSERT INTO audit (at, action, session_id, detail) VALUES (?1, 'save', ?2, ?3)",
            params![at, req.id, format!("revision {revision}")],
        )?;
        tx.commit()?;

        Ok(SavedSession {
            id: req.id.clone(),
            title: title.to_string(),
            created_at,
            updated_at: at,
            revision,
            checksum,
        })
    }

    /// The stored snapshot plus the tape, exactly as the app wrote it.
    pub fn load(&self, id: &str) -> Result<Option<(SavedSession, String, Option<String>)>, StoreError> {
        validate_id(id)?;
        let row = self
            .conn
            .query_row(
                "SELECT id, title, created_at, updated_at, revision, checksum, snapshot, tape FROM sessions WHERE id = ?1",
                params![id],
                |row| {
                    Ok((
                        SavedSession {
                            id: row.get(0)?,
                            title: row.get(1)?,
                            created_at: row.get(2)?,
                            updated_at: row.get(3)?,
                            revision: row.get(4)?,
                            checksum: row.get(5)?,
                        },
                        row.get::<_, String>(6)?,
                        row.get::<_, Option<String>>(7)?,
                    ))
                },
            )
            .optional()?;
        Ok(row)
    }

    /// Newest first. The app hides its own crash-recovery slot; the store keeps every row.
    pub fn list(&self) -> Result<Vec<SessionSummary>, StoreError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, title, updated_at, revision FROM sessions ORDER BY updated_at DESC, id ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(SessionSummary {
                id: row.get(0)?,
                title: row.get(1)?,
                updated_at: row.get(2)?,
                revision: row.get(3)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn delete(&mut self, id: &str) -> Result<bool, StoreError> {
        validate_id(id)?;
        let at = now_ms();
        let tx = self.conn.transaction()?;
        let removed = tx.execute("DELETE FROM sessions WHERE id = ?1", params![id])?;
        if removed > 0 {
            tx.execute(
                "INSERT INTO audit (at, action, session_id, detail) VALUES (?1, 'delete', ?2, NULL)",
                params![at, id],
            )?;
        }
        tx.commit()?;
        Ok(removed > 0)
    }

    /// Checks the retained log: every frame's chain link recomputes, the sequence is contiguous, and the
    /// stored class snapshot still hashes to the head frame. An edited snapshot or a rewritten checksum
    /// shows up as `chain_ok: false`. Frames pruned by [`RETAINED_EVENTS`] cannot be recomputed, so the
    /// report says the head was pruned rather than pretending to have checked them.
    pub fn verify(&self, id: &str) -> Result<VerifyReport, StoreError> {
        validate_id(id)?;
        let (revision, stored_checksum, snapshot, tape): (i64, String, String, Option<String>) = self
            .conn
            .query_row(
                "SELECT revision, checksum, snapshot, tape FROM sessions WHERE id = ?1",
                params![id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .optional()?
            .ok_or_else(|| StoreError::NotFound(id.to_string()))?;

        let mut stmt = self.conn.prepare(
            "SELECT seq, frame_checksum, chain_checksum FROM session_events WHERE session_id = ?1 ORDER BY seq ASC",
        )?;
        let events: Vec<(i64, String, String)> = stmt
            .query_map(params![id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
            .collect::<Result<_, _>>()?;

        if events.is_empty() {
            return Ok(VerifyReport {
                session_id: id.to_string(),
                revision,
                retained_events: 0,
                chain_ok: false,
                pruned_head: false,
                stored_checksum,
                recomputed_checksum: String::new(),
            });
        }

        let pruned_head = events[0].0 > 1;
        let mut previous = String::new();
        let mut expected_seq = events[0].0;
        let mut contiguous = true;
        let mut links_ok = true;
        for (seq, frame, chain) in &events {
            if *seq != expected_seq {
                contiguous = false;
            }
            expected_seq = seq + 1;
            // the first frame of a complete log chains from nothing, so it can be checked from the start
            let checkable = !previous.is_empty() || *seq == 1;
            if checkable && &link_checksum(&previous, frame, id, *seq) != chain {
                links_ok = false;
            }
            previous = chain.clone();
        }

        let head_frame = frame_checksum(&snapshot, tape.as_deref());
        let head = events.last().expect("non-empty");
        let head_intact = head_frame == head.1;
        let head_chain_matches = head.2 == stored_checksum;

        Ok(VerifyReport {
            session_id: id.to_string(),
            revision,
            retained_events: events.len() as i64,
            chain_ok: contiguous && links_ok && head_intact && head_chain_matches,
            pruned_head,
            stored_checksum,
            recomputed_checksum: head_frame,
        })
    }

    pub fn audit_tail(&self, limit: i64) -> Result<Vec<AuditEntry>, StoreError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, at, action, session_id, detail FROM audit ORDER BY id DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit.max(1)], |row| {
            Ok(AuditEntry {
                id: row.get(0)?,
                at: row.get(1)?,
                action: row.get(2)?,
                session_id: row.get(3)?,
                detail: row.get(4)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }
}

/// Hash of one snapshot (plus its tape), so editing a stored snapshot is detectable without keeping a
/// second copy of it.
fn frame_checksum(snapshot: &str, tape: Option<&str>) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"vclass-frame-v1\n");
    hasher.update(snapshot.as_bytes());
    hasher.update(b"\n");
    hasher.update(tape.unwrap_or("").as_bytes());
    hex(hasher.finalize().as_slice())
}

/// A frame's place in the log: depends on the frame before it, so the order of saved snapshots is
/// itself part of the proof.
fn link_checksum(previous: &str, frame: &str, id: &str, seq: i64) -> String {
    let mut hasher = Sha256::new();
    hasher.update(previous.as_bytes());
    hasher.update(b"\n");
    hasher.update(frame.as_bytes());
    hasher.update(b"\n");
    hasher.update(id.as_bytes());
    hasher.update(b"\n");
    hasher.update(seq.to_string().as_bytes());
    hex(hasher.finalize().as_slice())
}

fn hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push_str(&format!("{b:02x}"));
    }
    out
}

fn validate_id(id: &str) -> Result<(), StoreError> {
    if id.is_empty() {
        return Err(StoreError::InvalidId("empty".into()));
    }
    if id.chars().count() > MAX_ID_LEN {
        return Err(StoreError::InvalidId("too long".into()));
    }
    if id == "." || id == ".." {
        return Err(StoreError::InvalidId("path segment".into()));
    }
    let ok = id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':'));
    if !ok {
        return Err(StoreError::InvalidId("use letters, digits, '-', '_', '.', ':'".into()));
    }
    Ok(())
}

fn validate_json_object(raw: &str) -> Result<(), StoreError> {
    if raw.len() > MAX_SNAPSHOT_BYTES {
        return Err(StoreError::SnapshotTooLarge(raw.len()));
    }
    match serde_json::from_str::<serde_json::Value>(raw) {
        Ok(serde_json::Value::Object(_)) => Ok(()),
        Ok(_) => Err(StoreError::SnapshotNotObject),
        Err(e) => Err(StoreError::SnapshotNotJson(e.to_string())),
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}
