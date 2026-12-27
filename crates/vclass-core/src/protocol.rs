//! The line protocol the desktop launcher speaks to the core process.
//!
//! One JSON request per line in, one JSON response per line out, always with the same `id` the caller
//! sent. Errors are values, never a closed pipe: a bad request leaves the process serving the next one.

use serde::{Deserialize, Serialize};

use crate::store::{
    AuditEntry, CommandChange, PutCommand, PutOutcome, SaveRequest, SavedSession, SessionSummary,
    StoredCommand, VerifyReport,
};

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum Request {
    Health,
    Save { session: SaveRequest },
    Load { session: String },
    List,
    Delete { session: String },
    Verify { session: String },
    Audit { limit: Option<i64> },
    /// The teacher's saved book, as records the app wrote (see `commands_put` for the merge rules).
    CommandsList,
    CommandsPut { commands: Vec<PutCommand> },
    CommandsDelete { command: String },
    CommandsHistory { limit: Option<i64> },
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "ok", rename_all = "snake_case")]
pub enum Body {
    Health { schema_version: i64 },
    Saved { session: SavedSession },
    Loaded { session: SavedSession, snapshot: String, tape: Option<String> },
    Listed { sessions: Vec<SessionSummary> },
    Deleted { removed: bool },
    Verified { report: VerifyReport },
    Audit { entries: Vec<AuditEntry> },
    Commands { commands: Vec<StoredCommand> },
    CommandsStored { outcomes: Vec<PutOutcome> },
    CommandDeleted { removed: bool },
    CommandHistory { changes: Vec<CommandChange> },
}

/// `{"ok": "...", ...}` on success, `{"error": "..."}` on refusal — both always carry the request id.
#[derive(Debug, Clone, Serialize)]
#[serde(untagged)]
pub enum Reply {
    Ok(Body),
    Err(Failure),
}

#[derive(Debug, Clone, Serialize)]
pub struct Response {
    pub id: u64,
    #[serde(flatten)]
    pub reply: Reply,
}

#[derive(Debug, Clone, Serialize)]
pub struct Failure {
    pub error: String,
}
