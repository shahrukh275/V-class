//! `vclass-core` — the storage sidecar.
//!
//! Usage: `vclass-core <database path>`; then one JSON request per line on stdin, one response per
//! line on stdout. Standard output carries nothing else, so the launcher can parse it without
//! guesswork; anything humans need goes to stderr.

use std::io::{BufRead, Write};

use serde::Deserialize;
use vclass_core::protocol::{Body, Failure, Reply, Request, Response};
use vclass_core::store::Store;

#[derive(Deserialize)]
struct Envelope {
    id: u64,
    #[serde(flatten)]
    request: Request,
}

fn main() {
    let path = match std::env::args().nth(1) {
        Some(path) => path,
        None => {
            eprintln!("usage: vclass-core <database path>");
            std::process::exit(2);
        }
    };

    let mut store = match Store::open(&path) {
        Ok(store) => store,
        Err(e) => {
            eprintln!("vclass-core: cannot open {path}: {e}");
            std::process::exit(1);
        }
    };
    eprintln!("vclass-core: ready ({path})");

    let stdin = std::io::stdin();
    let mut stdout = std::io::stdout();
    for line in stdin.lock().lines() {
        let line = match line {
            Ok(line) => line,
            Err(e) => {
                eprintln!("vclass-core: stdin error: {e}");
                break;
            }
        };
        if line.trim().is_empty() {
            continue;
        }
        let response = handle(&mut store, &line);
        let mut encoded = match serde_json::to_string(&response) {
            Ok(encoded) => encoded,
            Err(e) => {
                eprintln!("vclass-core: cannot encode response: {e}");
                continue;
            }
        };
        encoded.push('\n');
        if let Err(e) = stdout.write_all(encoded.as_bytes()).and_then(|_| stdout.flush()) {
            eprintln!("vclass-core: stdout closed: {e}");
            break;
        }
    }
}

fn handle(store: &mut Store, line: &str) -> Response {
    let envelope: Envelope = match serde_json::from_str(line) {
        Ok(envelope) => envelope,
        Err(e) => {
            return Response {
                id: 0,
                reply: Reply::Err(Failure { error: format!("bad request: {e}") }),
            }
        }
    };
    let id = envelope.id;
    let reply = match run(store, envelope.request) {
        Ok(body) => Reply::Ok(body),
        Err(failure) => Reply::Err(failure),
    };
    Response { id, reply }
}

fn run(store: &mut Store, request: Request) -> Result<Body, Failure> {
    let fail = |e: vclass_core::StoreError| Failure { error: e.to_string() };
    match request {
        Request::Health => Ok(Body::Health { schema_version: store.schema_version().map_err(fail)? }),
        Request::Save { session } => Ok(Body::Saved { session: store.save(&session).map_err(fail)? }),
        Request::Load { session: id } => match store.load(&id).map_err(fail)? {
            Some((session, snapshot, tape)) => Ok(Body::Loaded { session, snapshot, tape }),
            None => Err(Failure { error: format!("no saved class {id}") }),
        },
        Request::List => Ok(Body::Listed { sessions: store.list().map_err(fail)? }),
        Request::Delete { session: id } => Ok(Body::Deleted { removed: store.delete(&id).map_err(fail)? }),
        Request::Verify { session: id } => Ok(Body::Verified { report: store.verify(&id).map_err(fail)? }),
        Request::Audit { limit } => Ok(Body::Audit { entries: store.audit_tail(limit.unwrap_or(20)).map_err(fail)? }),
        Request::CommandsList => Ok(Body::Commands { commands: store.list_commands().map_err(fail)? }),
        Request::CommandsPut { commands } => {
            Ok(Body::CommandsStored { outcomes: store.put_commands(&commands).map_err(fail)? })
        }
        Request::CommandsDelete { command } => {
            Ok(Body::CommandDeleted { removed: store.delete_command(&command).map_err(fail)? })
        }
        Request::CommandsHistory { limit } => {
            Ok(Body::CommandHistory { changes: store.command_history(limit.unwrap_or(50)).map_err(fail)? })
        }
    }
}
