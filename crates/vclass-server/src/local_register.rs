//! The class register that lives inside the local classroom server.
//!
//! A LAN class has no Go gateway, so the gateway's `/api/gateway/attendance/...` contract is answered
//! here instead (ADR-096): the teacher opens the roll, a student checks in with a name and the room's
//! share ticket, the teacher marks a name present or absent, and the sheet exports as CSV. It is a roll
//! call, not identity: the name is what the student typed, so two students who type the same name share
//! a row, and the room link is the only credential a check-in carries.

use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;

use axum::body::Bytes;
use axum::extract::{ConnectInfo, Path as AxumPath, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::local_homework::{csv_field, iso_stamp};
use crate::{json_response, may_write, now_millis, valid_room, Ctx};

const MAX_BODY: usize = 2_000;
const MAX_ROOMS: usize = 4_096;
const MAX_STUDENTS: usize = 200;
const MAX_NAME: usize = 64;

/// One name on the roll. `first_at` is 0 for a student the teacher added as absent, so the sheet
/// never claims a check-in that did not happen.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Attendee {
    pub name: String,
    #[serde(default)]
    pub first_at: i64,
    #[serde(default)]
    pub last_at: i64,
    #[serde(default)]
    pub present: bool,
    /// the teacher has answered the roll for this name
    #[serde(default)]
    pub checked: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomRoll {
    #[serde(default)]
    pub open: bool,
    #[serde(default)]
    pub opened_at: i64,
    #[serde(default)]
    names: BTreeMap<String, Attendee>,
}

#[derive(Default, Serialize, Deserialize)]
struct Disk {
    #[serde(default)]
    schema: u32,
    #[serde(default)]
    rooms: HashMap<String, RoomRoll>,
}

pub struct LocalRegister {
    rooms: HashMap<String, RoomRoll>,
    path: Option<PathBuf>,
}

impl LocalRegister {
    pub fn load(path: Option<PathBuf>) -> Self {
        let mut register = Self {
            rooms: HashMap::new(),
            path,
        };
        let Some(path) = register.path.clone() else {
            return register;
        };
        let raw = match std::fs::read(&path) {
            Ok(raw) => raw,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return register,
            Err(error) => {
                eprintln!("vclass-server: cannot read {}: {error}", path.display());
                return register;
            }
        };
        let disk: Disk = match serde_json::from_slice(&raw) {
            Ok(disk) => disk,
            Err(error) => {
                eprintln!("vclass-server: cannot parse {}: {error}", path.display());
                return register;
            }
        };
        if disk.schema != 1 || disk.rooms.len() > MAX_ROOMS {
            eprintln!("vclass-server: ignoring an incompatible register file");
            return register;
        }
        for (room, mut roll) in disk.rooms {
            if !valid_room(&room) {
                eprintln!("vclass-server: ignoring an invalid register room");
                continue;
            }
            roll.names.retain(|name, _| normalise_name(name).as_deref() == Some(name.as_str()));
            if roll.names.len() > MAX_STUDENTS {
                eprintln!("vclass-server: ignoring an oversized register room");
                continue;
            }
            register.rooms.insert(room, roll);
        }
        register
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

    /// The roll as a teacher reads it: present names first, then alphabetical.
    pub fn students(&self, room: &str) -> Vec<Attendee> {
        let mut students: Vec<Attendee> = self
            .rooms
            .get(room)
            .map(|roll| roll.names.values().cloned().collect())
            .unwrap_or_default();
        students.sort_by(|left, right| {
            right
                .present
                .cmp(&left.present)
                .then_with(|| left.name.cmp(&right.name))
        });
        students
    }

    /// What the mark sheet reads: the roll for one room, open or closed.
    pub fn roll(&self, room: &str) -> Option<&RoomRoll> {
        self.rooms.get(room)
    }

    fn view(&self, room: &str) -> serde_json::Value {
        let students = self.students(room);
        let present = students.iter().filter(|student| student.present).count();
        let (open, opened_at) = self
            .rooms
            .get(room)
            .map(|roll| (roll.open, roll.opened_at))
            .unwrap_or((false, 0));
        json!({
            "room": room,
            "open": open,
            "openedAt": opened_at,
            "present": present,
            "students": students,
        })
    }
}

/// Trim, collapse inner runs of whitespace and cap the length — the same rule the gateway applies, so
/// one name does not become two rows.
pub fn normalise_name(raw: &str) -> Option<String> {
    let clean = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if clean.is_empty() {
        return None;
    }
    Some(clean.chars().take(MAX_NAME).collect())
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

/// `POST` opens the roll and `DELETE` closes it; `GET` is the teacher's sheet. A student never reads
/// this — `status` is the only public answer.
pub async fn room_root(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath(room): AxumPath<String>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let _ = body;
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    if !teacher(&ctx, &headers, addr) {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    match method {
        Method::GET => {
            let register = ctx.0.register.lock().unwrap();
            json_response(StatusCode::OK, &register.view(&room), &[])
        }
        Method::POST => {
            let mut register = ctx.0.register.lock().unwrap();
            if !register.rooms.contains_key(&room) && register.rooms.len() >= MAX_ROOMS {
                return error(
                    StatusCode::INSUFFICIENT_STORAGE,
                    "this classroom server is holding too many rooms",
                );
            }
            let roll = register.rooms.entry(room.clone()).or_default();
            roll.open = true;
            roll.opened_at = now_millis();
            if let Err(message) = register.save() {
                return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
            }
            json_response(StatusCode::OK, &register.view(&room), &[])
        }
        Method::DELETE => {
            let mut register = ctx.0.register.lock().unwrap();
            let roll = register.rooms.entry(room.clone()).or_default();
            roll.open = false;
            if let Err(message) = register.save() {
                return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
            }
            json_response(StatusCode::OK, &register.view(&room), &[])
        }
        _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
    }
}

pub async fn room_action(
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
        "present" => {
            if method != Method::POST {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !viewer(&ctx, &headers, &room) {
                return error(StatusCode::UNAUTHORIZED, "share link required");
            }
            check_in(&ctx, &room, &headers, &body)
        }
        "status" => {
            if method != Method::GET {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !viewer(&ctx, &headers, &room) {
                return error(StatusCode::UNAUTHORIZED, "share link required");
            }
            status(&ctx, &room)
        }
        "mark" => {
            if method != Method::POST {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !teacher(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            mark(&ctx, &room, &body)
        }
        "csv" => {
            if method != Method::GET {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !teacher(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            sheet(&ctx, &room)
        }
        _ => error(StatusCode::NOT_FOUND, "unknown attendance endpoint"),
    }
}

#[derive(Deserialize)]
struct CheckIn {
    #[serde(default)]
    name: String,
}

fn check_in(ctx: &Ctx, room: &str, headers: &HeaderMap, body: &[u8]) -> Response {
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "check-in is too large");
    }
    let incoming: CheckIn = match serde_json::from_slice(body) {
        Ok(value) => value,
        Err(_) => return error(StatusCode::BAD_REQUEST, "check-in must be JSON with a name"),
    };
    // a room with a roll names the student from their token, so a typed name cannot invent a row
    let token = headers
        .get(crate::local_roster::STUDENT_HEADER)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    let name = match ctx.0.roster.lock().unwrap().name_for(room, token, &incoming.name) {
        Ok(Some(name)) => name,
        Ok(None) => match normalise_name(&incoming.name) {
            Some(name) => name,
            None => {
                return error(
                    StatusCode::BAD_REQUEST,
                    "your name is needed for the attendance sheet",
                );
            }
        },
        Err(reason) => return error(StatusCode::UNAUTHORIZED, &reason),
    };

    let mut register = ctx.0.register.lock().unwrap();
    let Some(roll) = register.rooms.get_mut(room) else {
        return error(StatusCode::CONFLICT, "the attendance sheet is not open");
    };
    if !roll.open {
        return error(StatusCode::CONFLICT, "the attendance sheet is not open");
    }
    let at = now_millis();
    let seen = roll.names.contains_key(&name);
    if !seen && roll.names.len() >= MAX_STUDENTS {
        return error(
            StatusCode::INSUFFICIENT_STORAGE,
            "this room's attendance sheet is full",
        );
    }
    let first_at = match roll.names.get_mut(&name) {
        Some(student) => {
            student.last_at = at;
            student.first_at
        }
        None => {
            roll.names.insert(
                name.clone(),
                Attendee {
                    name: name.clone(),
                    first_at: at,
                    last_at: at,
                    present: true,
                    checked: false,
                },
            );
            at
        }
    };
    let present = roll.names.values().filter(|student| student.present).count();
    if let Err(message) = register.save() {
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "name": name, "firstAt": first_at, "seen": seen, "present": present}),
        &[],
    )
}

#[derive(Deserialize)]
struct MarkBody {
    #[serde(default)]
    name: String,
    #[serde(default)]
    present: Option<bool>,
}

/// The teacher's correction: "Rahim was here", "Karim did not come". A name the teacher types that
/// never checked in is an absent row with `firstAt = 0`.
fn mark(ctx: &Ctx, room: &str, body: &[u8]) -> Response {
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "mark is too large");
    }
    let incoming: MarkBody = match serde_json::from_slice(body) {
        Ok(value) => value,
        Err(_) => {
            return error(
                StatusCode::BAD_REQUEST,
                "mark must be JSON like {\"name\":\"Rahim\",\"present\":false}",
            )
        }
    };
    let Some(present) = incoming.present else {
        return error(
            StatusCode::BAD_REQUEST,
            "mark must be JSON like {\"name\":\"Rahim\",\"present\":false}",
        );
    };
    let Some(name) = normalise_name(&incoming.name) else {
        return error(StatusCode::BAD_REQUEST, "a name is needed");
    };

    let mut register = ctx.0.register.lock().unwrap();
    if !register.rooms.contains_key(room) && register.rooms.len() >= MAX_ROOMS {
        return error(
            StatusCode::INSUFFICIENT_STORAGE,
            "this classroom server is holding too many rooms",
        );
    }
    let roll = register.rooms.entry(room.to_string()).or_default();
    match roll.names.get_mut(&name) {
        Some(student) => {
            student.present = present;
            student.checked = true;
        }
        None => {
            if roll.names.len() >= MAX_STUDENTS {
                return error(
                    StatusCode::INSUFFICIENT_STORAGE,
                    "this room's attendance sheet is full",
                );
            }
            roll.names.insert(
                name.clone(),
                Attendee {
                    name,
                    first_at: 0,
                    last_at: now_millis(),
                    present,
                    checked: true,
                },
            );
        }
    }
    if let Err(message) = register.save() {
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    json_response(StatusCode::OK, &register.view(room), &[])
}

/// The only public read: a student needs to know whether the roll is open, not who is on it.
fn status(ctx: &Ctx, room: &str) -> Response {
    let register = ctx.0.register.lock().unwrap();
    let (open, opened_at, present) = match register.rooms.get(room) {
        Some(roll) => (
            roll.open,
            roll.opened_at,
            roll.names.values().filter(|student| student.present).count(),
        ),
        None => (false, 0, 0),
    };
    json_response(
        StatusCode::OK,
        &json!({"open": open, "openedAt": opened_at, "present": present}),
        &[],
    )
}

/// One row per student, present or not, in name order.
fn sheet(ctx: &Ctx, room: &str) -> Response {
    let register = ctx.0.register.lock().unwrap();
    let mut students = register.students(room);
    students.sort_by(|left, right| left.name.cmp(&right.name));
    let mut out =
        String::from("room,student,present,checked_by_teacher,first_check_in,last_seen\n");
    for student in &students {
        let row = [
            room.to_string(),
            student.name.clone(),
            student.present.to_string(),
            student.checked.to_string(),
            iso_stamp(student.first_at),
            iso_stamp(student.last_at),
        ];
        out.push_str(&row.map(csv_field).join(","));
        out.push('\n');
    }
    let disposition = format!("attachment; filename=\"attendance-{room}.csv\"");
    (
        StatusCode::OK,
        [
            ("Content-Type", "text/csv; charset=utf-8"),
            ("Cache-Control", "no-store"),
            ("Content-Disposition", disposition.as_str()),
        ],
        out,
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::{normalise_name, Attendee, LocalRegister, RoomRoll};

    fn register_with(room: &str, names: &[(&str, bool)]) -> LocalRegister {
        let mut roll = RoomRoll {
            open: true,
            opened_at: 7,
            ..RoomRoll::default()
        };
        for (name, present) in names {
            roll.names.insert(
                (*name).to_string(),
                Attendee {
                    name: (*name).to_string(),
                    first_at: 10,
                    last_at: 10,
                    present: *present,
                    checked: true,
                },
            );
        }
        let mut register = LocalRegister::load(None);
        register.rooms.insert(room.to_string(), roll);
        register
    }

    #[test]
    fn a_student_name_is_collapsed_and_capped() {
        assert_eq!(normalise_name("  Rahim   Uddin "), Some("Rahim Uddin".into()));
        assert_eq!(normalise_name("   "), None);
        assert_eq!(
            normalise_name("a".repeat(80).as_str()).unwrap().chars().count(),
            64
        );
    }

    #[test]
    fn the_roll_puts_present_names_first_and_then_sorts_by_name() {
        let register = register_with("l9", &[("Karim", false), ("Zara", true), ("Amin", true)]);
        let names: Vec<String> = register
            .students("l9")
            .into_iter()
            .map(|student| student.name)
            .collect();
        assert_eq!(names, vec!["Amin", "Zara", "Karim"]);
    }

    #[test]
    fn an_unknown_room_has_an_empty_roll_and_no_status() {
        let register = LocalRegister::load(None);
        assert!(register.students("nope").is_empty());
        assert!(register.roll("nope").is_none());
        assert_eq!(register.view("nope")["present"], 0);
        assert_eq!(register.view("nope")["open"], false);
    }

    #[test]
    fn a_saved_register_loads_only_valid_rooms_and_names() {
        let dir = std::env::temp_dir().join(format!("vclass-register-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("register.json");
        let data = serde_json::json!({
            "schema": 1,
            "rooms": {
                "l9": {"open": true, "openedAt": 5, "names": {
                    "Rahim": {"name": "Rahim", "firstAt": 4, "lastAt": 4, "present": true, "checked": false},
                    "  ": {"name": "  ", "firstAt": 1, "lastAt": 1, "present": true, "checked": false}
                }},
                "bad room!": {"open": true, "names": {}}
            }
        });
        std::fs::write(&path, serde_json::to_vec(&data).unwrap()).unwrap();
        let register = LocalRegister::load(Some(path.clone()));
        assert!(register.roll("bad room!").is_none());
        let students = register.students("l9");
        assert_eq!(students.len(), 1);
        assert_eq!(students[0].name, "Rahim");
        assert!(!students[0].checked);
        let _ = std::fs::remove_file(&path);
    }
}
