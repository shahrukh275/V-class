//! A recorded class, kept beside the classroom so a student who missed it can watch it again.
//!
//! The teacher's browser records the board to a WebM file (it already did, on its own disk). This module
//! accepts that file, keeps it under the data directory, and serves it back to anyone holding the room's
//! share ticket. The upload streams to disk, so a 300 MB lesson never sits in memory; the download streams
//! out again for the same reason. Without `--data` the recordings land in the system temp directory and are
//! honest about not surviving a reboot.

use std::collections::HashMap;
#[cfg(test)]
use std::path::Path;
use std::path::PathBuf;

use axum::body::Body;
use axum::extract::{ConnectInfo, Path as AxumPath, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::Response;
use serde::{Deserialize, Serialize};
use serde_json::json;
use tokio::io::AsyncWriteExt;
use tokio_stream::StreamExt;
use tokio_util::io::ReaderStream;

use crate::{json_response, may_write, now_millis, valid_room, Ctx};

/// A lesson recording is one file; 512 MB is roughly two hours at a classroom bitrate.
const MAX_RECORDING: u64 = 512 << 20;
const MAX_ROOMS: usize = 4_096;
const MAX_PER_ROOM: usize = 40;
const MAX_ROOM_BYTES: u64 = 4 << 30;
const MAX_NAME: usize = 120;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Recording {
    pub id: String,
    pub name: String,
    pub size: u64,
    pub at: i64,
    #[serde(default = "default_mime")]
    pub mime: String,
}

fn default_mime() -> String {
    "video/webm".into()
}

#[derive(Default, Serialize, Deserialize)]
struct Disk {
    #[serde(default)]
    schema: u32,
    #[serde(default)]
    rooms: HashMap<String, Vec<Recording>>,
}

pub struct LocalRecordings {
    rooms: HashMap<String, Vec<Recording>>,
    dir: PathBuf,
}

fn valid_id(id: &str) -> bool {
    id.len() == 16 && id.chars().all(|c| c.is_ascii_hexdigit())
}

fn safe_name(raw: &str) -> String {
    let trimmed = raw.trim();
    let base = trimmed.rsplit(['/', '\\']).next().unwrap_or("");
    let cleaned: String = base
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_NAME)
        .collect();
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        "class-recording.webm".into()
    } else {
        cleaned
    }
}

/// An HTTP header carries visible ASCII only, so a Bengali file name travels percent-encoded.
fn percent_decode(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[index + 1..index + 3]).ok();
            if let Some(value) = hex.and_then(|hex| u8::from_str_radix(hex, 16).ok()) {
                out.push(value);
                index += 3;
                continue;
            }
        }
        out.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn allowed_mime(value: &str) -> bool {
    matches!(
        value.split(';').next().unwrap_or("").trim(),
        "video/webm" | "video/mp4" | "application/octet-stream"
    )
}

fn mime_of(value: &str) -> String {
    let base = value.split(';').next().unwrap_or("").trim();
    if base == "application/octet-stream" {
        default_mime()
    } else {
        base.to_string()
    }
}

/// A count of what this server holds, for the operator's metrics page. Counts only, never a name.
pub struct RecordingStats {
    pub files: usize,
    pub rooms: usize,
    pub bytes: u64,
    pub per_room_limit: u64,
    pub worst_room_percent: u64,
}

impl LocalRecordings {
    pub fn stats(&self) -> RecordingStats {
        let mut files = 0;
        let mut bytes = 0;
        let mut worst = 0;
        for list in self.rooms.values() {
            files += list.len();
            let room: u64 = list.iter().map(|rec| rec.size).sum();
            bytes += room;
            worst = worst.max(room.saturating_mul(100) / MAX_ROOM_BYTES);
        }
        RecordingStats {
            files,
            rooms: self.rooms.len(),
            bytes,
            per_room_limit: MAX_ROOM_BYTES,
            worst_room_percent: worst,
        }
    }
}

