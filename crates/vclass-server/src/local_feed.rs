//! The class notice board and private student inbox, inside the local classroom server.
//!
//! The Go gateway owns the online, multi-shard version. A LAN class has no gateway, so the same
//! `/api/gateway/room/...` contract is answered here: the teacher posts messages, links and files to
//! the room, a student writes a private message or hands in a photo, and only the teacher can read
//! the inbox. With `--data` the posts and file blobs survive a restart.

use std::collections::HashMap;
use std::path::PathBuf;

use axum::body::Bytes;
use axum::extract::{ConnectInfo, Multipart, Path as AxumPath, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::Response;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{json_response, may_write, now_millis, valid_room, Ctx};

const MAX_BODY: usize = 8 << 20;
const MAX_FILE: usize = 5 << 20;
const MAX_ROOMS: usize = 4_096;
const MAX_POSTS: usize = 200;
const MAX_FILES: usize = 100;
const MAX_ROOM_BYTES: usize = 64 << 20;
const MAX_TOTAL_BYTES: usize = 256 << 20;
const MAX_TEXT: usize = 2_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Post {
    pub id: String,
    pub kind: String,
    pub author: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub filename: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mime: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<usize>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub private: bool,
    #[serde(default)]
    pub at: i64,
}

fn is_false(value: &bool) -> bool {
    !*value
}

#[derive(Debug, Clone)]
struct StoredFile {
    name: String,
    mime: String,
    data: Vec<u8>,
    private: bool,
}

#[derive(Default)]
struct RoomFeed {
    posts: Vec<Post>,
    files: HashMap<String, StoredFile>,
    bytes: usize,
}

#[derive(Default, Serialize, Deserialize)]
struct Disk {
    #[serde(default)]
    schema: u32,
    #[serde(default)]
    rooms: HashMap<String, DiskRoom>,
}

#[derive(Default, Serialize, Deserialize)]
struct DiskRoom {
    #[serde(default)]
    posts: Vec<Post>,
    #[serde(default)]
    files: HashMap<String, DiskFile>,
}

#[derive(Serialize, Deserialize)]
struct DiskFile {
    name: String,
    mime: String,
    size: usize,
    #[serde(default)]
    private: bool,
}

pub struct LocalFeed {
    rooms: HashMap<String, RoomFeed>,
    bytes: usize,
    dir: Option<PathBuf>,
}

/// A count of what the class feed holds, for the operator's metrics page.
pub struct FeedStats {
    pub files: usize,
    pub rooms: usize,
    pub bytes: usize,
    pub per_room_limit: usize,
    pub worst_room_percent: usize,
}

impl LocalFeed {
    pub fn stats(&self) -> FeedStats {
        let files = self.rooms.values().map(|room| room.files.len()).sum();
        let worst = self
            .rooms
            .values()
            .map(|room| room.bytes.saturating_mul(100) / MAX_ROOM_BYTES)
            .max()
            .unwrap_or(0);
        FeedStats {
            files,
            rooms: self.rooms.len(),
            bytes: self.bytes,
            per_room_limit: MAX_ROOM_BYTES,
            worst_room_percent: worst,
        }
    }
}

impl LocalFeed {
    pub fn load(path: Option<PathBuf>) -> Self {
        let mut feed = Self {
            rooms: HashMap::new(),
            bytes: 0,
            dir: path,
        };
        let Some(dir) = feed.dir.clone() else {
            return feed;
        };
        if let Err(error) = std::fs::create_dir_all(&dir) {
            eprintln!("vclass-server: cannot create {}: {error}", dir.display());
            return feed;
        }
        let raw = match std::fs::read(dir.join("feed.json")) {
            Ok(raw) => raw,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return feed,
            Err(error) => {
                eprintln!("vclass-server: cannot read the room feed: {error}");
                return feed;
            }
        };
        let disk: Disk = match serde_json::from_slice(&raw) {
            Ok(disk) => disk,
            Err(error) => {
                eprintln!("vclass-server: ignoring an unreadable room feed: {error}");
                return feed;
            }
        };
        if disk.schema != 1 || disk.rooms.len() > MAX_ROOMS {
            eprintln!("vclass-server: ignoring an incompatible room feed");
            return feed;
        }
        for (room, saved) in disk.rooms {
            if !valid_room(&room) || saved.posts.len() > MAX_POSTS || saved.files.len() > MAX_FILES {
                eprintln!("vclass-server: ignoring an invalid room feed");
                continue;
            }
            let mut entry = RoomFeed::default();
            for (id, meta) in saved.files {
                if !valid_file_id(&id)
                    || meta.size == 0
                    || meta.size > MAX_FILE
                    || safe_filename(&meta.name) != meta.name
                    || !allowed_mime(&meta.mime)
                {
                    continue;
                }
                let blob = match std::fs::read(dir.join("feed-files").join(&room).join(&id)) {
                    Ok(blob) => blob,
                    Err(_) => continue,
                };
                if blob.len() != meta.size || sniff_mime(&blob) != Some(meta.mime.as_str()) {
                    continue;
                }
                if entry.bytes + blob.len() > MAX_ROOM_BYTES
                    || feed.bytes + blob.len() > MAX_TOTAL_BYTES
                {
                    break;
                }
                entry.bytes += blob.len();
                feed.bytes += blob.len();
                entry.files.insert(
                    id,
                    StoredFile {
                        name: meta.name,
                        mime: meta.mime,
                        data: blob,
                        private: meta.private,
                    },
                );
            }
            // a post whose file did not survive is dropped with it, so the panel never shows a dead link
            entry.posts = saved
                .posts
                .into_iter()
                .filter(|post| valid_post(post) && (post.file.is_none() || entry.files.contains_key(post.file.as_ref().unwrap())))
                .collect();
            feed.rooms.insert(room, entry);
        }
        feed
    }

    fn save(&self) -> Result<(), String> {
        let Some(dir) = &self.dir else {
            return Ok(());
        };
        let mut disk = Disk {
            schema: 1,
            rooms: HashMap::new(),
        };
        for (room, entry) in &self.rooms {
            let files = entry
                .files
                .iter()
                .map(|(id, file)| {
                    (
                        id.clone(),
                        DiskFile {
                            name: file.name.clone(),
                            mime: file.mime.clone(),
                            size: file.data.len(),
                            private: file.private,
                        },
                    )
                })
                .collect();
            disk.rooms.insert(
                room.clone(),
                DiskRoom {
                    posts: entry.posts.clone(),
                    files,
                },
            );
        }
        let data = serde_json::to_vec(&disk).map_err(|error| error.to_string())?;
        let temporary = dir.join("feed.json.tmp");
        std::fs::write(&temporary, data).map_err(|error| error.to_string())?;
        std::fs::rename(&temporary, dir.join("feed.json")).map_err(|error| error.to_string())
    }

    fn write_file(&self, room: &str, id: &str, data: &[u8]) -> Result<(), String> {
        let Some(dir) = &self.dir else {
            return Ok(());
        };
        let folder = dir.join("feed-files").join(room);
        std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
        std::fs::write(folder.join(id), data).map_err(|error| error.to_string())
    }

    fn remove_file(&self, room: &str, id: &str) {
        if let Some(dir) = &self.dir {
            let _ = std::fs::remove_file(dir.join("feed-files").join(room).join(id));
        }
    }
}

fn valid_post(post: &Post) -> bool {
    if post.id.is_empty() || post.at <= 0 || (post.author != "teacher" && post.author != "student") {
        return false;
    }
    if post.private != (post.author == "student") {
        return false;
    }
    if post.text.as_ref().map(|text| text.chars().count() > MAX_TEXT).unwrap_or(false) {
        return false;
    }
    match post.kind.as_str() {
        "message" => post.text.as_ref().map(|text| !text.is_empty()).unwrap_or(false),
        "link" => post
            .url
            .as_ref()
            .map(|url| url.len() <= 500 && is_http_url(url))
            .unwrap_or(false),
        "file" => post
            .file
            .as_ref()
            .map(|id| valid_file_id(id))
            .unwrap_or(false)
            && post.filename.is_some()
            && post.mime.as_ref().map(|mime| allowed_mime(mime)).unwrap_or(false),
        _ => false,
    }
}

fn valid_file_id(id: &str) -> bool {
    id.len() == 18
        && id.starts_with("f-")
        && id[2..]
            .chars()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

fn allowed_mime(mime: &str) -> bool {
    matches!(
        mime,
        "application/pdf" | "image/png" | "image/jpeg" | "image/webp"
    )
}

/// The four formats the panel offers, decided by the bytes rather than by the browser's claim.
fn sniff_mime(data: &[u8]) -> Option<&'static str> {
    if data.starts_with(b"%PDF-") {
        return Some("application/pdf");
    }
    if data.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]) {
        return Some("image/png");
    }
    if data.starts_with(&[0xff, 0xd8, 0xff]) {
        return Some("image/jpeg");
    }
    if data.len() >= 12 && &data[0..4] == b"RIFF" && &data[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    None
}

