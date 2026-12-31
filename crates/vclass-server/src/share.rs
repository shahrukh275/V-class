//! Share sessions the launcher enforces.
//!
//! The teacher issues a link, the launcher keeps the session, and a student trades the link (and
//! password) for an HMAC ticket cookie. Revoking closes the viewers already watching. Per-process
//! tickets and password-attempt counters stay in memory; definitions persist beside the classroom.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::extract::{ConnectInfo, Path, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::Response;
use hmac::{Hmac, Mac};
use rand::RngCore;
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use scrypt::{scrypt, Params};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::{cookie_value, json_response, may_write, set_cookie, Ctx};

const MAX_BODY: usize = 8 * 1024;
const MAX_SHARES: usize = 4096;
const TICKET_TTL_MS: i64 = 12 * 60 * 60 * 1000;
const OPEN_WINDOW: Duration = Duration::from_secs(5 * 60);
const MAX_OPEN_ATTEMPTS: u32 = 8;
const SCRYPT_KEYLEN: usize = 32;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Share {
    pub id: String,
    pub room: String,
    pub mode: String,
    pub title: String,
    pub created_at: i64,
    pub expires_at: Option<i64>,
    pub revoked_at: Option<i64>,
    pub salt: Option<String>,
    pub password_hash: Option<String>,
}

pub struct ShareStore {
    pub shares: HashMap<String, Share>,
    attempts: HashMap<String, (u32, Instant)>,
    secret: [u8; 32],
    storage: PathBuf,
    pub now: fn() -> i64,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn random_bytes<const N: usize>() -> [u8; N] {
    let mut out = [0u8; N];
    rand::thread_rng().fill_bytes(&mut out);
    out
}

fn is_hex(value: &str, len: usize) -> bool {
    value.len() == len && value.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

/// A room is `s_<optional-shard-prefix>_<16 hex>`. The optional prefix is what lets the Go gateway
/// send a student to the Rust shard that owns the share without a global registry.
fn is_room(value: &str) -> bool {
    let Some(rest) = value.strip_prefix("s_") else {
        return false;
    };
    if is_hex(rest, 16) {
        return true;
    }
    let Some((prefix, tail)) = rest.rsplit_once('_') else {
        return false;
    };
    !prefix.is_empty()
        && prefix.len() <= 8
        && prefix
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        && is_hex(tail, 16)
}

fn room_prefix() -> String {
    let raw = std::env::var("VCLASS_ROOM_PREFIX").unwrap_or_default();
    let clean: String = raw
        .chars()
        .filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        .take(8)
        .collect();
    if clean.is_empty() {
        String::new()
    } else {
        format!("{clean}_")
    }
}

fn scrypt_hash(password: &str, salt_hex: &str) -> String {
    let salt = hex::decode(salt_hex).unwrap_or_default();
    let params = Params::new(14, 8, 1, SCRYPT_KEYLEN).expect("scrypt params");
    let mut out = [0u8; SCRYPT_KEYLEN];
    scrypt(password.as_bytes(), &salt, &params, &mut out).expect("scrypt");
    hex::encode(out)
}

fn hash_password(password: &str, salt_hex: &str) -> String {
    let salt = SaltString::encode_b64(&hex::decode(salt_hex).unwrap_or_default()).expect("salt");
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .expect("argon2id")
        .to_string()
}

fn verify_password(password: &str, salt_hex: &str, stored: &str) -> bool {
    if stored.starts_with("$argon2") {
        return PasswordHash::new(stored)
            .map(|parsed| {
                Argon2::default()
                    .verify_password(password.as_bytes(), &parsed)
                    .is_ok()
            })
            .unwrap_or(false);
    }
    same_hash(&scrypt_hash(password, salt_hex), stored)
}

fn same_hash(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.as_bytes().ct_eq(b.as_bytes()).into()
}

fn share_cookie(room: &str) -> String {
    format!("vclass_share_{room}")
}

impl ShareStore {
    pub fn load(storage: String) -> Result<Self, String> {
        let path = PathBuf::from(storage);
        let mut shares = HashMap::new();
        if path.exists() {
            let raw = std::fs::read_to_string(&path)
                .map_err(|e| format!("could not read saved share sessions: {e}"))?;
            let data: Value = serde_json::from_str(&raw)
                .map_err(|_| "saved share sessions are not valid JSON; no sessions were changed")?;
            if data.get("schema").and_then(|v| v.as_u64()) != Some(1) {
                return Err("saved share sessions have an unsupported format; no sessions were changed".into());
            }
            let list = data
                .get("shares")
                .and_then(|v| v.as_array())
                .ok_or("saved share sessions have an unsupported format; no sessions were changed")?;
            for value in list {
                let share: Share = serde_json::from_value(value.clone())
                    .map_err(|_| "saved share sessions contain an invalid entry; no sessions were changed")?;
                let valid = is_hex(&share.id, 16)
                    && is_room(&share.room)
                    && matches!(share.mode.as_str(), "public" | "password")
                    && share.title.len() <= 80
                    && share.salt.as_deref().map(|s| is_hex(s, 32)).unwrap_or(true)
                    && share
                        .password_hash
                        .as_deref()
                        .map(|s| is_hex(s, 64))
                        .unwrap_or(true)
                    && (share.mode != "password"
                        || (share.salt.is_some() && share.password_hash.is_some()));
                if !valid
                    || shares.contains_key(&share.id)
                    || shares.values().any(|item: &Share| item.room == share.room)
                {
                    return Err("saved share sessions contain an invalid or duplicate entry; no sessions were changed".into());
                }
                shares.insert(share.id.clone(), share);
            }
        }
        Ok(Self {
            shares,
            attempts: HashMap::new(),
            secret: random_bytes::<32>(),
            storage: path,
            now: now_ms,
        })
    }

    fn persist(&self) -> Result<(), String> {
        let snapshot = json!({"schema": 1, "shares": self.shares.values().collect::<Vec<_>>()});
        let temp = self.storage.with_extension(format!(
            "{}.tmp",
            hex::encode(random_bytes::<6>())
        ));
        if let Some(parent) = self.storage.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("could not save share sessions: {e}"))?;
        }
        std::fs::write(&temp, serde_json::to_string(&snapshot).unwrap_or_default())
            .map_err(|e| format!("could not save share sessions: {e}"))?;
        std::fs::rename(&temp, &self.storage)
            .map_err(|e| format!("could not save share sessions: {e}"))
    }

