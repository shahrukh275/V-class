//! One read-only page of numbers about this classroom server: what is stored, who is watching, and how
//! close each store is to its own limit. A school's operator needs this before a class, not after one, so
//! it is a plain GET with the teacher token and it never writes anything.
//!
//! The figures are counts, never contents: no student name, answer or file name leaves this endpoint.

use axum::extract::{ConnectInfo, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use serde_json::json;

use crate::{json_response, local_recordings, Ctx};

pub async fn metrics(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    headers: HeaderMap,
) -> Response {
    if !local_recordings::teacher_ok(&ctx, &headers, addr) {
        return json_response(
            StatusCode::UNAUTHORIZED,
            &json!({ "error": "teacher token required" }),
            &[],
        );
    }
    let (rooms, viewers, max_viewers) = {
        let relay = ctx.0.relay.lock().unwrap();
        let viewers: usize = relay.rooms.values().map(|room| room.viewers.len()).sum();
        (relay.rooms.len(), viewers, relay.max_viewers)
    };
    let recordings = ctx.0.recordings.lock().unwrap().stats();
    let feed = ctx.0.feed.lock().unwrap().stats();
    json_response(
        StatusCode::OK,
        &json!({
            "ok": true,
            "classroom": { "rooms": rooms, "viewers": viewers, "viewerLimit": max_viewers },
            "recordings": {
                "files": recordings.files,
                "rooms": recordings.rooms,
                "bytes": recordings.bytes,
                "perRoomLimit": recordings.per_room_limit,
                "worstRoomPercent": recordings.worst_room_percent,
            },
            "feed": {
                "files": feed.files,
                "rooms": feed.rooms,
                "bytes": feed.bytes,
                "perRoomLimit": feed.per_room_limit,
                "worstRoomPercent": feed.worst_room_percent,
            },
            "store": if ctx.0.has_store() { "sqlite" } else { "unavailable" },
            "ai": if ctx.0.has_ai() { "sympy" } else { "offline engine" },
        }),
        &[],
    )
}