fn is_http_url(raw: &str) -> bool {
    let Some((scheme, rest)) = raw.split_once("://") else {
        return false;
    };
    if scheme != "http" && scheme != "https" {
        return false;
    }
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    !host.is_empty() && !host.contains(char::is_whitespace)
}

fn clean_name(raw: &str) -> Option<String> {
    let clean = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if clean.is_empty() {
        return None;
    }
    Some(clean.chars().take(64).collect())
}

fn safe_filename(raw: &str) -> String {
    let base = raw.replace('\\', "/");
    let name: String = base
        .rsplit('/')
        .next()
        .unwrap_or("upload")
        .chars()
        .filter(|c| !c.is_control() && !matches!(c, '"' | ';'))
        .take(120)
        .collect();
    let name = name.trim();
    if name.is_empty() || name == "." || name == ".." {
        "upload".into()
    } else {
        name.to_string()
    }
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({"error": message}), &[])
}

fn teacher(ctx: &Ctx, headers: &HeaderMap, addr: std::net::SocketAddr) -> bool {
    may_write(headers, addr, &ctx.0.token)
}

fn viewer(ctx: &Ctx, headers: &HeaderMap, room: &str) -> bool {
    ctx.0
        .shares
        .lock()
        .unwrap()
        .authorize_viewer(headers, room)
        .is_ok()
}