    fn mint(&self, share_id: &str, exp: i64) -> String {
        let mut mac = HmacSha256::new_from_slice(&self.secret).expect("hmac");
        mac.update(format!("{share_id}.{exp}").as_bytes());
        let signature = hex::encode(mac.finalize().into_bytes());
        format!("{share_id}.{exp}.{}", &signature[..32])
    }

    fn open_ticket(&self, raw: Option<String>) -> Option<String> {
        let raw = raw?;
        let mut parts = raw.split('.');
        let id = parts.next()?;
        let exp = parts.next()?;
        let sig = parts.next()?;
        if parts.next().is_some()
            || !is_hex(id, 16)
            || !(10..=16).contains(&exp.len())
            || !exp.chars().all(|c| c.is_ascii_digit())
            || !is_hex(sig, 32)
        {
            return None;
        }
        let mut mac = HmacSha256::new_from_slice(&self.secret).expect("hmac");
        mac.update(format!("{id}.{exp}").as_bytes());
        let expected = hex::encode(mac.finalize().into_bytes());
        if !same_hash(sig, &expected[..32]) {
            return None;
        }
        if exp.parse::<i64>().ok()? < (self.now)() {
            return None;
        }
        Some(id.to_string())
    }

    fn live(&self, share: &Share) -> &'static str {
        if share.revoked_at.is_some() {
            return "revoked";
        }
        if share.expires_at.map(|at| (self.now)() >= at).unwrap_or(false) {
            return "expired";
        }
        "live"
    }

    fn describe(&self, share: &Share, viewers: usize) -> Value {
        json!({
            "id": share.id,
            "room": share.room,
            "mode": share.mode,
            "title": share.title,
            "createdAt": share.created_at,
            "expiresAt": share.expires_at,
            "hasPassword": share.password_hash.is_some(),
            "revoked": share.revoked_at.is_some(),
            "state": self.live(share),
            "viewers": viewers,
        })
    }

    /// The relay asks this before it streams a board. Fails closed.
    pub fn authorize_viewer(
        &self,
        headers: &HeaderMap,
        room: &str,
    ) -> Result<String, (StatusCode, String)> {
        let ticket = self
            .open_ticket(cookie_value(headers, &share_cookie(room)))
            .ok_or((
                StatusCode::UNAUTHORIZED,
                "this classroom needs a share link from the teacher".to_string(),
            ))?;
        let share = self.shares.get(&ticket).ok_or((
            StatusCode::FORBIDDEN,
            "the teacher stopped sharing this class".to_string(),
        ))?;
        if share.room != room {
            return Err((
                StatusCode::FORBIDDEN,
                "this link is for a different classroom".to_string(),
            ));
        }
        match self.live(share) {
            "revoked" => Err((
                StatusCode::FORBIDDEN,
                "the teacher stopped sharing this class".to_string(),
            )),
            "expired" => Err((StatusCode::FORBIDDEN, "this share link has expired".to_string())),
            _ => Ok(share.id.clone()),
        }
    }

    fn too_many(&self, key: &str) -> bool {
        self.attempts
            .get(key)
            .map(|(count, at)| at.elapsed() <= OPEN_WINDOW && *count >= MAX_OPEN_ATTEMPTS)
            .unwrap_or(false)
    }

    fn note_attempt(&mut self, key: &str) {
        match self.attempts.get_mut(key) {
            Some(entry) if entry.1.elapsed() <= OPEN_WINDOW => entry.0 += 1,
            _ => {
                self.attempts.insert(key.to_string(), (1, Instant::now()));
            }
        }
    }
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({"error": message}), &[])
}

