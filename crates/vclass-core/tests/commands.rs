//! The teacher's command book on disk: durability, the version rules that stop two windows clobbering
//! each other, and the v1 → v2 migration of a classroom file written by the previous build.

use rusqlite::Connection;
use tempfile::TempDir;
use vclass_core::store::{PutCommand, Store, StoreError};

fn db(dir: &TempDir) -> std::path::PathBuf {
    dir.path().join("classroom.sqlite")
}

fn command(id: &str, version: i64, label: &str) -> PutCommand {
    PutCommand {
        command_id: id.to_string(),
        version,
        body: format!(
            r#"{{"command_id":"{id}","version":{version},"name_en":"{label}","enabled":true,"scope":"teacher"}}"#
        ),
        expected_version: None,
    }
}

#[test]
fn a_book_written_once_comes_back_after_reopening_the_file() {
    let dir = TempDir::new().unwrap();
    {
        let mut store = Store::open(db(&dir)).unwrap();
        let outcomes = store
            .put_commands(&[command("MATH.BOTH_SIDES", 1, "multiply both sides"), command("BOARD.CLEAR_LAST", 2, "erase last")])
            .unwrap();
        assert_eq!(outcomes.len(), 2);
        assert!(outcomes.iter().all(|o| o.status == "stored"));
    }

    let store = Store::open(db(&dir)).unwrap();
    let book = store.list_commands().unwrap();
    assert_eq!(book.len(), 2);
    assert_eq!(book[0].command_id, "BOARD.CLEAR_LAST");
    assert_eq!(book[0].version, 2);
    assert!(book[0].enabled);
    assert_eq!(book[0].scope, "teacher");
    assert!(book[1].body.contains("multiply both sides"));
}

#[test]
fn a_newer_version_replaces_the_stored_one_and_is_recorded() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.put_commands(&[command("MATH.BOTH_SIDES", 1, "first wording")]).unwrap();
    let outcomes = store.put_commands(&[command("MATH.BOTH_SIDES", 2, "second wording")]).unwrap();
    assert_eq!(outcomes[0].status, "stored");
    assert_eq!(outcomes[0].version, 2);

    let book = store.list_commands().unwrap();
    assert!(book[0].body.contains("second wording"));

    let history = store.command_history(10).unwrap();
    assert_eq!(history.len(), 2);
    assert_eq!(history[0].action, "put");
    assert_eq!(history[0].version, 2);
}

#[test]
fn an_older_version_is_refused_without_touching_the_stored_words() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.put_commands(&[command("MATH.BOTH_SIDES", 5, "current")]).unwrap();
    let outcomes = store.put_commands(&[command("MATH.BOTH_SIDES", 3, "stale window")]).unwrap();
    assert_eq!(outcomes[0].status, "stale");
    assert_eq!(outcomes[0].version, 5, "the caller is told what is actually stored");

    let book = store.list_commands().unwrap();
    assert!(book[0].body.contains("current"));
    assert_eq!(store.command_history(10).unwrap().len(), 1, "a refused write leaves no history");
}

#[test]
fn writing_the_same_record_twice_is_idempotent() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.put_commands(&[command("A.B", 1, "same")]).unwrap();
    let outcomes = store.put_commands(&[command("A.B", 1, "same")]).unwrap();
    assert_eq!(outcomes[0].status, "unchanged");
    assert_eq!(store.command_history(10).unwrap().len(), 1);
}

#[test]
fn the_same_version_with_different_words_is_refused_so_an_edit_cannot_be_lost() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.put_commands(&[command("A.B", 2, "the teacher's words")]).unwrap();
    let err = store.put_commands(&[command("A.B", 2, "silently different")]).unwrap_err();
    assert!(matches!(err, StoreError::InvalidCommand(_)), "got {err:?}");
    assert!(store.list_commands().unwrap()[0].body.contains("the teacher's words"));
}