fn teacher_or_viewer(ctx: &Ctx, headers: &HeaderMap, addr: std::net::SocketAddr, room: &str) -> bool {
    teacher(ctx, headers, addr) || viewer(ctx, headers, room)
}

pub async fn action(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath((room, action)): AxumPath<(String, String)>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    match action.as_str() {
        "feed" => match method {
            Method::GET => {
                if !teacher_or_viewer(&ctx, &headers, addr, &room) {
                    return error(StatusCode::UNAUTHORIZED, "share link required");
                }
                list(&ctx, &room, false)
            }
            Method::POST => {
                if !teacher(&ctx, &headers, addr) {
                    return error(StatusCode::UNAUTHORIZED, "teacher token required");
                }
                post(&ctx, &room, false, &body)
            }
            _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
        },
        "inbox" => match method {
            Method::GET => {
                if !teacher(&ctx, &headers, addr) {
                    return error(StatusCode::UNAUTHORIZED, "teacher token required");
                }
                list(&ctx, &room, true)
            }
            Method::POST => {
                if !viewer(&ctx, &headers, &room) && !teacher(&ctx, &headers, addr) {
                    return error(StatusCode::UNAUTHORIZED, "share link required");
                }
                post(&ctx, &room, true, &body)
            }
            _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
        },
        _ => error(StatusCode::NOT_FOUND, "unknown room feed endpoint"),
    }
}

