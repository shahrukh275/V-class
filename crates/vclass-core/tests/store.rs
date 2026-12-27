//! Real SQLite files on a real filesystem: no in-memory shortcuts where durability matters.

use vclass_core::store::{SaveRequest, Store, StoreError, MAX_SNAPSHOT_BYTES};
use tempfile::TempDir;

fn db(dir: &TempDir) -> std::path::PathBuf {
    dir.path().join("classroom.sqlite")
}

fn save(id: &str, title: &str, marker: &str) -> SaveRequest {
    SaveRequest {
        id: id.to_string(),
        title: title.to_string(),
        snapshot: format!(r#"{{"objects":[{{"id":"WB-000001","label":"{marker}"}}]}}"#),
        tape: None,
        expected_revision: None,
    }
}

#[test]
fn a_saved_class_comes_back_byte_for_byte() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    let request = save("class-1", "Class one", "প্রথম লাইন");
    let saved = store.save(&request).unwrap();
    assert_eq!(saved.revision, 1);
    assert_eq!(saved.title, "Class one");

    let (session, snapshot, tape) = store.load("class-1").unwrap().unwrap();
    assert_eq!(session.revision, 1);
    assert_eq!(snapshot, request.snapshot);
    assert!(tape.is_none());
}

#[test]
fn saving_again_advances_the_revision_and_keeps_created_at() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    let first = store.save(&save("class-1", "Class one", "a")).unwrap();
    let second = store.save(&save("class-1", "Class one (edited)", "b")).unwrap();
    assert_eq!(second.revision, 2);
    assert_eq!(second.created_at, first.created_at);
    assert!(second.updated_at >= first.updated_at);
    assert_ne!(first.checksum, second.checksum);

    let (session, snapshot, _) = store.load("class-1").unwrap().unwrap();
    assert_eq!(session.title, "Class one (edited)");
    assert!(snapshot.contains("\"b\""));
}

#[test]
fn a_stale_window_cannot_overwrite_a_newer_class() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.save(&save("class-1", "Class one", "a")).unwrap();
    store.save(&save("class-1", "Class one", "b")).unwrap();

    let mut stale = save("class-1", "old window", "c");
    stale.expected_revision = Some(1);
    match store.save(&stale) {
        Err(StoreError::StaleRevision { expected, found }) => {
            assert_eq!((expected, found), (1, 2));
        }
        other => panic!("expected a stale revision, got {other:?}"),
    }

    let (session, snapshot, _) = store.load("class-1").unwrap().unwrap();
    assert_eq!(session.revision, 2, "the rejected write must leave the class untouched");
    assert!(snapshot.contains("\"b\""));
}

#[test]
fn the_expected_revision_is_accepted_when_it_matches() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.save(&save("class-1", "Class one", "a")).unwrap();
    let mut next = save("class-1", "Class one", "b");
    next.expected_revision = Some(1);
    assert_eq!(store.save(&next).unwrap().revision, 2);
}

#[test]
fn verify_accepts_an_untouched_class() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.save(&save("class-1", "Class one", "a")).unwrap();
    store.save(&save("class-1", "Class one", "b")).unwrap();

    let report = store.verify("class-1").unwrap();
    assert!(report.chain_ok, "{report:?}");
    assert_eq!(report.revision, 2);
    assert_eq!(report.retained_events, 2);
    assert!(!report.pruned_head);
}

#[test]
fn verify_sees_an_edited_snapshot() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.save(&save("class-1", "Class one", "a")).unwrap();
    drop(store);

    // someone edits the stored class outside the app — exactly what the chain is for
    let conn = rusqlite::Connection::open(db(&dir)).unwrap();
    conn.execute(
        "UPDATE sessions SET snapshot = '{\"objects\":[]}' WHERE id = 'class-1'",
        [],
    )
    .unwrap();
    drop(conn);

    let store = Store::open(db(&dir)).unwrap();
    let report = store.verify("class-1").unwrap();
    assert!(!report.chain_ok, "{report:?}");
    assert_ne!(report.stored_checksum, report.recomputed_checksum);
}

#[test]
fn verify_sees_a_rewritten_log_row() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.save(&save("class-1", "Class one", "a")).unwrap();
    store.save(&save("class-1", "Class one", "b")).unwrap();
    drop(store);

    let conn = rusqlite::Connection::open(db(&dir)).unwrap();
    conn.execute(
        "UPDATE session_events SET frame_checksum = 'forged' WHERE session_id = 'class-1' AND seq = 1",
        [],
    )
    .unwrap();
    drop(conn);

    let store = Store::open(db(&dir)).unwrap();
    let report = store.verify("class-1").unwrap();
    assert!(!report.chain_ok, "a forged log frame must break the chain: {report:?}");
}