impl LocalRecordings {
    /// `path` is the classroom data file; the blobs live in `<path>.recordings/`.
    pub fn load(path: Option<PathBuf>) -> Self {
        let dir = path.unwrap_or_else(|| std::env::temp_dir().join("vclass-recordings"));
        let mut store = Self {
            rooms: HashMap::new(),
            dir: dir.clone(),
        };
        if let Err(error) = std::fs::create_dir_all(&dir) {
            eprintln!("vclass-server: cannot create {}: {error}", dir.display());
            return store;
        }
        let raw = match std::fs::read(dir.join("recordings.json")) {
            Ok(raw) => raw,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return store,
            Err(error) => {
                eprintln!("vclass-server: cannot read the recording index: {error}");
                return store;
            }
        };
        let disk: Disk = match serde_json::from_slice(&raw) {
            Ok(disk) => disk,
            Err(error) => {
                eprintln!("vclass-server: ignoring an unreadable recording index: {error}");
                return store;
            }
        };
        if disk.schema != 1 || disk.rooms.len() > MAX_ROOMS {
            eprintln!("vclass-server: ignoring an incompatible recording index");
            return store;
        }
        for (room, saved) in disk.rooms {
            if !valid_room(&room) || saved.len() > MAX_PER_ROOM {
                continue;
            }
            // a row whose file is gone is dropped, so the panel never shows a dead link
            let kept: Vec<Recording> = saved
                .into_iter()
                .filter(|rec| valid_id(&rec.id) && rec.size > 0 && rec.size <= MAX_RECORDING)
                .filter(|rec| store.blob(&room, &rec.id).is_file())
                .collect();
            if !kept.is_empty() {
                store.rooms.insert(room, kept);
            }
        }
        store
    }

    fn blob(&self, room: &str, id: &str) -> PathBuf {
        self.dir.join(room).join(format!("{id}.webm"))
    }

    fn room_bytes(&self, room: &str) -> u64 {
        self.rooms.get(room).map(|rows| rows.iter().map(|r| r.size).sum()).unwrap_or(0)
    }

    pub fn list(&self, room: &str) -> Vec<Recording> {
        let mut rows = self.rooms.get(room).cloned().unwrap_or_default();
        rows.sort_by_key(|row| std::cmp::Reverse(row.at));
        rows
    }

    pub fn get(&self, room: &str, id: &str) -> Option<Recording> {
        self.rooms.get(room)?.iter().find(|row| row.id == id).cloned()
    }

    fn accept(&mut self, room: &str, rec: Recording) -> Result<(), String> {
        if self.room_bytes(room) + rec.size > MAX_ROOM_BYTES {
            return Err("this classroom has no room left for another recording".into());
        }
        let dir = self.dir.clone();
        let rows = self.rooms.entry(room.to_string()).or_default();
        if rows.len() >= MAX_PER_ROOM {
            rows.sort_by_key(|row| row.at);
            let oldest = rows.remove(0);
            let _ = std::fs::remove_file(dir.join(room).join(format!("{}.webm", oldest.id)));
        }
        rows.push(rec);
        self.save()
    }

    fn remove(&mut self, room: &str, id: &str) -> bool {
        let path = self.blob(room, id);
        let Some(rows) = self.rooms.get_mut(room) else {
            return false;
        };
        let before = rows.len();
        rows.retain(|row| row.id != id);
        if rows.len() == before {
            return false;
        }
        let _ = std::fs::remove_file(&path);
        if rows.is_empty() {
            self.rooms.remove(room);
        }
        let _ = self.save();
        true
    }

    /// Drops every recording older than `days`, blob included, and answers how many went. A sweep is
    /// housekeeping: the board, the quiz and the register are untouched, and a recording is the only thing
    /// a school keeps by age rather than by size.
    pub fn sweep(&mut self, days: i64, now: i64) -> usize {
        let cutoff = now.saturating_sub(days.max(1).saturating_mul(86_400));
        let mut gone = 0;
        let mut emptied = Vec::new();
        for (room, rows) in self.rooms.iter_mut() {
            for row in rows.iter().filter(|row| row.at < cutoff) {
                let _ = std::fs::remove_file(self.dir.join(room).join(format!("{}.webm", row.id)));
                gone += 1;
            }
            rows.retain(|row| row.at >= cutoff);
            if rows.is_empty() {
                emptied.push(room.clone());
            }
        }
        for room in emptied {
            self.rooms.remove(&room);
        }
        if gone > 0 {
            let _ = self.save();
        }
        gone
    }

    fn save(&self) -> Result<(), String> {
        let disk = Disk {
            schema: 1,
            rooms: self.rooms.clone(),
        };
        let body = serde_json::to_vec_pretty(&disk).map_err(|e| e.to_string())?;
        let target = self.dir.join("recordings.json");
        let temp = self.dir.join("recordings.json.tmp");
        std::fs::write(&temp, body).map_err(|e| e.to_string())?;
        std::fs::rename(&temp, &target).map_err(|e| e.to_string())
    }