#[test]
fn a_write_that_names_the_wrong_current_version_is_refused() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.put_commands(&[command("A.B", 2, "v2")]).unwrap();
    let mut stale = command("A.B", 3, "v3 from a window that saw v1");
    stale.expected_version = Some(1);
    let err = store.put_commands(&[stale]).unwrap_err();
    assert!(matches!(err, StoreError::StaleRevision { expected: 1, found: 2 }), "got {err:?}");
    assert_eq!(store.list_commands().unwrap()[0].version, 2);
}

#[test]
fn invalid_ids_and_oversized_records_never_reach_the_file() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    for bad in ["lower.case", "with space", "new\nline", ""] {
        let mut item = command("X.Y", 1, "x");
        item.command_id = bad.to_string();
        assert!(matches!(store.put_commands(&[item]).unwrap_err(), StoreError::InvalidCommand(_)), "{bad}");
    }
    let mut huge = command("BIG.ONE", 1, "x");
    huge.body = format!(r#"{{"note":"{}"}}"#, "ক".repeat(10_000));
    assert!(matches!(store.put_commands(&[huge]).unwrap_err(), StoreError::InvalidCommand(_)));
    assert!(store.list_commands().unwrap().is_empty());
}

#[test]
fn deleting_a_command_is_recorded_and_deleting_again_is_a_no_op() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.put_commands(&[command("A.B", 1, "keep me")]).unwrap();
    assert!(store.delete_command("A.B").unwrap());
    assert!(!store.delete_command("A.B").unwrap());
    assert!(store.list_commands().unwrap().is_empty());
    let history = store.command_history(10).unwrap();
    assert_eq!(history[0].action, "delete");
    assert_eq!(history[0].command_id, "A.B");
}

#[test]
fn a_classroom_file_written_by_the_previous_build_is_migrated_not_rejected() {
    let dir = TempDir::new().unwrap();
    let path = db(&dir);
    {
        // A v1 file: sessions exist, no commands tables, user_version = 1.
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch(
            r#"
            CREATE TABLE sessions (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL, revision INTEGER NOT NULL, snapshot TEXT NOT NULL,
                tape TEXT, checksum TEXT NOT NULL
            );
            CREATE TABLE session_events (
                session_id TEXT NOT NULL, seq INTEGER NOT NULL, at INTEGER NOT NULL, revision INTEGER NOT NULL,
                frame_checksum TEXT NOT NULL, chain_checksum TEXT NOT NULL,
                PRIMARY KEY (session_id, seq)
            );
            CREATE TABLE audit (
                id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL,
                session_id TEXT, detail TEXT
            );
            INSERT INTO sessions VALUES ('class-old', 'Class from yesterday', 1, 2, 1, '{"objects":[]}', NULL, 'abc');
            PRAGMA user_version = 1;
            "#,
        )
        .unwrap();
    }

    let mut store = Store::open(&path).unwrap();
    assert_eq!(store.schema_version().unwrap(), vclass_core::store::SCHEMA_VERSION);
    let (session, snapshot, _) = store.load("class-old").unwrap().unwrap();
    assert_eq!(session.title, "Class from yesterday");
    assert_eq!(snapshot, r#"{"objects":[]}"#);
    store.put_commands(&[command("AFTER.MIGRATION", 1, "works")]).unwrap();
    assert_eq!(store.list_commands().unwrap().len(), 1);
}

#[test]
fn a_file_from_a_newer_build_is_refused_instead_of_damaged() {
    let dir = TempDir::new().unwrap();
    let path = db(&dir);
    {
        let conn = Connection::open(&path).unwrap();
        conn.pragma_update(None, "user_version", 99).unwrap();
    }
    let err = match Store::open(&path) {
        Err(e) => e,
        Ok(_) => panic!("a newer schema must be refused"),
    };
    assert!(matches!(err, StoreError::InvalidId(_)), "got {err:?}");
}