fn parse_json(body: &[u8]) -> Result<Value, Response> {
    if body.len() > MAX_BODY {
        return Err(error(StatusCode::PAYLOAD_TOO_LARGE, "that share request is too large"));
    }
    serde_json::from_slice(body).map_err(|_| error(StatusCode::BAD_REQUEST, "expected a JSON share request"))
}

fn viewer_count(ctx: &Ctx, room: &str) -> usize {
    ctx.0.relay.lock().unwrap().viewer_count(room)
}

pub async fn share_root(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    method: Method,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Response {
    if method == Method::OPTIONS {
        return StatusCode::NO_CONTENT.into_response();
    }
    if !may_write(&headers, addr, &ctx.0.token) {
        return error(StatusCode::FORBIDDEN, "only the teacher may see the share sessions");
    }
    if method == Method::GET {
        let list: Vec<Share> = ctx.0.shares.lock().unwrap().shares.values().cloned().collect();
        let descriptions: Vec<Value> = {
            let shares = ctx.0.shares.lock().unwrap();
            list.iter()
                .map(|share| shares.describe(share, viewer_count(&ctx, &share.room)))
                .collect()
        };
        return json_response(StatusCode::OK, &json!({"shares": descriptions}), &[]);
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "share sessions are read with GET and created with POST");
    }
    let parsed = match parse_json(&body) {
        Ok(value) => value,
        Err(response) => return response,
    };
    let mode = parsed.get("mode").and_then(|v| v.as_str()).unwrap_or("public");
    if mode != "public" && mode != "password" {
        return error(StatusCode::BAD_REQUEST, "mode must be \"public\" or \"password\"");
    }
    let password = parsed.get("password").and_then(|v| v.as_str()).unwrap_or("");
    if mode == "password" && password.chars().count() < 4 {
        return error(StatusCode::BAD_REQUEST, "a password share needs at least 4 characters");
    }
    let mut shares = ctx.0.shares.lock().unwrap();
    let live = shares
        .shares
        .values()
        .filter(|share| shares.live(share) == "live")
        .count();
    if live >= MAX_SHARES {
        return error(StatusCode::TOO_MANY_REQUESTS, "too many live share links; stop one first");
    }
    let now = (shares.now)();
    let id = hex::encode(random_bytes::<8>());
    let room = format!("s_{}{}", room_prefix(), hex::encode(random_bytes::<8>()));
    let minutes = parsed.get("expiresInMinutes").and_then(|v| v.as_f64());
    let salt = if mode == "password" {
        Some(hex::encode(random_bytes::<16>()))
    } else {
        None
    };
    let share = Share {
        id: id.clone(),
        room: room.clone(),
        mode: mode.to_string(),
        title: parsed
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("V-Class lesson")
            .chars()
            .take(80)
            .collect(),
        created_at: now,
        expires_at: minutes
            .filter(|m| *m > 0.0)
            .map(|m| now + (m.min(24.0 * 60.0) * 60_000.0) as i64),
        revoked_at: None,
        salt: salt.clone(),
        password_hash: salt.as_ref().map(|salt| hash_password(password, salt)),
    };
    shares.shares.insert(id.clone(), share.clone());
    if let Err(message) = shares.persist() {
        shares.shares.remove(&id);
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    let description = shares.describe(&share, viewer_count(&ctx, &room));
    json_response(StatusCode::CREATED, &json!({"share": description}), &[])
}

pub async fn share_item(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Path(id): Path<String>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    if !is_hex(&id, 16) {
        return error(StatusCode::NOT_FOUND, "unknown share link");
    }
    if method != Method::DELETE {
        return error(StatusCode::METHOD_NOT_ALLOWED, "revoking a share link needs DELETE");
    }
    if !may_write(&headers, addr, &ctx.0.token) {
        return error(StatusCode::FORBIDDEN, "only the teacher may stop sharing");
    }
    let mut shares = ctx.0.shares.lock().unwrap();
    let now = (shares.now)();
    let Some(share) = shares.shares.get_mut(&id) else {
        return error(StatusCode::NOT_FOUND, "unknown share link");
    };
    let previous = share.revoked_at;
    share.revoked_at = Some(share.revoked_at.unwrap_or(now));
    let room = share.room.clone();
    if let Err(message) = shares.persist() {
        if let Some(share) = shares.shares.get_mut(&id) {
            share.revoked_at = previous;
        }
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    drop(shares);
    let closed = ctx.0.relay.lock().unwrap().close_room(&room);
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "revoked": true, "closed": closed}),
        &[],
    )
}