pub async fn upload(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath(room): AxumPath<String>,
    method: Method,
    headers: HeaderMap,
    multipart: Multipart,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    let is_teacher = teacher(&ctx, &headers, addr);
    if !is_teacher && !viewer(&ctx, &headers, &room) {
        return error(StatusCode::UNAUTHORIZED, "share link required");
    }
    let parsed = read_multipart(multipart).await;
    let (filename, data, caption, name) = match parsed {
        Ok(parts) => parts,
        Err(message) => return error(StatusCode::BAD_REQUEST, &message),
    };
    let Some(data) = data else {
        return error(StatusCode::BAD_REQUEST, "a file is required");
    };
    if data.len() > MAX_FILE {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "file is too large");
    }
    let Some(mime) = sniff_mime(&data) else {
        return error(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "only PDF, PNG, JPEG or WebP files are accepted",
        );
    };
    let student = clean_name(&name);
    if !is_teacher && student.is_none() {
        return error(StatusCode::BAD_REQUEST, "a student upload needs a name");
    }
    let caption = caption.trim().to_string();
    if caption.chars().count() > MAX_TEXT {
        return error(StatusCode::BAD_REQUEST, "caption is too long");
    }
    let entry = Post {
        id: new_id("p"),
        kind: "file".into(),
        author: if is_teacher { "teacher" } else { "student" }.into(),
        name: if is_teacher { clean_name(&name) } else { student },
        text: if caption.is_empty() { None } else { Some(caption) },
        url: None,
        file: Some(new_id("f")),
        filename: Some(safe_filename(&filename.unwrap_or_else(|| "upload".into()))),
        mime: Some(mime.to_string()),
        size: Some(data.len()),
        private: !is_teacher,
        at: now_millis(),
    };
    let stored = StoredFile {
        name: entry.filename.clone().unwrap(),
        mime: mime.to_string(),
        data,
        private: entry.private,
    };
    match store_file(&ctx, &room, entry.clone(), stored) {
        Ok(()) => json_response(StatusCode::OK, &json!({"ok": true, "post": entry}), &[]),
        Err((status, message)) => error(status, &message),
    }
}