#[test]
fn verify_reports_a_pruned_head_instead_of_pretending() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    for n in 0..205 {
        store.save(&save("class-1", "Class one", &format!("line {n}"))).unwrap();
    }
    let report = store.verify("class-1").unwrap();
    assert_eq!(report.revision, 205);
    assert_eq!(report.retained_events, 200);
    assert!(report.pruned_head, "{report:?}");
    assert!(report.chain_ok, "the retained tail must still verify: {report:?}");
}

#[test]
fn nonsense_is_refused_and_nothing_is_written() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();

    let mut not_json = save("class-1", "Class one", "a");
    not_json.snapshot = "x^2 + 5x + 6 = 0".into();
    assert!(matches!(store.save(&not_json), Err(StoreError::SnapshotNotJson(_))));

    let mut an_array = save("class-1", "Class one", "a");
    an_array.snapshot = "[1,2,3]".into();
    assert!(matches!(store.save(&an_array), Err(StoreError::SnapshotNotObject)));

    let mut huge = save("class-1", "Class one", "a");
    huge.snapshot = format!("{{\"blob\":\"{}\"}}", "x".repeat(MAX_SNAPSHOT_BYTES));
    assert!(matches!(store.save(&huge), Err(StoreError::SnapshotTooLarge(_))));

    let mut no_title = save("class-1", "   ", "a");
    no_title.title = "   ".into();
    assert!(matches!(store.save(&no_title), Err(StoreError::InvalidTitle)));

    assert!(store.load("class-1").unwrap().is_none());
}

#[test]
fn ids_that_could_escape_a_path_are_refused() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    for id in ["", "..", "../etc", "a/b", "class 1", "class\u{0}"] {
        let mut request = save(id, "Class one", "a");
        request.id = id.to_string();
        assert!(matches!(store.save(&request), Err(StoreError::InvalidId(_))), "id {id:?} was accepted");
    }
    // the crash-recovery slot the app uses is a legal id
    store.save(&save("__resume", "resume", "a")).unwrap();
}

#[test]
fn delete_removes_the_class_its_log_and_leaves_an_audit_trail() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.save(&save("class-1", "Class one", "a")).unwrap();
    assert!(store.delete("class-1").unwrap());
    assert!(!store.delete("class-1").unwrap(), "deleting twice is not an error, just nothing");

    assert!(store.load("class-1").unwrap().is_none());
    assert!(matches!(store.verify("class-1"), Err(StoreError::NotFound(_))));

    let audit = store.audit_tail(10).unwrap();
    assert_eq!(audit[0].action, "delete");
    assert_eq!(audit[0].session_id.as_deref(), Some("class-1"));
    assert!(audit.iter().any(|entry| entry.action == "save"));
}

#[test]
fn reopening_the_file_finds_the_class() {
    let dir = TempDir::new().unwrap();
    {
        let mut store = Store::open(db(&dir)).unwrap();
        store.save(&save("class-1", "Class one", "a")).unwrap();
    }
    let store = Store::open(db(&dir)).unwrap();
    let (session, snapshot, _) = store.load("class-1").unwrap().unwrap();
    assert_eq!(session.revision, 1);
    assert!(snapshot.contains("\"a\""));
}

#[test]
fn the_list_is_newest_first_and_carries_the_revision() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    store.save(&save("class-1", "First", "a")).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(5));
    store.save(&save("class-2", "Second", "b")).unwrap();
    store.save(&save("class-2", "Second", "c")).unwrap();

    let list = store.list().unwrap();
    assert_eq!(list[0].id, "class-2");
    assert_eq!(list[0].revision, 2);
    assert_eq!(list[1].id, "class-1");
}

#[test]
fn the_tape_travels_with_the_class() {
    let dir = TempDir::new().unwrap();
    let mut store = Store::open(db(&dir)).unwrap();
    let mut request = save("class-1", "Class one", "a");
    request.tape = Some(r#"[{"objects":[]},{"objects":[{"id":"WB-000001"}]}]"#.into());
    store.save(&request).unwrap();

    let (_, _, tape) = store.load("class-1").unwrap().unwrap();
    assert_eq!(tape.as_deref(), Some(r#"[{"objects":[]},{"objects":[{"id":"WB-000001"}]}]"#));
}

#[test]
fn a_migration_runs_once_and_the_version_is_reported() {
    let dir = TempDir::new().unwrap();
    let store = Store::open(db(&dir)).unwrap();
    assert_eq!(store.schema_version().unwrap(), vclass_core::store::SCHEMA_VERSION);
    drop(store);
    let again = Store::open(db(&dir)).unwrap();
    assert_eq!(again.schema_version().unwrap(), vclass_core::store::SCHEMA_VERSION);
}
