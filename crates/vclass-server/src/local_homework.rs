//! The homework book that lives inside the local classroom server.
//!
//! A LAN class has no Go gateway, so the gateway's `/api/gateway/assignments/...` contract is
//! answered here instead: the teacher token sets, reads and closes an assignment, the room's share
//! ticket hands one in, and the teacher marks a paper as read. It is link-scoped exactly like the
//! gateway version — names are self-declared and there is no score anywhere.

use std::collections::HashMap;
use std::path::PathBuf;

use axum::body::Bytes;
use axum::extract::{ConnectInfo, Path as AxumPath, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{json_response, may_write, now_millis, valid_room, Ctx};

const MAX_BODY: usize = 8_000;
const MAX_ROOMS: usize = 4_096;
const MAX_PER_ROOM: usize = 200;
const MAX_SUBMISSIONS: usize = 200;
const MAX_TITLE: usize = 120;
const MAX_INSTRUCTIONS: usize = 2_000;
const MAX_TEXT: usize = 4_000;
const MAX_STUDENT: usize = 64;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Submission {
    pub name: String,
    pub text: String,
    #[serde(default)]
    pub at: i64,
    #[serde(default)]
    pub checked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Assignment {
    pub id: String,
    pub room: String,
    pub title: String,
    #[serde(default)]
    pub instructions: String,
    #[serde(default)]
    pub created_at: i64,
    #[serde(default)]
    pub due_at: i64,
    #[serde(default)]
    pub closed: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub submissions: Vec<Submission>,
}

#[derive(Default, Serialize, Deserialize)]
struct Disk {
    #[serde(default)]
    schema: u32,
    #[serde(default)]
    rooms: HashMap<String, Vec<Assignment>>,
}

pub struct LocalHomework {
    rooms: HashMap<String, Vec<Assignment>>,
    path: Option<PathBuf>,
    seq: u64,
}

impl LocalHomework {
    /// The room's assignments, for the mark sheet. A clone, because the marks module must not hold
    /// this book's lock while it reads the register and the quiz.
    pub fn assignments(&self, room: &str) -> Vec<Assignment> {
        self.rooms.get(room).cloned().unwrap_or_default()
    }

    pub fn load(path: Option<PathBuf>) -> Self {
        let mut homework = Self {
            rooms: HashMap::new(),
            path,
            seq: 0,
        };
        let Some(path) = homework.path.clone() else {
            return homework;
        };
        let raw = match std::fs::read(&path) {
            Ok(raw) => raw,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return homework,
            Err(error) => {
                eprintln!("vclass-server: cannot read {}: {error}", path.display());
                return homework;
            }
        };
        let disk: Disk = match serde_json::from_slice(&raw) {
            Ok(disk) => disk,
            Err(error) => {
                eprintln!("vclass-server: cannot parse {}: {error}", path.display());
                return homework;
            }
        };
        if disk.schema != 1 || disk.rooms.len() > MAX_ROOMS {
            eprintln!("vclass-server: ignoring an incompatible homework file");
            return homework;
        }
        for (room, entries) in disk.rooms {
            if !valid_room(&room) || entries.len() > MAX_PER_ROOM {
                eprintln!("vclass-server: ignoring an invalid homework room");
                continue;
            }
            let mut kept = Vec::with_capacity(entries.len());
            for mut entry in entries {
                entry.room = room.clone();
                entry.title = entry.title.trim().to_string();
                if !valid_saved(&entry) {
                    continue;
                }
                entry.submissions.truncate(MAX_SUBMISSIONS);
                kept.push(entry);
            }
            homework.rooms.insert(room, kept);
        }
        homework
    }

    fn save(&self) -> Result<(), String> {
        let Some(path) = &self.path else {
            return Ok(());
        };
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let disk = Disk {
            schema: 1,
            rooms: self.rooms.clone(),
        };
        let data = serde_json::to_vec(&disk).map_err(|error| error.to_string())?;
        let temporary = path.with_extension("json.tmp");
        std::fs::write(&temporary, data).map_err(|error| error.to_string())?;
        std::fs::rename(&temporary, path).map_err(|error| error.to_string())
    }

    fn next_id(&mut self) -> String {
        self.seq += 1;
        format!("a-{}-{}", crate::random_hex(6), self.seq)
    }

    fn find(&mut self, room: &str, id: &str) -> Option<&mut Assignment> {
        self.rooms
            .get_mut(room)
            .and_then(|entries| entries.iter_mut().find(|entry| entry.id == id))
    }
}

fn valid_saved(entry: &Assignment) -> bool {
    !entry.id.is_empty()
        && !entry.title.trim().is_empty()
        && entry.title.chars().count() <= MAX_TITLE
        && entry.instructions.chars().count() <= MAX_INSTRUCTIONS
        && entry.submissions.len() <= MAX_SUBMISSIONS
        && entry.submissions.iter().all(|answer| {
            !answer.name.is_empty()
                && answer.name.chars().count() <= MAX_STUDENT
                && !answer.text.is_empty()
                && answer.text.chars().count() <= MAX_TEXT
        })
}

/// Trim, collapse inner runs of whitespace and cap the length — the same rule the gateway applies,
/// so one name does not become two rows.
fn normalise_name(raw: &str) -> Option<String> {
    let clean = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if clean.is_empty() {
        return None;
    }
    Some(clean.chars().take(MAX_STUDENT).collect())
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

pub async fn room_root(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath(room): AxumPath<String>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    match method {
        Method::POST => create(&ctx, &headers, addr, &room, &body),
        Method::GET => {
            if !teacher(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            list(&ctx, &room)
        }
        _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
    }
}

pub async fn room_item(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath((room, id)): AxumPath<(String, String)>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    // "open" is a keyword, not an assignment id: it is the only read a student may make
    if id == "open" {
        if method != Method::GET {
            return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
        }
        if !teacher_or_viewer(&ctx, &headers, addr, &room) {
            return error(StatusCode::UNAUTHORIZED, "share link required");
        }
        return open_sheet(&ctx, &room);
    }
    match method {
        Method::DELETE => {
            if !teacher(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            close(&ctx, &room, &id)
        }
        _ => {
            let _ = body;
            error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed")
        }
    }
}

pub async fn room_action(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath((room, id, action)): AxumPath<(String, String, String)>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    match action.as_str() {
        "submit" => {
            if method != Method::POST {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !teacher_or_viewer(&ctx, &headers, addr, &room) {
                return error(StatusCode::UNAUTHORIZED, "share link required");
            }
            submit(&ctx, &room, &id, &headers, &body)
        }
        "check" => {
            if method != Method::POST {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !teacher(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            check(&ctx, &room, &id, &body)
        }
        "csv" => {
            if method != Method::GET {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !teacher(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            sheet(&ctx, &room, &id)
        }
        _ => error(StatusCode::NOT_FOUND, "unknown homework endpoint"),
    }
}

#[derive(Deserialize)]
struct NewAssignment {
    #[serde(default)]
    title: String,
    #[serde(default)]
    instructions: String,
    #[serde(default)]
    due_at: i64,
}

fn create(ctx: &Ctx, headers: &HeaderMap, addr: std::net::SocketAddr, room: &str, body: &[u8]) -> Response {
    if !teacher(ctx, headers, addr) {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "assignment is too large");
    }
    let incoming: NewAssignment = match serde_json::from_slice(body) {
        Ok(value) => value,
        Err(_) => {
            return error(
                StatusCode::BAD_REQUEST,
                "assignment must be JSON like {\"title\":\"...\"}",
            )
        }
    };
    let title = incoming.title.trim().to_string();
    if title.is_empty() {
        return error(StatusCode::BAD_REQUEST, "an assignment needs a title");
    }
    if title.chars().count() > MAX_TITLE {
        return error(StatusCode::BAD_REQUEST, "the title is too long");
    }
    let instructions = incoming.instructions.trim().to_string();
    if instructions.chars().count() > MAX_INSTRUCTIONS {
        return error(StatusCode::BAD_REQUEST, "the instructions are too long");
    }

    let mut homework = ctx.0.homework.lock().unwrap();
    if homework.rooms.get(room).map(|entries| entries.len()).unwrap_or(0) >= MAX_PER_ROOM {
        return error(
            StatusCode::INSUFFICIENT_STORAGE,
            "this room has too many assignments",
        );
    }
    if !homework.rooms.contains_key(room) && homework.rooms.len() >= MAX_ROOMS {
        return error(
            StatusCode::INSUFFICIENT_STORAGE,
            "this classroom is holding too many rooms",
        );
    }
    let id = homework.next_id();
    let entry = Assignment {
        id,
        room: room.to_string(),
        title,
        instructions,
        created_at: now_millis(),
        due_at: incoming.due_at,
        closed: false,
        submissions: Vec::new(),
    };
    homework
        .rooms
        .entry(room.to_string())
        .or_default()
        .push(entry.clone());
    if let Err(message) = homework.save() {
        if let Some(entries) = homework.rooms.get_mut(room) {
            entries.pop();
        }
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    json_response(StatusCode::OK, &json!(entry), &[])
}

fn list(ctx: &Ctx, room: &str) -> Response {
    let homework = ctx.0.homework.lock().unwrap();
    let mut entries: Vec<Assignment> = homework.rooms.get(room).cloned().unwrap_or_default();
    for entry in &mut entries {
        entry
            .submissions
            .sort_by(|left, right| left.name.cmp(&right.name));
    }
    json_response(
        StatusCode::OK,
        &json!({"room": room, "assignments": entries, "count": entries.len()}),
        &[],
    )
}

/// The student's read: what was set, never who answered. A closed or past-due assignment is not
/// offered, because it can no longer be answered.
fn open_sheet(ctx: &Ctx, room: &str) -> Response {
    let homework = ctx.0.homework.lock().unwrap();
    let now = now_millis();
    let items: Vec<_> = homework
        .rooms
        .get(room)
        .map(|entries| {
            entries
                .iter()
                .filter(|entry| !entry.closed && !(entry.due_at > 0 && entry.due_at < now))
                .map(|entry| {
                    json!({
                        "id": entry.id,
                        "title": entry.title,
                        "instructions": entry.instructions,
                        "dueAt": entry.due_at,
                        "answers": entry.submissions.len(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    json_response(
        StatusCode::OK,
        &json!({"room": room, "assignments": items, "count": items.len()}),
        &[],
    )
}

#[derive(Deserialize)]
struct NewAnswer {
    #[serde(default)]
    name: String,
    #[serde(default)]
    text: String,
}

fn submit(ctx: &Ctx, room: &str, id: &str, headers: &HeaderMap, body: &[u8]) -> Response {
    if body.len() > MAX_TEXT + 1_000 {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "the answer is too large");
    }
    let incoming: NewAnswer = match serde_json::from_slice(body) {
        Ok(value) => value,
        Err(_) => {
            return error(
                StatusCode::BAD_REQUEST,
                "an answer must be JSON like {\"name\":\"Rahim\",\"text\":\"...\"}",
            )
        }
    };
    let token = headers
        .get(crate::local_roster::STUDENT_HEADER)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    let name = match ctx.0.roster.lock().unwrap().name_for(room, token, &incoming.name) {
        Ok(Some(name)) => name,
        Ok(None) => match normalise_name(&incoming.name) {
            Some(name) => name,
            None => {
                return error(StatusCode::BAD_REQUEST, "your name is needed for the answer");
            }
        },
        Err(reason) => return error(StatusCode::UNAUTHORIZED, &reason),
    };
    let text = incoming.text.trim().to_string();
    if text.is_empty() {
        return error(StatusCode::BAD_REQUEST, "an empty answer is not a submission");
    }
    if text.chars().count() > MAX_TEXT {
        return error(StatusCode::BAD_REQUEST, "the answer is too long");
    }

    let mut homework = ctx.0.homework.lock().unwrap();
    let now = now_millis();
    let Some(entry) = homework.find(room, id) else {
        return error(StatusCode::NOT_FOUND, "no such assignment");
    };
    if entry.closed {
        return error(StatusCode::CONFLICT, "this assignment is closed");
    }
    if entry.due_at > 0 && now > entry.due_at {
        return error(StatusCode::CONFLICT, "the deadline has passed");
    }
    let mut replaced = false;
    for answer in &mut entry.submissions {
        if answer.name == name {
            answer.text = text.clone();
            answer.at = now;
            answer.checked = false;
            replaced = true;
            break;
        }
    }
    if !replaced {
        if entry.submissions.len() >= MAX_SUBMISSIONS {
            return error(
                StatusCode::INSUFFICIENT_STORAGE,
                "this assignment has as many answers as it can hold",
            );
        }
        entry.submissions.push(Submission {
            name: name.clone(),
            text,
            at: now,
            checked: false,
        });
    }
    let answers = entry.submissions.len();
    if let Err(message) = homework.save() {
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "id": id, "name": name, "replaced": replaced, "answers": answers}),
        &[],
    )
}

#[derive(Deserialize)]
struct CheckBody {
    #[serde(default)]
    name: String,
    #[serde(default)]
    checked: Option<bool>,
}

fn check(ctx: &Ctx, room: &str, id: &str, body: &[u8]) -> Response {
    if body.len() > 1_000 {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "check is too large");
    }
    let incoming: CheckBody = match serde_json::from_slice(body) {
        Ok(value) => value,
        Err(_) => {
            return error(
                StatusCode::BAD_REQUEST,
                "check must be JSON like {\"name\":\"Rahim\",\"checked\":true}",
            )
        }
    };
    let Some(checked) = incoming.checked else {
        return error(
            StatusCode::BAD_REQUEST,
            "check must be JSON like {\"name\":\"Rahim\",\"checked\":true}",
        );
    };
    let Some(name) = normalise_name(&incoming.name) else {
        return error(StatusCode::BAD_REQUEST, "a name is needed");
    };

    let mut homework = ctx.0.homework.lock().unwrap();
    let Some(entry) = homework.find(room, id) else {
        return error(StatusCode::NOT_FOUND, "no such assignment");
    };
    let Some(answer) = entry.submissions.iter_mut().find(|answer| answer.name == name) else {
        return error(StatusCode::NOT_FOUND, "no answer from that name");
    };
    answer.checked = checked;
    if let Err(message) = homework.save() {
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "id": id, "name": name, "checked": checked}),
        &[],
    )
}

fn close(ctx: &Ctx, room: &str, id: &str) -> Response {
    let mut homework = ctx.0.homework.lock().unwrap();
    let Some(entry) = homework.find(room, id) else {
        return error(StatusCode::NOT_FOUND, "no such assignment");
    };
    entry.closed = true;
    let answers = entry.submissions.len();
    if let Err(message) = homework.save() {
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "id": id, "closed": true, "answers": answers}),
        &[],
    )
}

fn sheet(ctx: &Ctx, room: &str, id: &str) -> Response {
    let homework = ctx.0.homework.lock().unwrap();
    let Some(entry) = homework
        .rooms
        .get(room)
        .and_then(|entries| entries.iter().find(|entry| entry.id == id))
    else {
        return error(StatusCode::NOT_FOUND, "no such assignment");
    };
    let mut answers = entry.submissions.clone();
    answers.sort_by(|left, right| left.name.cmp(&right.name));
    let mut out = String::from("room,assignment,student,checked_by_teacher,handed_in,answer\n");
    for answer in &answers {
        let row = [
            room.to_string(),
            entry.title.clone(),
            answer.name.clone(),
            answer.checked.to_string(),
            iso_stamp(answer.at),
            answer.text.clone(),
        ];
        out.push_str(&row.map(csv_field).join(","));
        out.push('\n');
    }
    (
        StatusCode::OK,
        [
            ("Content-Type", "text/csv; charset=utf-8"),
            ("Cache-Control", "no-store"),
        ],
        out,
    )
        .into_response()
}

pub(crate) fn csv_field(value: String) -> String {
    if value.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value
    }
}

/// RFC 3339 in UTC, without pulling a date library in: the CSV is read by a teacher, not parsed.
pub(crate) fn iso_stamp(ms: i64) -> String {
    if ms <= 0 {
        return String::new();
    }
    let seconds = ms / 1_000;
    let days = seconds.div_euclid(86_400);
    let rest = seconds.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        rest / 3_600,
        (rest % 3_600) / 60,
        rest % 60
    )
}

/// Howard Hinnant's days-from-civil inverse, exact for every year the classroom will see.
fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    (if month <= 2 { year + 1 } else { year }, month, day)
}

#[cfg(test)]
mod tests {
    use super::{civil_from_days, csv_field, iso_stamp, normalise_name, valid_saved, Assignment};

    #[test]
    fn a_student_name_is_collapsed_and_capped() {
        assert_eq!(normalise_name("  Rahim   Uddin "), Some("Rahim Uddin".into()));
        assert_eq!(normalise_name("   "), None);
        assert_eq!(normalise_name("a".repeat(80).as_str()).unwrap().chars().count(), 64);
    }

    #[test]
    fn csv_fields_are_quoted_only_when_they_must_be() {
        assert_eq!(csv_field("plain".into()), "plain");
        assert_eq!(csv_field("a,b".into()), "\"a,b\"");
        assert_eq!(csv_field("say \"hi\"".into()), "\"say \"\"hi\"\"\"");
    }

    #[test]
    fn timestamps_are_rfc3339_utc() {
        assert_eq!(iso_stamp(0), "");
        assert_eq!(iso_stamp(1_700_000_000_000), "2023-11-14T22:13:20Z");
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(-1), (1969, 12, 31));
    }

    #[test]
    fn an_assignment_without_a_title_is_not_kept() {
        let mut entry = Assignment {
            id: "a-1".into(),
            room: "r".into(),
            title: "  ".into(),
            instructions: String::new(),
            created_at: 1,
            due_at: 0,
            closed: false,
            submissions: vec![],
        };
        assert!(!valid_saved(&entry));
        entry.title = "Fractions".into();
        assert!(valid_saved(&entry));
    }
}