    /// Where a new blob is written while the upload is still streaming in.
    fn staging(&self, room: &str, id: &str) -> PathBuf {
        self.blob(room, id).with_extension("part")
    }
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({"error": message}), &[])
}

/// The teacher check, shared with the metrics page.
pub fn teacher_ok(ctx: &Ctx, headers: &HeaderMap, addr: std::net::SocketAddr) -> bool {
    may_write(headers, addr, &ctx.0.token)
}

fn viewer(ctx: &Ctx, headers: &HeaderMap, room: &str) -> bool {
    ctx.0.shares.lock().unwrap().authorize_viewer(headers, room).is_ok()
}

fn new_id() -> String {
    use rand::Rng;
    let mut rng = rand::thread_rng();
    (0..16)
        .map(|_| char::from_digit(rng.gen_range(0..16), 16).unwrap())
        .collect()
}

/// `POST` uploads one recording (teacher only), `GET` lists them (teacher or the room's share link).
pub async fn room_root(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath(room): AxumPath<String>,
    method: Method,
    headers: HeaderMap,
    body: Body,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    match method {
        Method::GET => {
            if !teacher_ok(&ctx, &headers, addr) && !viewer(&ctx, &headers, &room) {
                return error(StatusCode::UNAUTHORIZED, "share link required");
            }
            let rows = ctx.0.recordings.lock().unwrap().list(&room);
            json_response(StatusCode::OK, &json!({"recordings": rows}), &[])
        }
        Method::POST => {
            if !teacher_ok(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            upload(&ctx, &room, &headers, body).await
        }
        _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
    }
}

async fn upload(ctx: &Ctx, room: &str, headers: &HeaderMap, body: Body) -> Response {
    let mime = headers
        .get("content-type")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("video/webm");
    if !allowed_mime(mime) {
        return error(StatusCode::UNSUPPORTED_MEDIA_TYPE, "only a WebM or MP4 recording is accepted");
    }
    let name = safe_name(
        &percent_decode(
            headers
                .get("x-vclass-name")
                .and_then(|value| value.to_str().ok())
                .unwrap_or("class-recording.webm"),
        ),
    );
    if let Some(declared) = headers
        .get("content-length")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse::<u64>().ok())
    {
        if declared == 0 {
            return error(StatusCode::BAD_REQUEST, "the recording is empty");
        }
        if declared > MAX_RECORDING {
            return error(StatusCode::PAYLOAD_TOO_LARGE, "the recording is larger than 512 MB");
        }
    }

    let id = new_id();
    let staging = ctx.0.recordings.lock().unwrap().staging(room, &id);
    if let Some(parent) = staging.parent() {
        if let Err(e) = tokio::fs::create_dir_all(parent).await {
            return error(StatusCode::INTERNAL_SERVER_ERROR, &format!("cannot create the recording folder: {e}"));
        }
    }
    let mut file = match tokio::fs::File::create(&staging).await {
        Ok(file) => file,
        Err(e) => return error(StatusCode::INTERNAL_SERVER_ERROR, &format!("cannot write the recording: {e}")),
    };
    let mut written: u64 = 0;
    let mut stream = body.into_data_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = match chunk {
            Ok(chunk) => chunk,
            Err(e) => {
                let _ = tokio::fs::remove_file(&staging).await;
                return error(StatusCode::BAD_REQUEST, &format!("the upload stopped early: {e}"));
            }
        };
        written += chunk.len() as u64;
        if written > MAX_RECORDING {
            let _ = tokio::fs::remove_file(&staging).await;
            return error(StatusCode::PAYLOAD_TOO_LARGE, "the recording is larger than 512 MB");
        }
        if let Err(e) = file.write_all(&chunk).await {
            let _ = tokio::fs::remove_file(&staging).await;
            return error(StatusCode::INTERNAL_SERVER_ERROR, &format!("cannot write the recording: {e}"));
        }
    }
    if let Err(e) = file.flush().await {
        let _ = tokio::fs::remove_file(&staging).await;
        return error(StatusCode::INTERNAL_SERVER_ERROR, &format!("cannot finish the recording: {e}"));
    }
    drop(file);
    if written == 0 {
        let _ = tokio::fs::remove_file(&staging).await;
        return error(StatusCode::BAD_REQUEST, "the recording is empty");
    }
    let target = ctx.0.recordings.lock().unwrap().blob(room, &id);
    if let Err(e) = tokio::fs::rename(&staging, &target).await {
        let _ = tokio::fs::remove_file(&staging).await;
        return error(StatusCode::INTERNAL_SERVER_ERROR, &format!("cannot keep the recording: {e}"));
    }

    let rec = Recording {
        id: id.clone(),
        name,
        size: written,
        at: now_millis(),
        mime: mime_of(mime),
    };
    let accepted = ctx.0.recordings.lock().unwrap().accept(room, rec.clone());
    if let Err(message) = accepted {
        let _ = std::fs::remove_file(&target);
        return error(StatusCode::INSUFFICIENT_STORAGE, &message);
    }
    json_response(StatusCode::CREATED, &json!({"recording": rec}), &[])
}