pub async fn share_verb(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Path((id, verb)): Path<(String, String)>,
    method: Method,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Response {
    if !is_hex(&id, 16) {
        return error(StatusCode::NOT_FOUND, "unknown share link");
    }
    if verb == "close" {
        if method != Method::POST {
            return error(StatusCode::METHOD_NOT_ALLOWED, "leaving a class needs POST");
        }
        let room = ctx
            .0
            .shares
            .lock()
            .unwrap()
            .shares
            .get(&id)
            .map(|share| share.room.clone())
            .unwrap_or_else(|| format!("s_{id}"));
        return json_response(
            StatusCode::OK,
            &json!({"ok": true}),
            &[("Set-Cookie", set_cookie(&share_cookie(&room), "", 0))],
        );
    }
    if verb == "info" {
        let (description, authorized) = {
            let shares = ctx.0.shares.lock().unwrap();
            let Some(share) = shares.shares.get(&id) else {
                return error(StatusCode::NOT_FOUND, "unknown share link — ask the teacher for a new one");
            };
            let description = shares.describe(share, viewer_count(&ctx, &share.room));
            let authorized = shares.authorize_viewer(&headers, &share.room).is_ok();
            (description, authorized)
        };
        let mut body = description;
        if let Some(object) = body.as_object_mut() {
            object.insert("authorized".into(), Value::Bool(authorized));
        }
        return json_response(StatusCode::OK, &body, &[]);
    }
    if verb != "open" {
        return error(StatusCode::NOT_FOUND, "unknown share action");
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "joining a class needs POST");
    }
    let parsed = match parse_json(&body) {
        Ok(value) => value,
        Err(response) => return response,
    };
    let mut shares = ctx.0.shares.lock().unwrap();
    let Some(share) = shares.shares.get(&id).cloned() else {
        return error(StatusCode::NOT_FOUND, "unknown share link — ask the teacher for a new one");
    };
    match shares.live(&share) {
        "revoked" => return error(StatusCode::FORBIDDEN, "the teacher stopped sharing this class"),
        "expired" => return error(StatusCode::GONE, "this share link has expired"),
        _ => {}
    }
    let key = format!("{id}|{}", addr.ip());
    if shares.too_many(&key) {
        return error(StatusCode::TOO_MANY_REQUESTS, "too many attempts — ask the teacher for a new link");
    }
    if share.mode == "password" {
        let offered = parsed.get("password").and_then(|v| v.as_str()).unwrap_or("");
        let valid = share
            .salt
            .as_ref()
            .map(|salt| {
                share
                    .password_hash
                    .as_ref()
                    .map(|hash| verify_password(offered, salt, hash))
                    .unwrap_or(false)
            })
            .unwrap_or(false);
        if !valid {
            shares.note_attempt(&key);
            return error(StatusCode::UNAUTHORIZED, "wrong classroom password");
        }
    }
    shares.attempts.remove(&key);
    let exp = (shares.now)()
        .saturating_add(TICKET_TTL_MS)
        .min(share.expires_at.unwrap_or(i64::MAX));
    let ticket = shares.mint(&share.id, exp);
    let room = share.room.clone();
    let max_age = exp - (shares.now)();
    let mode = share.mode.clone();
    drop(shares);
    json_response(
        StatusCode::OK,
        &json!({
            "ok": true,
            "room": room,
            "expiresAt": if exp == i64::MAX { Value::Null } else { json!(exp) },
            "mode": mode,
        }),
        &[("Set-Cookie", set_cookie(&share_cookie(&room), &ticket, max_age))],
    )
}

