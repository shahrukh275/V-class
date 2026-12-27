//! The sidecar is spawned exactly as the desktop launcher spawns it, and spoken to over stdin/stdout.

use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};

use serde_json::Value;
use tempfile::TempDir;

struct Sidecar {
    child: std::process::Child,
    stdin: std::process::ChildStdin,
    stdout: BufReader<std::process::ChildStdout>,
}

impl Sidecar {
    fn start(db: &std::path::Path) -> Self {
        let mut child = Command::new(env!("CARGO_BIN_EXE_vclass-core"))
            .arg(db)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .expect("spawn vclass-core");
        let stdin = child.stdin.take().unwrap();
        let stdout = BufReader::new(child.stdout.take().unwrap());
        Sidecar { child, stdin, stdout }
    }

    fn call(&mut self, request: Value) -> Value {
        writeln!(self.stdin, "{request}").unwrap();
        self.stdin.flush().unwrap();
        let mut line = String::new();
        self.stdout.read_line(&mut line).unwrap();
        serde_json::from_str(&line).unwrap_or_else(|_| panic!("not JSON: {line:?}"))
    }
}

impl Drop for Sidecar {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[test]
fn save_then_load_then_verify_over_the_wire() {
    let dir = TempDir::new().unwrap();
    let mut sidecar = Sidecar::start(&dir.path().join("classroom.sqlite"));

    let health = sidecar.call(serde_json::json!({ "id": 1, "op": "health" }));
    assert_eq!(health["ok"], "health");
    assert_eq!(health["schema_version"], 3);

    let save = sidecar.call(serde_json::json!({
        "id": 2,
        "op": "save",
        "session": {
            "id": "class-1",
            "title": "Class one",
            "subject": "পদার্থবিজ্ঞান",
            "level": "দশম শ্রেণি",
            "chapter": "গতি",
            "snapshot": "{\"objects\":[{\"id\":\"WB-000001\",\"label\":\"একুশ\"}]}"
        }
    }));
    assert_eq!(save["ok"], "saved");
    assert_eq!(save["session"]["revision"], 1);
    assert_eq!(save["session"]["subject"], "পদার্থবিজ্ঞান", "the protocol carries the labels");

    let load = sidecar.call(serde_json::json!({ "id": 3, "op": "load", "session": "class-1" }));
    assert_eq!(load["ok"], "loaded");
    assert!(load["snapshot"].as_str().unwrap().contains("একুশ"));

    let list = sidecar.call(serde_json::json!({ "id": 4, "op": "list" }));
    assert_eq!(list["sessions"].as_array().unwrap().len(), 1);

    let verify = sidecar.call(serde_json::json!({ "id": 5, "op": "verify", "session": "class-1" }));
    assert_eq!(verify["report"]["chain_ok"], true);
}

#[test]
fn a_bad_request_is_answered_and_the_process_keeps_serving() {
    let dir = TempDir::new().unwrap();
    let mut sidecar = Sidecar::start(&dir.path().join("classroom.sqlite"));

    let broken = sidecar.call(serde_json::json!({ "id": 7, "op": "nonsense" }));
    assert!(broken["error"].as_str().unwrap().contains("bad request"));
    assert_eq!(broken["id"], 0, "a request we could not parse has no id to echo");

    let missing = sidecar.call(serde_json::json!({ "id": 8, "op": "load", "session": "nope" }));
    assert!(missing["error"].as_str().unwrap().contains("no saved class nope"));

    let health = sidecar.call(serde_json::json!({ "id": 9, "op": "health" }));
    assert_eq!(health["id"], 9);
    assert_eq!(health["ok"], "health");
}

/// The book travels the same line protocol as the classes: the app never opens SQLite itself.
#[test]
fn commands_travel_the_wire_and_survive_a_process_restart() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("classroom.sqlite");
    {
        let mut sidecar = Sidecar::start(&path);
        let stored = sidecar.call(serde_json::json!({
            "id": 20,
            "op": "commands_put",
            "commands": [{
                "command_id": "BOARD.ERASE_LAST_WORD",
                "version": 1,
                "body": "{\"command_id\":\"BOARD.ERASE_LAST_WORD\",\"version\":1,\"enabled\":true,\"scope\":\"teacher\",\"name_en\":\"erase the last word\"}"
            }]
        }));
        assert_eq!(stored["ok"], "commands_stored");
        assert_eq!(stored["outcomes"][0]["status"], "stored");

        let stale = sidecar.call(serde_json::json!({
            "id": 21,
            "op": "commands_put",
            "commands": [{
                "command_id": "BOARD.ERASE_LAST_WORD",
                "version": 1,
                "body": "{\"command_id\":\"BOARD.ERASE_LAST_WORD\",\"version\":1,\"enabled\":true,\"scope\":\"teacher\",\"name_en\":\"something else\"}"
            }]
        }));
        assert!(stale["error"].as_str().unwrap().contains("different content"), "{stale}");
    }

    let mut sidecar = Sidecar::start(&path);
    let listed = sidecar.call(serde_json::json!({ "id": 22, "op": "commands_list" }));
    assert_eq!(listed["ok"], "commands");
    assert_eq!(listed["commands"].as_array().unwrap().len(), 1);
    assert!(listed["commands"][0]["body"].as_str().unwrap().contains("erase the last word"));

    let history = sidecar.call(serde_json::json!({ "id": 23, "op": "commands_history" }));
    assert_eq!(history["changes"][0]["action"], "put");

    let deleted = sidecar.call(
        serde_json::json!({ "id": 24, "op": "commands_delete", "command": "BOARD.ERASE_LAST_WORD" }),
    );
    assert_eq!(deleted["removed"], true);
    let empty = sidecar.call(serde_json::json!({ "id": 25, "op": "commands_list" }));
    assert!(empty["commands"].as_array().unwrap().is_empty());
}