pub async fn file(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath((room, id)): AxumPath<(String, String)>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    if method != Method::GET {
        return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    if !valid_file_id(&id) {
        return error(StatusCode::NOT_FOUND, "no such file");
    }
    let feed = ctx.0.feed.lock().unwrap();
    let Some(stored) = feed.rooms.get(&room).and_then(|entry| entry.files.get(&id)) else {
        return error(StatusCode::NOT_FOUND, "no such file");
    };
    if stored.private && !teacher(&ctx, &headers, addr) {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    if !stored.private && !teacher_or_viewer(&ctx, &headers, addr, &room) {
        return error(StatusCode::UNAUTHORIZED, "share link required");
    }
    let disposition = if stored.mime.starts_with("image/") {
        "inline"
    } else {
        "attachment"
    };
    let mut response = Response::new(axum::body::Body::from(stored.data.clone()));
    let headers = response.headers_mut();
    headers.insert(
        axum::http::header::CONTENT_TYPE,
        stored.mime.parse().unwrap(),
    );
    headers.insert(
        axum::http::header::CONTENT_DISPOSITION,
        format!("{disposition}; filename=\"{}\"", stored.name)
            .parse()
            .unwrap_or_else(|_| "attachment".parse().unwrap()),
    );
    response
}

async fn read_multipart(
    mut multipart: Multipart,
) -> Result<(Option<String>, Option<Vec<u8>>, String, String), String> {
    let mut filename = None;
    let mut data = None;
    let mut caption = String::new();
    let mut name = String::new();
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| "upload is not a readable form".to_string())?
    {
        match field.name().unwrap_or_default() {
            "file" => {
                filename = field.file_name().map(|value| value.to_string());
                let bytes = field
                    .bytes()
                    .await
                    .map_err(|_| "the file could not be read".to_string())?;
                if bytes.len() > MAX_FILE {
                    return Err("file is too large".into());
                }
                data = Some(bytes.to_vec());
            }
            "caption" => {
                caption = field.text().await.map_err(|_| "caption is not text".to_string())?;
            }
            "name" => {
                name = field.text().await.map_err(|_| "name is not text".to_string())?;
            }
            _ => {
                let _ = field.bytes().await;
            }
        }
    }
    Ok((filename, data, caption, name))
}

fn store_file(
    ctx: &Ctx,
    room: &str,
    post: Post,
    stored: StoredFile,
) -> Result<(), (StatusCode, String)> {
    let mut feed = ctx.0.feed.lock().unwrap();
    let size = stored.data.len();
    if feed.bytes + size > MAX_TOTAL_BYTES {
        return Err((
            StatusCode::TOO_MANY_REQUESTS,
            "classroom file storage is full".into(),
        ));
    }
    let (posts, files, bytes) = feed
        .rooms
        .get(room)
        .map(|entry| (entry.posts.len(), entry.files.len(), entry.bytes))
        .unwrap_or((0, 0, 0));
    if posts >= MAX_POSTS || files >= MAX_FILES {
        return Err((StatusCode::TOO_MANY_REQUESTS, "room feed is full".into()));
    }
    if bytes + size > MAX_ROOM_BYTES {
        return Err((
            StatusCode::TOO_MANY_REQUESTS,
            "room file storage is full".into(),
        ));
    }
    let id = post.file.clone().unwrap_or_default();
    if let Err(message) = feed.write_file(room, &id, &stored.data) {
        return Err((StatusCode::INTERNAL_SERVER_ERROR, message));
    }
    let entry = feed.rooms.entry(room.to_string()).or_default();
    entry.posts.push(post);
    entry.files.insert(id.clone(), stored);
    entry.bytes += size;
    feed.bytes += size;
    if let Err(message) = feed.save() {
        let entry = feed.rooms.get_mut(room).unwrap();
        entry.posts.pop();
        entry.files.remove(&id);
        entry.bytes -= size;
        feed.bytes -= size;
        feed.remove_file(room, &id);
        return Err((StatusCode::INTERNAL_SERVER_ERROR, message));
    }
    Ok(())
}

fn new_id(prefix: &str) -> String {
    format!("{prefix}-{}", crate::random_hex(8))
}

fn post(ctx: &Ctx, room: &str, private: bool, body: &[u8]) -> Response {
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "message is too large");
    }
    #[derive(Deserialize)]
    struct Incoming {
        #[serde(default)]
        kind: String,
        #[serde(default)]
        name: String,
        #[serde(default)]
        text: String,
        #[serde(default)]
        url: String,
    }
    let incoming: Incoming = match serde_json::from_slice(body) {
        Ok(value) => value,
        Err(_) => return error(StatusCode::BAD_REQUEST, "message is not valid JSON"),
    };
    let kind = incoming.kind.trim().to_string();
    let name = clean_name(&incoming.name);
    let text = incoming.text.trim().to_string();
    let url = incoming.url.trim().to_string();
    if kind != "message" && kind != "link" {
        return error(StatusCode::BAD_REQUEST, "kind must be message or link");
    }
    if private && name.is_none() {
        return error(StatusCode::BAD_REQUEST, "a student message needs a name");
    }
    if kind == "message" && (text.is_empty() || text.chars().count() > MAX_TEXT) {
        return error(StatusCode::BAD_REQUEST, "message needs 1..2000 characters");
    }
    if kind == "link" {
        if url.len() > 500 || !is_http_url(&url) {
            return error(StatusCode::BAD_REQUEST, "link must be an http(s) URL");
        }
        if text.chars().count() > MAX_TEXT {
            return error(StatusCode::BAD_REQUEST, "link caption is too long");
        }
    }
    let entry = Post {
        id: new_id("p"),
        kind,
        author: if private { "student" } else { "teacher" }.into(),
        name,
        text: if text.is_empty() { None } else { Some(text) },
        url: if url.is_empty() { None } else { Some(url) },
        file: None,
        filename: None,
        mime: None,
        size: None,
        private,
        at: now_millis(),
    };
    let mut feed = ctx.0.feed.lock().unwrap();
    let room_entry = feed.rooms.entry(room.to_string()).or_default();
    if room_entry.posts.len() >= MAX_POSTS {
        return error(StatusCode::TOO_MANY_REQUESTS, "room feed is full");
    }
    room_entry.posts.push(entry.clone());
    if let Err(message) = feed.save() {
        if let Some(room_entry) = feed.rooms.get_mut(room) {
            room_entry.posts.pop();
        }
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    json_response(StatusCode::OK, &json!({"ok": true, "post": entry}), &[])
}

