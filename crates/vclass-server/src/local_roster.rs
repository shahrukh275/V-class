//! The class roll that lives inside the local classroom server (ADR-120).
//!
//! A LAN class has no Go gateway, so the gateway's roll is answered here the same way: the teacher publishes
//! the names once, the server mints a short join code per student, a student claims a code and gets a signed
//! token, and every student write (check-in, quiz answer, homework paper) takes its name from that token.
//! A room with no roll keeps the old typed-name path, so an existing class is not locked out.
//!
//! The token is `HMAC-SHA256(secret, room|id|code)` cut to 16 bytes, so nothing per student is stored and a
//! reissued code ends the token minted from the old one (ADR-127). The secret is written beside the classroom
//! file, so a restart does not log the class out.

use std::collections::HashMap;
use std::path::PathBuf;

use axum::body::Bytes;
use axum::extract::{ConnectInfo, Path as AxumPath, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use hmac::{Hmac, Mac};
use rand::Rng;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::Sha256;

use crate::{json_response, now_millis, valid_room, Ctx};

const MAX_BODY: usize = 8_000;
const MAX_ROOMS: usize = 4_096;
const MAX_STUDENTS: usize = 200;
const MAX_NAME: usize = 64;
pub const CODE_LENGTH: usize = 6;
/// The alphabet a code is read aloud from: no 0/O, 1/I/L, so a code cannot be misheard.
const CODE_ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
pub const STUDENT_HEADER: &str = "x-vclass-student";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RosterEntry {
    pub id: String,
    pub name: String,
    pub code: String,
    pub roll: usize,
    /// Set by a reissue only, so an old roll file still loads and a card can say *why* a code changed (ADR-141).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rotated_at: Option<i64>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub rotate_reason: String,
}

/// A reissue reason is a short teacher note on the card and in the CSV, capped and stripped of control characters.
pub const MAX_ROTATE_REASON: usize = 80;

pub fn clean_rotate_reason(raw: &str) -> String {
    let flattened: String = raw
        .chars()
        .filter_map(|ch| match ch {
            '\n' | '\r' | '\t' => Some(' '),
            ch if ch.is_control() => None,
            ch => Some(ch),
        })
        .collect();
    let trimmed = flattened.split_whitespace().collect::<Vec<_>>().join(" ");
    trimmed.chars().take(MAX_ROTATE_REASON).collect()
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct RoomRoster {
    #[serde(default)]
    entries: Vec<RosterEntry>,
    #[serde(default)]
    at: i64,
}

#[derive(Default, Serialize, Deserialize)]
struct Disk {
    #[serde(default)]
    schema: u32,
    #[serde(default)]
    rooms: HashMap<String, RoomRoster>,
}

pub struct LocalRoster {
    rooms: HashMap<String, RoomRoster>,
    dir: Option<PathBuf>,
    secret: Vec<u8>,
}

impl LocalRoster {
    pub fn load(dir: Option<PathBuf>) -> Self {
        let secret = load_secret(dir.as_ref());
        let rooms = match dir.as_ref().and_then(|dir| std::fs::read(super::roster_path(dir)).ok()) {
            Some(bytes) => serde_json::from_slice::<Disk>(&bytes)
                .map(|disk| disk.rooms)
                .unwrap_or_default(),
            None => HashMap::new(),
        };
        Self {
            rooms,
            dir,
            secret,
        }
    }

    fn save(&self) {
        let Some(dir) = self.dir.as_ref() else { return };
        let disk = Disk {
            schema: 1,
            rooms: self.rooms.clone(),
        };
        if let Ok(bytes) = serde_json::to_vec(&disk) {
            let _ = std::fs::write(super::roster_path(dir), bytes);
        }
    }

    /// The entries of a room, empty when the class has no roll.
    pub fn entries(&self, room: &str) -> Vec<RosterEntry> {
        self.rooms.get(room).map(|r| r.entries.clone()).unwrap_or_default()
    }

    /// Replace a room's roll with these names, minting a code and an id for each.
    pub fn publish(&mut self, room: &str, names: Vec<String>) -> Result<Vec<RosterEntry>, String> {
        let mut clean: Vec<String> = Vec::new();
        for raw in names {
            let name = raw.trim().to_string();
            if name.is_empty() {
                continue;
            }
            if name.chars().count() > MAX_NAME {
                return Err(format!("নাম অনেক বড় · name too long: {}", name));
            }
            if clean.iter().any(|seen| same_name(seen, &name)) {
                return Err(format!("একই নাম দুইবার · duplicate name: {}", name));
            }
            clean.push(name);
        }
        if clean.is_empty() {
            return Err("empty roll".into());
        }
        if clean.len() > MAX_STUDENTS {
            return Err("the roll is full".into());
        }
        if self.rooms.len() >= MAX_ROOMS && !self.rooms.contains_key(room) {
            return Err("too many rooms".into());
        }

        let mut rng = rand::thread_rng();
        // a name already on the roll keeps its id and its code, so removing one child or adding one does not
        // invalidate the code every other child has written down (ADR-127)
        let keep: Vec<RosterEntry> = self.rooms.get(room).map(|r| r.entries.clone()).unwrap_or_default();
        let mut used: Vec<String> = Vec::new();
        for name in &clean {
            if let Some(kept) = keep.iter().find(|entry| same_name(&entry.name, name)) {
                used.push(kept.code.clone());
            }
        }
        let mut entries = Vec::with_capacity(clean.len());
        for (index, name) in clean.into_iter().enumerate() {
            if let Some(kept) = keep.iter().find(|entry| same_name(&entry.name, &name)) {
                entries.push(RosterEntry {
                    id: kept.id.clone(),
                    name,
                    code: kept.code.clone(),
                    roll: index + 1,
                    rotated_at: kept.rotated_at,
                    rotate_reason: kept.rotate_reason.clone(),
                });
                continue;
            }
            let mut code = String::new();
            for _ in 0..200 {
                code = (0..CODE_LENGTH)
                    .map(|_| CODE_ALPHABET[rng.gen_range(0..CODE_ALPHABET.len())] as char)
                    .collect();
                if !used.contains(&code) {
                    break;
                }
            }
            used.push(code.clone());
            entries.push(RosterEntry {
                id: format!("st_{:04x}{:04x}", index + 1, rng.gen::<u16>()),
                name,
                code,
                roll: index + 1,
                rotated_at: None,
                rotate_reason: String::new(),
            });
        }
        self.rooms.insert(
            room.to_string(),
            RoomRoster {
                entries: entries.clone(),
                at: now_millis(),
            },
        );
        self.save();
        Ok(entries)
    }

    /// Mint a new join code for one student, keeping their id and roll number. The old code stops working, and so
    /// does every token minted from it (ADR-127).
    pub fn rotate(&mut self, room: &str, name: &str) -> Result<RosterEntry, String> {
        self.rotate_with_reason(room, name, "")
    }

    /// The same reissue, carrying the teacher's note about *why* the code changed (ADR-141).
    pub fn rotate_with_reason(&mut self, room: &str, name: &str, reason: &str) -> Result<RosterEntry, String> {
        let Some(existing) = self.rooms.get(room) else {
            return Err("এই ক্লাসে রোল নেই · this room has no roll".into());
        };
        let Some(target) = existing
            .entries
            .iter()
            .find(|entry| same_name(&entry.name, name))
            .cloned()
        else {
            return Err(format!("নামটি রোলে নেই · not on the roll: {}", name));
        };
        let mut rng = rand::thread_rng();
        let mut code = String::new();
        for _ in 0..200 {
            code = (0..CODE_LENGTH)
                .map(|_| CODE_ALPHABET[rng.gen_range(0..CODE_ALPHABET.len())] as char)
                .collect();
            if !existing.entries.iter().any(|entry| entry.code == code) {
                break;
            }
        }
        let mut updated = target.clone();
        updated.code = code;
        updated.rotated_at = Some(now_millis());
        updated.rotate_reason = clean_rotate_reason(reason);
        let room_roster = self.rooms.get_mut(room).expect("the room was just read");
        for entry in room_roster.entries.iter_mut() {
            if entry.id == updated.id {
                entry.code = updated.code.clone();
                entry.rotated_at = updated.rotated_at;
                entry.rotate_reason = updated.rotate_reason.clone();
            }
        }
        room_roster.at = now_millis();
        self.save();
        Ok(updated)
    }

    fn entry_for_code(&self, room: &str, code: &str) -> Option<RosterEntry> {
        let wanted = normalise_code(code);
        self.rooms
            .get(room)?
            .entries
            .iter()
            .find(|entry| entry.code == wanted)
            .cloned()
    }

    fn entry_for_token(&self, room: &str, token: &str) -> Option<RosterEntry> {
        let token = token.trim();
        if token.is_empty() {
            return None;
        }
        self.rooms
            .get(room)?
            .entries
            .iter()
            .find(|entry| constant_time_eq(&entry_token(room, entry, &self.secret), token))
            .cloned()
    }

    /// The name a student write belongs to.
    ///
    /// `Ok(Some(name))` when a roll names them, `Ok(None)` when the room has no roll (the typed name path),
    /// and `Err` when the room has a roll and the token is missing or wrong — a student may not invent a row.
    pub fn name_for(
        &self,
        room: &str,
        token: &str,
        _declared: &str,
    ) -> Result<Option<String>, String> {
        let has_roll = self.rooms.get(room).map(|r| !r.entries.is_empty()).unwrap_or(false);
        if !has_roll {
            return Ok(None);
        }
        match self.entry_for_token(room, token) {
            Some(entry) => Ok(Some(entry.name)),
            None => Err("this class runs on a roll: join with your code first".into()),
        }
    }
}

fn same_name(a: &str, b: &str) -> bool {
    let norm = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
    norm(a) == norm(b)
}

fn normalise_code(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn entry_token(room: &str, entry: &RosterEntry, secret: &[u8]) -> String {
    // the join code is part of the token, so reissuing a code ends the authority of the old device (ADR-127)
    let mut mac = Hmac::<Sha256>::new_from_slice(secret).expect("hmac accepts any key length");
    mac.update(room.as_bytes());
    mac.update(b"|");
    mac.update(entry.id.as_bytes());
    mac.update(b"|");
    mac.update(entry.code.as_bytes());
    hex::encode(&mac.finalize().into_bytes()[..16])
}

fn load_secret(dir: Option<&PathBuf>) -> Vec<u8> {
    if let Some(dir) = dir {
        let path = super::roster_secret_path(dir);
        if let Ok(saved) = std::fs::read(&path) {
            if saved.len() >= 32 {
                return saved;
            }
        }
        let mut secret = vec![0u8; 32];
        rand::thread_rng().fill(&mut secret[..]);
        let _ = std::fs::write(path, &secret);
        return secret;
    }
    let mut secret = vec![0u8; 32];
    rand::thread_rng().fill(&mut secret[..]);
    secret
}

/// `GET` is the teacher's roll, `POST` publishes it, `DELETE` clears it.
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
    if !teacher(&ctx, &headers, addr) {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    match method {
        Method::GET => {
            let mut roster = ctx.0.roster.lock().unwrap();
            json_response(StatusCode::OK, &json!({ "room": room, "entries": roster.entries(&room) }), &[])
        }
        Method::POST => {
            if body.len() > MAX_BODY {
                return error(StatusCode::PAYLOAD_TOO_LARGE, "the roll is too large");
            }
            #[derive(Deserialize)]
            struct Incoming {
                #[serde(default)]
                names: Vec<String>,
            }
            let incoming: Incoming = match serde_json::from_slice(&body) {
                Ok(value) => value,
                Err(_) => return error(StatusCode::BAD_REQUEST, "the roll must be JSON with names"),
            };
            let mut roster = ctx.0.roster.lock().unwrap();
            match roster.publish(&room, incoming.names) {
                Ok(entries) => json_response(StatusCode::OK, &json!({ "room": room, "entries": entries, "count": entries.len() }), &[]),
                Err(reason) => json_response(StatusCode::CONFLICT, &json!({ "error": reason, "duplicates": [] }), &[]),
            }
        }
        Method::DELETE => {
            let mut roster = ctx.0.roster.lock().unwrap();
            let _ = roster.publish(&room, vec![String::new()]);
            json_response(StatusCode::OK, &json!({ "room": room, "cleared": true }), &[])
        }
        _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
    }
}

/// `POST /join` takes a code and answers only this student's name and token.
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
    if action == "rotate" {
        return rotate_code(ctx, room, method, headers, addr, body).await;
    }
    if action != "join" {
        return error(StatusCode::NOT_FOUND, "unknown action");
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    if !viewer(&ctx, &headers, &room) {
        return error(StatusCode::UNAUTHORIZED, "share link required");
    }
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "the join is too large");
    }
    #[derive(Deserialize)]
    struct Incoming {
        #[serde(default)]
        code: String,
    }
    let incoming: Incoming = match serde_json::from_slice(&body) {
        Ok(value) => value,
        Err(_) => return error(StatusCode::BAD_REQUEST, "the join must be JSON with a code"),
    };
    let roster = ctx.0.roster.lock().unwrap();
    match roster.entry_for_code(&room, &incoming.code) {
        Some(entry) => {
            let token = entry_token(&room, &entry, &roster.secret);
            json_response(StatusCode::OK, &json!({ "studentId": entry.id, "name": entry.name, "token": token }), &[])
        }
        None => error(StatusCode::NOT_FOUND, "this code is not on the roll"),
    }
}

/// `POST /rotate` reissues one student's join code. Teacher only: the old code stops working and so does every token
/// minted from it, which is what a leaked code needs (ADR-127).
async fn rotate_code(
    ctx: Ctx,
    room: String,
    method: Method,
    headers: HeaderMap,
    addr: std::net::SocketAddr,
    body: Bytes,
) -> Response {
    if !teacher(&ctx, &headers, addr) {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "the request is too large");
    }
    #[derive(Deserialize)]
    struct Incoming {
        #[serde(default)]
        name: String,
        #[serde(default)]
        reason: String,
    }
    let incoming: Incoming = match serde_json::from_slice(&body) {
        Ok(value) => value,
        Err(_) => return error(StatusCode::BAD_REQUEST, "a reissue needs JSON with a name"),
    };
    let mut roster = ctx.0.roster.lock().unwrap();
    match roster.rotate_with_reason(&room, &incoming.name, &incoming.reason) {
        Ok(entry) => json_response(StatusCode::OK, &json!({ "ok": true, "room": room, "entry": entry }), &[]),
        Err(reason) => error(StatusCode::NOT_FOUND, &reason),
    }
}