/// `GET` streams the file back (teacher or the room's share link), `DELETE` removes it (teacher only).
pub async fn item(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath((room, id)): AxumPath<(String, String)>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    if !valid_room(&room) || !valid_id(&id) {
        return error(StatusCode::BAD_REQUEST, "bad recording");
    }
    match method {
        Method::GET => {
            if !teacher_ok(&ctx, &headers, addr) && !viewer(&ctx, &headers, &room) {
                return error(StatusCode::UNAUTHORIZED, "share link required");
            }
            let Some(rec) = ctx.0.recordings.lock().unwrap().get(&room, &id) else {
                return error(StatusCode::NOT_FOUND, "no such recording");
            };
            let path = ctx.0.recordings.lock().unwrap().blob(&room, &id);
            let file = match tokio::fs::File::open(&path).await {
                Ok(file) => file,
                Err(_) => return error(StatusCode::NOT_FOUND, "the recording file is gone"),
            };
            // streamed, not read into memory: a lesson recording is hundreds of megabytes
            let stream = ReaderStream::new(file);
            let body = Body::from_stream(stream);
            let disposition = format!("attachment; filename=\"{}\"", rec.name.replace('"', ""));
            let mut response = Response::new(body);
            let headers_mut = response.headers_mut();
            if let Ok(value) = rec.mime.parse::<axum::http::HeaderValue>() {
                headers_mut.insert(axum::http::header::CONTENT_TYPE, value);
            }
            if let Ok(value) = disposition.parse::<axum::http::HeaderValue>() {
                headers_mut.insert(axum::http::header::CONTENT_DISPOSITION, value);
            }
            if let Ok(value) = rec.size.to_string().parse::<axum::http::HeaderValue>() {
                headers_mut.insert(axum::http::header::CONTENT_LENGTH, value);
            }
            response
        }
        Method::DELETE => {
            if !teacher_ok(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            if ctx.0.recordings.lock().unwrap().remove(&room, &id) {
                json_response(StatusCode::OK, &json!({"deleted": id}), &[])
            } else {
                error(StatusCode::NOT_FOUND, "no such recording")
            }
        }
        _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
    }
}

/// The directory a store writes to, for the tests.
#[cfg(test)]
pub fn store_dir(store: &LocalRecordings) -> &Path {
    &store.dir
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store() -> (LocalRecordings, PathBuf) {
        let dir = std::env::temp_dir().join(format!("vclass-rec-test-{}", new_id()));
        (LocalRecordings::load(Some(dir.clone())), dir)
    }

    #[test]
    fn a_name_is_reduced_to_a_safe_file_name() {
        assert_eq!(safe_name("../../etc/passwd"), "passwd");
        assert_eq!(safe_name("   "), "class-recording.webm");
        assert_eq!(safe_name(".."), "class-recording.webm");
        assert_eq!(safe_name("ক্লাস-১.webm"), "ক্লাস-১.webm");
        assert!(safe_name(&"x".repeat(400)).len() <= MAX_NAME);
    }

    #[test]
    fn a_percent_encoded_name_survives_the_header() {
        // `ক্লাস-আজ.webm` as the browser sends it
        let encoded = "%E0%A6%95%E0%A7%8D%E0%A6%B2%E0%A6%BE%E0%A6%B8-%E0%A6%86%E0%A6%9C.webm";
        assert_eq!(percent_decode(encoded), "ক্লাস-আজ.webm");
        assert_eq!(percent_decode("plain.webm"), "plain.webm");
        assert_eq!(percent_decode("100%.webm"), "100%.webm");
        assert_eq!(percent_decode("%zz.webm"), "%zz.webm");
        assert_eq!(safe_name(&percent_decode(encoded)), "ক্লাস-আজ.webm");
    }

    #[test]
    fn only_a_video_type_is_accepted() {
        assert!(allowed_mime("video/webm"));
        assert!(allowed_mime("video/webm;codecs=vp9"));
        assert!(allowed_mime("application/octet-stream"));
        assert!(allowed_mime("video/mp4"));
        assert!(!allowed_mime("text/html"));
        assert!(!allowed_mime("image/png"));
        assert_eq!(mime_of("application/octet-stream"), "video/webm");
        assert_eq!(mime_of("video/webm;codecs=vp9"), "video/webm");
    }

    #[test]
    fn ids_are_hexadecimal_and_the_right_length() {
        let id = new_id();
        assert!(valid_id(&id), "{id}");
        assert!(!valid_id("short"));
        assert!(!valid_id("zzzzzzzzzzzzzzzz"));
    }

    #[test]
    fn an_entry_survives_a_restart_and_a_missing_blob_is_dropped() {
        let (mut store, dir) = temp_store();
        let blob = store.blob("s_a_1", "0123456789abcdef");
        std::fs::create_dir_all(blob.parent().unwrap()).unwrap();
        std::fs::write(&blob, b"webm-bytes").unwrap();
        store
            .accept(
                "s_a_1",
                Recording {
                    id: "0123456789abcdef".into(),
                    name: "class.webm".into(),
                    size: 10,
                    at: 1,
                    mime: "video/webm".into(),
                },
            )
            .unwrap();
        assert_eq!(store.list("s_a_1").len(), 1);

        let reloaded = LocalRecordings::load(Some(dir.clone()));
        assert_eq!(reloaded.list("s_a_1").len(), 1);
        assert!(reloaded.get("s_a_1", "0123456789abcdef").is_some());

        std::fs::remove_file(&blob).unwrap();
        let without_blob = LocalRecordings::load(Some(dir.clone()));
        assert!(without_blob.list("s_a_1").is_empty());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn the_oldest_recording_makes_room_for_a_new_one() {
        let (mut store, dir) = temp_store();
        for index in 0..MAX_PER_ROOM {
            let id = format!("{index:016x}");
            let blob = store.blob("s_a_2", &id);
            std::fs::create_dir_all(blob.parent().unwrap()).unwrap();
            std::fs::write(&blob, b"x").unwrap();
            store
                .accept(
                    "s_a_2",
                    Recording {
                        id,
                        name: format!("lesson-{index}.webm"),
                        size: 1,
                        at: index as i64,
                        mime: "video/webm".into(),
                    },
                )
                .unwrap();
        }
        assert_eq!(store.list("s_a_2").len(), MAX_PER_ROOM);
        let id = format!("{:016x}", 9_999);
        let blob = store.blob("s_a_2", &id);
        std::fs::create_dir_all(blob.parent().unwrap()).unwrap();
        std::fs::write(&blob, b"x").unwrap();
        store
            .accept(
                "s_a_2",
                Recording {
                    id: id.clone(),
                    name: "newest.webm".into(),
                    size: 1,
                    at: 9_999,
                    mime: "video/webm".into(),
                },
            )
            .unwrap();
        let rows = store.list("s_a_2");
        assert_eq!(rows.len(), MAX_PER_ROOM);
        assert_eq!(rows[0].name, "newest.webm");
        assert!(store.get("s_a_2", "0000000000000000").is_none());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn removing_a_recording_deletes_its_file_and_its_row() {
        let (mut store, dir) = temp_store();
        let id = "aaaaaaaaaaaaaaaa".to_string();
        let blob = store.blob("s_a_3", &id);
        std::fs::create_dir_all(blob.parent().unwrap()).unwrap();
        std::fs::write(&blob, b"x").unwrap();
        store
            .accept(
                "s_a_3",
                Recording {
                    id: id.clone(),
                    name: "gone.webm".into(),
                    size: 1,
                    at: 5,
                    mime: "video/webm".into(),
                },
            )
            .unwrap();
        assert!(store.remove("s_a_3", &id));
        assert!(!store.remove("s_a_3", &id));
        assert!(!blob.is_file());
        assert!(store.list("s_a_3").is_empty());
        let _ = std::fs::remove_dir_all(dir);
    }
}