fn list(ctx: &Ctx, room: &str, private: bool) -> Response {
    let feed = ctx.0.feed.lock().unwrap();
    let posts: Vec<Post> = feed
        .rooms
        .get(room)
        .map(|entry| {
            entry
                .posts
                .iter()
                .filter(|post| post.private == private)
                .cloned()
                .collect()
        })
        .unwrap_or_default();
    json_response(StatusCode::OK, &json!({"posts": posts}), &[])
}

#[cfg(test)]
mod tests {
    use super::{is_http_url, safe_filename, sniff_mime, valid_file_id, valid_post, Post};

    #[test]
    fn only_the_four_offered_formats_are_recognised_by_their_bytes() {
        assert_eq!(sniff_mime(b"%PDF-1.7\n"), Some("application/pdf"));
        assert_eq!(
            sniff_mime(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, 0]),
            Some("image/png")
        );
        assert_eq!(sniff_mime(&[0xff, 0xd8, 0xff, 0xe0]), Some("image/jpeg"));
        assert_eq!(sniff_mime(b"RIFF\0\0\0\0WEBPVP8 "), Some("image/webp"));
        assert_eq!(sniff_mime(b"<html>"), None);
    }

    #[test]
    fn a_filename_cannot_escape_its_folder() {
        assert_eq!(safe_filename("../../etc/passwd"), "passwd");
        assert_eq!(safe_filename("C:\\notes\\a.pdf"), "a.pdf");
        assert_eq!(safe_filename("\"x\";rm"), "xrm");
        assert_eq!(safe_filename("   "), "upload");
    }

    #[test]
    fn a_file_id_is_a_lowercase_hex_tag() {
        assert!(valid_file_id("f-0123456789abcdef"));
        assert!(!valid_file_id("f-0123456789ABCDEF"));
        assert!(!valid_file_id("p-0123456789abcdef"));
        assert!(!valid_file_id("f-123"));
    }

    #[test]
    fn links_must_be_http_and_posts_must_match_their_kind() {
        assert!(is_http_url("https://example.com/a?b=1"));
        assert!(!is_http_url("javascript:alert(1)"));
        assert!(!is_http_url("ftp://example.com"));
        assert!(!is_http_url("https://"));
        let message = Post {
            id: "p-0123456789abcdef".into(),
            kind: "message".into(),
            author: "teacher".into(),
            name: None,
            text: Some("hello".into()),
            url: None,
            file: None,
            filename: None,
            mime: None,
            size: None,
            private: false,
            at: 1,
        };
        assert!(valid_post(&message));
        let mut student = message.clone();
        student.author = "student".into();
        student.private = false;
        assert!(!valid_post(&student), "a student post is always private");
        let mut link = message.clone();
        link.kind = "link".into();
        link.text = None;
        assert!(!valid_post(&link), "a link needs its url");
        link.url = Some("https://example.com".into());
        assert!(valid_post(&link));
    }
}