fn teacher(ctx: &Ctx, headers: &HeaderMap, addr: std::net::SocketAddr) -> bool {
    crate::may_write(headers, addr, &ctx.0.token)
}

fn viewer(ctx: &Ctx, headers: &HeaderMap, room: &str) -> bool {
    ctx.0
        .shares
        .lock()
        .unwrap()
        .authorize_viewer(headers, room)
        .is_ok()
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({ "error": message }), &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn roster() -> LocalRoster {
        LocalRoster::load(None)
    }

    #[test]
    fn publishing_mints_a_unique_readable_code_per_student() {
        let mut roster = roster();
        let entries = roster
            .publish("s_a_r1", vec!["রহিম".into(), "করিম".into(), "জবা".into()])
            .expect("publish");
        assert_eq!(entries.len(), 3);
        assert_eq!(entries[0].roll, 1);
        let mut seen = Vec::new();
        for entry in &entries {
            assert_eq!(entry.code.len(), CODE_LENGTH);
            for ch in entry.code.chars() {
                assert!("ABCDEFGHJKMNPQRSTUVWXYZ23456789".contains(ch), "code {ch}");
            }
            assert!(!seen.contains(&entry.code), "two students share a code");
            seen.push(entry.code.clone());
        }
    }

    #[test]
    fn a_repeated_name_is_refused() {
        let mut roster = roster();
        let err = roster
            .publish("s_a_r2", vec!["রহিম".into(), "রহিম ".into()])
            .expect_err("duplicate");
        assert!(err.contains("duplicate"), "{err}");
    }

    #[test]
    fn a_join_answers_the_name_and_a_token_and_nothing_else() {
        let mut roster = roster();
        let entries = roster.publish("s_a_r3", vec!["রহিম".into()]).unwrap();
        let entry = roster
            .entry_for_code("s_a_r3", &entries[0].code.to_lowercase())
            .expect("a code is case-insensitive");
        assert_eq!(entry.name, "রহিম");
        let token = entry_token("s_a_r3", &entry, &roster.secret);
        assert_eq!(roster.name_for("s_a_r3", &token, "যে কেউ").unwrap(), Some("রহিম".into()));
    }

    #[test]
    fn a_room_with_a_roll_refuses_a_tokenless_write() {
        let mut roster = roster();
        roster.publish("s_a_r4", vec!["রহিম".into()]).unwrap();
        assert!(roster.name_for("s_a_r4", "", "রহিম").is_err());
        assert!(roster.name_for("s_a_r4", "deadbeef", "রহিম").is_err());
    }

    #[test]
    fn a_room_without_a_roll_keeps_the_typed_name() {
        let roster = roster();
        assert_eq!(roster.name_for("s_a_r5", "", "নাম").unwrap(), None);
    }

    #[test]
    fn a_republish_keeps_the_codes_of_the_names_that_stay() {
        let mut roster = roster();
        let first = roster
            .publish("s_a_r8", vec!["রহিম".into(), "করিম".into(), "জবা".into()])
            .unwrap();
        let second = roster
            .publish("s_a_r8", vec!["রহিম".into(), "জবা".into(), "নতুন".into()])
            .unwrap();
        assert_eq!(second.len(), 3);
        assert_eq!(second[0].code, first[0].code, "a name that stayed keeps its code");
        assert_eq!(second[0].id, first[0].id);
        assert_eq!(second[1].code, first[2].code);
        assert_ne!(second[2].code, first[1].code, "a new name needs a code of its own");
        assert!(
            roster.entry_for_code("s_a_r8", &first[1].code).is_none(),
            "the removed child's code must not join"
        );
        assert!(roster.entry_for_code("s_a_r8", &second[2].code).is_some());
    }

    #[test]
    fn rotating_a_code_ends_the_old_code_and_the_old_token() {
        let mut roster = roster();
        let entries = roster
            .publish("s_a_r9", vec!["রহিম".into(), "করিম".into()])
            .unwrap();
        let old_code = entries[0].code.clone();
        let old_token = entry_token("s_a_r9", &entries[0], &roster.secret);
        assert_eq!(roster.name_for("s_a_r9", &old_token, "").unwrap(), Some("রহিম".into()));

        let fresh = roster.rotate("s_a_r9", "রহিম").expect("rotate");
        assert_ne!(fresh.code, old_code);
        assert_eq!(fresh.id, entries[0].id, "the student keeps their id");
        assert!(roster.entry_for_code("s_a_r9", &old_code).is_none(), "the old code is dead");
        assert!(roster.entry_for_code("s_a_r9", &fresh.code).is_some());
        assert!(roster.name_for("s_a_r9", &old_token, "").is_err(), "the old token is dead too");
        let after = roster.entries("s_a_r9");
        assert_eq!(after[1].code, entries[1].code, "the other student is untouched");
    }

    #[test]
    fn a_rotate_reason_rides_on_the_card_and_a_republish_keeps_it() {
        let mut roster = roster();
        roster.publish("s_a_r11", vec!["রহিম".into(), "করিম".into()]).unwrap();
        let fresh = roster
            .rotate_with_reason("s_a_r11", "রহিম", "  কার্ড\nহারিয়ে গেছে  ")
            .expect("rotate");
        assert_eq!(fresh.rotate_reason, "কার্ড হারিয়ে গেছে", "trimmed onto one line");
        assert!(fresh.rotated_at.unwrap_or(0) > 0, "a rotation carries its time");

        // a plain rotate clears the note: the newest event is the one the card shows
        let plain = roster.rotate("s_a_r11", "করিম").expect("rotate");
        assert_eq!(plain.rotate_reason, "");

        // a republish keeps each kept child's own history and leaves the new row blank
        let republished = roster
            .publish("s_a_r11", vec!["রহিম".into(), "নতুন".into()])
            .unwrap();
        assert_eq!(republished[0].rotate_reason, "কার্ড হারিয়ে গেছে");
        assert_eq!(republished[1].rotate_reason, "", "a fresh card has no reason");
    }

    #[test]
    fn a_rotate_reason_is_capped_and_stripped() {
        assert_eq!(clean_rotate_reason("a\tb\nc"), "a b c");
        assert_eq!(clean_rotate_reason("   "), "");
        assert_eq!(clean_rotate_reason(&"ক".repeat(200)).chars().count(), MAX_ROTATE_REASON);
    }

    #[test]
    fn rotating_a_name_that_is_not_on_the_roll_is_refused() {
        let mut roster = roster();
        assert!(roster.rotate("s_a_r10", "রহিম").is_err(), "no roll");
        roster.publish("s_a_r10", vec!["রহিম".into()]).unwrap();
        assert!(roster.rotate("s_a_r10", "কেউ নেই").is_err());
        assert!(roster.rotate("s_a_r10", "রহিম").is_ok());
    }

    #[test]
    fn a_token_from_another_room_names_nobody() {
        let mut roster = roster();
        let a = roster.publish("s_a_r6", vec!["রহিম".into()]).unwrap();
        roster.publish("s_a_r7", vec!["করিম".into()]).unwrap();
        let token = entry_token("s_a_r6", &a[0], &roster.secret);
        assert!(roster.name_for("s_a_r7", &token, "রহিম").is_err());
    }
}
