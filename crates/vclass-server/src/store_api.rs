//! `/api/sessions` and `/api/commands` on top of the Rust classroom store.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, Path, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::Response;
use serde::Deserialize;
use serde_json::{json, Value};
use vclass_core::store::{PutCommand, SaveRequest};

use crate::{json_response, may_write, Ctx};

const MAX_BODY: usize = 8 * 1024 * 1024;

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({"error": message}), &[])
}

fn json_body<T: for<'de> Deserialize<'de>>(body: &[u8], too_large: &str) -> Result<T, Response> {
    if body.len() > MAX_BODY {
        return Err(error(StatusCode::PAYLOAD_TOO_LARGE, too_large));
    }
    serde_json::from_slice(body).map_err(|_| error(StatusCode::BAD_REQUEST, "expected JSON"))
}

fn store_error(error: vclass_core::StoreError) -> Response {
    let message = error.to_string();
    let status = if message.contains("no saved class") {
        StatusCode::NOT_FOUND
    } else {
        StatusCode::BAD_REQUEST
    };
    json_response(status, &json!({"error": message}), &[])
}

#[derive(Deserialize)]
struct SaveBody {
    id: String,
    title: String,
    snapshot: String,
    #[serde(default)]
    tape: Option<String>,
    #[serde(default)]
    expected_revision: Option<i64>,
    #[serde(default, rename = "expectedRevision")]
    expected_revision_camel: Option<i64>,
    #[serde(default)]
    subject: String,
    #[serde(default)]
    level: String,
    #[serde(default)]
    chapter: String,
}

pub async fn sessions(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    method: Method,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Response {
    let Some(store) = &ctx.0.store else {
        return error(
            StatusCode::SERVICE_UNAVAILABLE,
            "this launcher has no classroom store; classes stay in the browser",
        );
    };
    if method == Method::GET {
        let mut store = store.lock().unwrap();
        return match store.list() {
            Ok(sessions) => json_response(StatusCode::OK, &json!({"sessions": sessions}), &[]),
            Err(e) => store_error(e),
        };
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    if !may_write(&headers, addr, &ctx.0.token) {
        return error(StatusCode::FORBIDDEN, "only the teacher may save a class");
    }
    let parsed: SaveBody = match json_body(&body, "that class is too large to save") {
        Ok(value) => value,
        Err(response) => return response,
    };
    let request = SaveRequest {
        id: parsed.id,
        title: parsed.title,
        snapshot: parsed.snapshot,
        tape: parsed.tape,
        expected_revision: parsed.expected_revision.or(parsed.expected_revision_camel),
        subject: parsed.subject,
        level: parsed.level,
        chapter: parsed.chapter,
    };
    let mut store = store.lock().unwrap();
    match store.save(&request) {
        Ok(session) => json_response(StatusCode::CREATED, &json!({"session": session}), &[]),
        Err(e) => store_error(e),
    }
}

pub async fn session(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Path(id): Path<String>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    let Some(store) = &ctx.0.store else {
        return error(StatusCode::SERVICE_UNAVAILABLE, "no classroom store");
    };
    if method == Method::DELETE {
        if !may_write(&headers, addr, &ctx.0.token) {
            return error(StatusCode::FORBIDDEN, "only the teacher may delete a class");
        }
        let mut store = store.lock().unwrap();
        return match store.delete(&id) {
            Ok(removed) => json_response(StatusCode::OK, &json!({"removed": removed}), &[]),
            Err(e) => store_error(e),
        };
    }
    if method != Method::GET {
        return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    let mut store = store.lock().unwrap();
    match store.load(&id) {
        Ok(Some((session, snapshot, tape))) => json_response(
            StatusCode::OK,
            &json!({"session": session, "snapshot": snapshot, "tape": tape}),
            &[],
        ),
        Ok(None) => error(StatusCode::NOT_FOUND, "no saved class"),
        Err(e) => store_error(e),
    }
}

pub async fn verify(State(ctx): State<Ctx>, Path(id): Path<String>) -> Response {
    let Some(store) = &ctx.0.store else {
        return error(StatusCode::SERVICE_UNAVAILABLE, "no classroom store");
    };
    let mut store = store.lock().unwrap();
    match store.verify(&id) {
        Ok(report) => json_response(StatusCode::OK, &json!({"report": report}), &[]),
        Err(e) => store_error(e),
    }
}

#[derive(Deserialize)]
struct CommandInput {
    command_id: String,
    version: i64,
    #[serde(default)]
    body: Value,
    #[serde(default)]
    expected_version: Option<i64>,
    #[serde(default, rename = "expectedVersion")]
    expected_version_camel: Option<i64>,
}

#[derive(Deserialize)]
struct CommandsBody {
    commands: Vec<CommandInput>,
}

pub async fn commands(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    method: Method,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Response {
    let Some(store) = &ctx.0.store else {
        return error(StatusCode::SERVICE_UNAVAILABLE, "no classroom store");
    };
    if !may_write(&headers, addr, &ctx.0.token) {
        return error(StatusCode::FORBIDDEN, "only the teacher may read or change the command book");
    }
    if method == Method::GET {
        let mut store = store.lock().unwrap();
        return match store.list_commands() {
            Ok(commands) => json_response(StatusCode::OK, &json!({"commands": commands}), &[]),
            Err(e) => store_error(e),
        };
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    let parsed: CommandsBody = match json_body(&body, "that command book is too large") {
        Ok(value) => value,
        Err(response) => return response,
    };
    let commands: Vec<PutCommand> = parsed
        .commands
        .into_iter()
        .map(|command| PutCommand {
            command_id: command.command_id,
            version: command.version,
            body: match command.body {
                Value::String(text) => text,
                other => other.to_string(),
            },
            expected_version: command.expected_version.or(command.expected_version_camel),
        })
        .collect();
    let mut store = store.lock().unwrap();
    match store.put_commands(&commands) {
        Ok(outcomes) => json_response(StatusCode::OK, &json!({"outcomes": outcomes}), &[]),
        Err(e) => store_error(e),
    }
}

pub async fn command_history(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Response {
    let Some(store) = &ctx.0.store else {
        return error(StatusCode::SERVICE_UNAVAILABLE, "no classroom store");
    };
    if !may_write(&headers, addr, &ctx.0.token) {
        return error(StatusCode::FORBIDDEN, "only the teacher may read the command book");
    }
    let mut store = store.lock().unwrap();
    match store.command_history(50) {
        Ok(changes) => json_response(StatusCode::OK, &json!({"changes": changes}), &[]),
        Err(e) => store_error(e),
    }
}

pub async fn command_delete(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Response {
    let Some(store) = &ctx.0.store else {
        return error(StatusCode::SERVICE_UNAVAILABLE, "no classroom store");
    };
    if !may_write(&headers, addr, &ctx.0.token) {
        return error(StatusCode::FORBIDDEN, "only the teacher may change the command book");
    }
    let mut store = store.lock().unwrap();
    match store.delete_command(&id) {
        Ok(removed) => json_response(StatusCode::OK, &json!({"removed": removed}), &[]),
        Err(e) => store_error(e),
    }
}