use axum::response::IntoResponse;

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store(name: &str) -> ShareStore {
        let path = format!("/tmp/vclass-share-test-{name}-{}.json", std::process::id());
        let _ = std::fs::remove_file(&path);
        ShareStore::load(path).expect("store")
    }

    #[test]
    fn a_ticket_is_room_scoped_and_expires() {
        let mut store = temp_store("ticket");
        let share = Share {
            id: "0123456789abcdef".into(),
            room: "s_0123456789abcdef".into(),
            mode: "public".into(),
            title: "Lesson".into(),
            created_at: now_ms(),
            expires_at: None,
            revoked_at: None,
            salt: None,
            password_hash: None,
        };
        store.shares.insert(share.id.clone(), share.clone());
        let ticket = store.mint(&share.id, now_ms() + 60_000);
        let mut headers = HeaderMap::new();
        headers.insert(
            "cookie",
            format!("{}={ticket}", share_cookie(&share.room)).parse().unwrap(),
        );
        assert_eq!(store.authorize_viewer(&headers, &share.room).unwrap(), share.id);
        assert!(store.authorize_viewer(&headers, "s_ffffffffffffffff").is_err());
        let expired = store.mint(&share.id, now_ms() - 1);
        headers.insert(
            "cookie",
            format!("{}={expired}", share_cookie(&share.room)).parse().unwrap(),
        );
        assert!(store.authorize_viewer(&headers, &share.room).is_err());
    }

    #[test]
    fn a_shard_prefix_is_optional_but_well_formed() {
        assert!(is_room("s_0123456789abcdef"));
        assert!(is_room("s_a_0123456789abcdef"));
        assert!(is_room("s_teacher1_0123456789abcdef"));
        assert!(!is_room("s_a_0123"));
        assert!(!is_room("s_A_0123456789abcdef"));
        assert!(!is_room("s_a_b_0123456789abcdef"));
        assert!(!is_room("s__0123456789abcdef"));
        assert!(!is_room("x_0123456789abcdef"));
    }

    #[test]
    fn a_password_share_checks_the_password_with_argon2id() {
        let salt = hex::encode(random_bytes::<16>());
        let hash = hash_password("1234", &salt);
        assert!(hash.starts_with("$argon2id$"));
        assert!(verify_password("1234", &salt, &hash));
        assert!(!verify_password("wrong", &salt, &hash));
    }

    #[test]
    fn old_scrypt_hashes_still_verify() {
        let salt = hex::encode(random_bytes::<16>());
        let legacy = scrypt_hash("1234", &salt);
        assert_eq!(legacy.len(), 64);
        assert!(verify_password("1234", &salt, &legacy));
        assert!(!verify_password("wrong", &salt, &legacy));
    }

    #[test]
    fn persisted_shares_keep_the_node_camel_case_shape() {
        let mut store = temp_store("persist");
        let share = Share {
            id: "fedcba9876543210".into(),
            room: "s_fedcba9876543210".into(),
            mode: "public".into(),
            title: "Saved".into(),
            created_at: 1,
            expires_at: None,
            revoked_at: None,
            salt: None,
            password_hash: None,
        };
        store.shares.insert(share.id.clone(), share.clone());
        store.persist().unwrap();
        let raw = std::fs::read_to_string(&store.storage).unwrap();
        assert!(raw.contains("\"createdAt\""));
        assert!(raw.contains("\"expiresAt\""));
        let reloaded = ShareStore::load(store.storage.to_string_lossy().into()).unwrap();
        assert!(reloaded.shares.contains_key("fedcba9876543210"));
        let _ = std::fs::remove_file(&store.storage);
    }
}
