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
    assert_eq!(health["schema_version"], 1);

    let save = sidecar.call(serde_json::json!({
        "id": 2,
        "op": "save",
        "session": {
            "id": "class-1",
            "title": "Class one",
            "snapshot": "{\"objects\":[{\"id\":\"WB-000001\",\"label\":\"একুশ\"}]}"
        }
    }));
    assert_eq!(save["ok"], "saved");
    assert_eq!(save["session"]["revision"], 1);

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
