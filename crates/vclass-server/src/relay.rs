//! Board/audio/WebRTC relay over Server-Sent Events.
//!
//! One publisher (the teacher token) and many viewers (a share ticket per room). The relay never
//! interprets a board; it fans out the newest snapshot, PCM frames and signalling messages.

use std::collections::{HashMap, VecDeque};
use std::convert::Infallible;
use std::net::SocketAddr;
use std::time::{Duration, Instant};

use axum::extract::{ConnectInfo, Path, Query, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::Response;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::mpsc;
use tokio_stream::wrappers::UnboundedReceiverStream;

use crate::{audio_codec, json_response, Ctx};

const PUBLISHER_TTL: Duration = Duration::from_secs(10);
const MAX_BODY: usize = 2_000_000;
const MAX_AUDIO_FRAME: usize = 24_000;
const MAX_AUDIO_PER_SECOND: u32 = 40;
const MAX_RTC_BODY: usize = 64_000;
const MAX_RTC_PER_SECOND: u32 = 40;
const MAX_RTC_MESSAGES: usize = 200;
const MAX_HANDS: usize = 100;
const MAX_HAND_NAME: usize = 64;
const DEFAULT_MAX_ROOMS: usize = 4096;
const DEFAULT_MAX_VIEWERS: usize = 1000;

type ViewerSender = mpsc::UnboundedSender<Result<Event, Infallible>>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AudioCodec {
    Pcm,
    Adpcm,
}

pub struct Viewer {
    tx: ViewerSender,
    audio: AudioCodec,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RtcMessage {
    pub seq: u64,
    pub from: String,
    pub peer: String,
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sdp: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub candidate: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub control: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RaisedHand {
    pub name: String,
    pub at: u64,
}

#[derive(Default)]
pub struct Room {
    pub seq: u64,
    pub state: Option<Value>,
    pub updated: Option<Instant>,
    pub viewers: Vec<Viewer>,
    pub publishers: HashMap<String, Instant>,
    /// Last accepted snapshot revision per writing window, with the time it was seen. A late POST
    /// from an older snapshot must not overwrite a newer one, even when two requests race on the
    /// network. The key is `x-vclass-writer`, not the publisher: the gateway gives every teacher
    /// token one publisher id, but each browser window still numbers its own snapshots.
    revisions: HashMap<String, (u64, Instant)>,
    pub audio_seq: u64,
    audio_since: Option<Instant>,
    audio_count: u32,
    pub rtc_seq: u64,
    pub rtc: VecDeque<RtcMessage>,
    rtc_since: Option<Instant>,
    rtc_count: u32,
    pub hands: Vec<RaisedHand>,
}

pub struct Relay {
    pub rooms: HashMap<String, Room>,
    pub max_rooms: usize,
    pub max_viewers: usize,
}

impl Default for Relay {
    fn default() -> Self {
        Self {
            rooms: HashMap::new(),
            max_rooms: env_limit("VCLASS_MAX_ROOMS", DEFAULT_MAX_ROOMS),
            max_viewers: env_limit("VCLASS_MAX_VIEWERS", DEFAULT_MAX_VIEWERS),
        }
    }
}

fn env_limit(key: &str, fallback: usize) -> usize {
    std::env::var(key)
        .ok()
        .and_then(|value| value.parse::<usize>().ok())
        .filter(|value| *value > 0)
        .unwrap_or(fallback)
}

fn cors() -> Vec<(&'static str, String)> {
    vec![
        ("Access-Control-Allow-Origin", "*".into()),
        (
            "Access-Control-Allow-Methods",
            "GET, POST, DELETE, OPTIONS".into(),
        ),
        (
            "Access-Control-Allow-Headers",
            "content-type, x-vclass-token, x-vclass-publisher, x-vclass-revision, x-vclass-writer"
                .into(),
        ),
        ("Access-Control-Max-Age", "600".into()),
    ]
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({ "error": message }), &cors())
}

impl Relay {
    fn room(&mut self, id: &str) -> &mut Room {
        if !self.rooms.contains_key(id) && self.rooms.len() >= self.max_rooms {
            if let Some(oldest) = self
                .rooms
                .iter()
                .min_by_key(|(_, room)| room.updated)
                .map(|(id, _)| id.clone())
            {
                self.rooms.remove(&oldest);
            }
        }
        self.rooms.entry(id.to_string()).or_default()
    }

    fn broadcast(room: &mut Room, event: Event) {
        room.viewers
            .retain(|viewer| viewer.tx.send(Ok(event.clone())).is_ok());
    }

    fn broadcast_audio(room: &mut Room, pcm: Event, adpcm: Option<Event>) {
        room.viewers.retain(|viewer| {
            let event = match (viewer.audio, &adpcm) {
                (AudioCodec::Adpcm, Some(event)) => event.clone(),
                _ => pcm.clone(),
            };
            viewer.tx.send(Ok(event)).is_ok()
        });
    }

    pub fn close_room(&mut self, id: &str) -> usize {
        let Some(room) = self.rooms.get_mut(id) else {
            return 0;
        };
        let closed = room.viewers.len();
        let frame = Event::default()
            .event("closed")
            .data(json!({"error": "the teacher stopped sharing this class"}).to_string());
        for viewer in room.viewers.drain(..) {
            let _ = viewer.tx.send(Ok(frame.clone()));
        }
        room.rtc.clear();
        closed
    }

    pub fn viewer_count(&self, id: &str) -> usize {
        self.rooms.get(id).map(|room| room.viewers.len()).unwrap_or(0)
    }
}

#[derive(Deserialize)]
struct AudioBody {
    frame: Option<String>,
}

#[derive(Deserialize)]
struct RtcBody {
    peer: Option<String>,
    kind: Option<String>,
    sdp: Option<Value>,
    candidate: Option<Value>,
    control: Option<Value>,
}

pub async fn relay_handler(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Path((room_id, action)): Path<(String, String)>,
    Query(query): Query<HashMap<String, String>>,
    method: Method,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Response {
    if !room_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        || room_id.len() > 64
    {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    match action.as_str() {
        "state" => state_post(&ctx, &room_id, &method, &headers, &body),
        "meta" => {
            let relay = ctx.0.relay.lock().unwrap();
            let entry = relay.rooms.get(&room_id);
            json_response(
                StatusCode::OK,
                &json!({
                    "seq": entry.map(|r| r.seq).unwrap_or(0),
                    "viewers": entry.map(|r| r.viewers.len()).unwrap_or(0),
                    "updatedAt": entry.and_then(|r| r.updated).map(|t| t.elapsed().as_millis() as u64),
                }),
                &cors(),
            )
        }
        "audio" => audio_post(&ctx, &room_id, &method, &headers, &body),
        "rtc" => rtc(&ctx, &room_id, &method, &headers, &body, &query),
        "hand" => hand(&ctx, &room_id, &method, &headers, &body, &query),
        "stream" => stream(&ctx, &room_id, addr, &headers, &query),
        _ => error(StatusCode::NOT_FOUND, "unknown relay endpoint"),
    }
}

fn state_post(
    ctx: &Ctx,
    room_id: &str,
    method: &Method,
    headers: &HeaderMap,
    body: &[u8],
) -> Response {
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "publishing a classroom state needs POST");
    }
    if !crate::token_matches(headers, &ctx.0.token) {
        return error(StatusCode::UNAUTHORIZED, "the teacher token is wrong or missing");
    }
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "classroom state is too large");
    }
    let body: Value = match serde_json::from_slice(body) {
        Ok(value @ Value::Object(_)) => value,
        Ok(_) => return error(StatusCode::BAD_REQUEST, "the classroom state must be an object"),
        Err(_) => return error(StatusCode::BAD_REQUEST, "the classroom state is not valid JSON"),
    };
    let snapshot = snapshot_from_body(&body);
    let publisher = headers
        .get("x-vclass-publisher")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .chars()
        .take(64)
        .collect::<String>();
    let revision = headers
        .get("x-vclass-revision")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.trim().parse::<u64>().ok());
    let writer = headers
        .get("x-vclass-writer")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.trim().chars().take(64).collect::<String>())
        .filter(|v| !v.is_empty());
    let mut relay = ctx.0.relay.lock().unwrap();
    let room = relay.room(room_id);
    let now = Instant::now();
    room.publishers
        .retain(|_, at| now.duration_since(*at) <= PUBLISHER_TTL);
    if let Some(next) = revision {
        let key = writer.as_deref().unwrap_or(if publisher.is_empty() { "-" } else { &publisher });
        if !accept_revision(&mut room.revisions, key, next, now) {
            return json_response(
                StatusCode::CONFLICT,
                &json!({
                    "error": "stale snapshot",
                    "revision": room.revisions.get(key).map(|(value, _)| *value).unwrap_or(0),
                }),
                &cors(),
            );
        }
    }
    if !publisher.is_empty() {
        if let Some((rival, _)) = room
            .publishers
            .iter()
            .find(|(who, _)| who.as_str() != publisher)
        {
            return json_response(
                StatusCode::CONFLICT,
                &json!({
                    "error": "another teacher window is publishing to this classroom",
                    "holder": rival,
                }),
                &cors(),
            );
        }
        room.publishers.insert(publisher, now);
    }
    room.seq += 1;
    room.state = Some(snapshot.clone());
    room.updated = Some(now);
    let event = Event::default()
        .event("state")
        .data(json!({"seq": room.seq, "state": snapshot}).to_string());
    Relay::broadcast(room, event);
    let seq = room.seq;
    let viewers = room.viewers.len();
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "seq": seq, "viewers": viewers}),
        &cors(),
    )
}

/// The rate the teacher's frame was recorded at. Absent means the relay's own 16 kHz; anything the C++ kernel cannot
/// reach by integer decimation is refused rather than played at the wrong speed.
fn requested_audio_rate(headers: &HeaderMap) -> Option<u32> {
    let value = headers
        .get("x-vclass-rate")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())?;
    let rate = value.parse::<u32>().ok()?;
    if rate == audio_codec::RELAY_RATE
        || audio_codec::decimation_factor(rate).is_some()
        || audio_codec::fractional_rate(rate)
    {
        Some(rate)
    } else {
        None
    }
}

fn audio_post(
    ctx: &Ctx,
    room_id: &str,
    method: &Method,
    headers: &HeaderMap,
    body: &[u8],
) -> Response {
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "sending classroom audio needs POST");
    }
    if !crate::token_matches(headers, &ctx.0.token) {
        return error(StatusCode::UNAUTHORIZED, "the teacher token is wrong or missing");
    }
    let parsed: AudioBody = match serde_json::from_slice(body) {
        Ok(parsed) => parsed,
        Err(_) => return error(StatusCode::BAD_REQUEST, "the audio frame is not valid JSON"),
    };
    let frame = parsed.frame.unwrap_or_default();
    if frame.len() > MAX_AUDIO_FRAME {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "audio frame is too large");
    }
    if frame.is_empty()
        || !frame
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '/' || c == '=')
    {
        return error(StatusCode::BAD_REQUEST, "the audio frame must be base64 PCM");
    }
    let bytes = match base64::engine::general_purpose::STANDARD.decode(frame.as_bytes()) {
        Ok(bytes) => bytes,
        Err(_) => return error(StatusCode::BAD_REQUEST, "the audio frame must be base64 PCM"),
    };
    if bytes.is_empty() || bytes.len() % 2 != 0 {
        return error(StatusCode::BAD_REQUEST, "the audio frame must be whole PCM16 samples");
    }
    let pcm: Vec<i16> = bytes
        .chunks_exact(2)
        .map(|pair| i16::from_le_bytes([pair[0], pair[1]]))
        .collect();
    // A browser records at 44.1 or 48 kHz. It may send that rate and let the C++ kernel convert, which keeps the
    // JavaScript sample loop off the teacher's device; a rate the kernel cannot reach is refused rather than aliased.
    let input_rate = match requested_audio_rate(headers) {
        Some(rate) => rate,
        None => {
            return error(
                StatusCode::BAD_REQUEST,
                "the audio rate must be 16000, 44100 or an integer multiple of 16000 (32000, 48000, 64000)",
            )
        }
    };
    let pcm = if input_rate == audio_codec::RELAY_RATE {
        pcm
    } else {
        match audio_codec::resample_to_relay_rate(&pcm, input_rate) {
            Some(converted) if !converted.is_empty() => converted,
            _ => return error(StatusCode::BAD_REQUEST, "the audio frame is too short for its rate"),
        }
    };
    let mut relay = ctx.0.relay.lock().unwrap();
    let room = relay.room(room_id);
    let now = Instant::now();
    if room
        .audio_since
        .map(|at| now.duration_since(at) >= Duration::from_secs(1))
        .unwrap_or(true)
    {
        room.audio_since = Some(now);
        room.audio_count = 0;
    }
    room.audio_count += 1;
    if room.audio_count > MAX_AUDIO_PER_SECOND {
        return error(StatusCode::TOO_MANY_REQUESTS, "too many audio frames; slow down");
    }
    // One C++ scan gives every student the mouth level; the client no longer re-scans decoded
    // samples, including for ADPCM frames. It is also part of the teacher's send acknowledgement.
    let level = audio_codec::rms(&pcm);
    // Only pay the C++ encode when at least one student asked for the compact frame. Old clients
    // (no `?codec=adpcm`) keep receiving the original PCM event.
    let wants_adpcm = room.viewers.iter().any(|viewer| viewer.audio == AudioCodec::Adpcm);
    let adpcm = if wants_adpcm {
        audio_codec::encode(&pcm).map(|encoded| {
            Event::default()
                .event("audio")
                .data(
                    json!({
                        "seq": room.audio_seq + 1,
                        "codec": "adpcm",
                        "level": level,
                        "frame": base64::engine::general_purpose::STANDARD.encode(encoded),
                    })
                    .to_string(),
                )
        })
    } else {
        None
    };
    room.audio_seq += 1;
    let seq = room.audio_seq;
    let pcm_event = Event::default().event("audio").data(
        json!({"seq": seq, "codec": "pcm", "level": level, "frame": frame}).to_string(),
    );
    Relay::broadcast_audio(room, pcm_event, adpcm);
    let viewers = room.viewers.len();
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "seq": seq, "viewers": viewers, "level": level}),
        &cors(),
    )
}

fn rtc(
    ctx: &Ctx,
    room_id: &str,
    method: &Method,
    headers: &HeaderMap,
    body: &[u8],
    query: &HashMap<String, String>,
) -> Response {
    if method == Method::GET {
        if !crate::token_matches(headers, &ctx.0.token) {
            return error(StatusCode::UNAUTHORIZED, "the teacher token is wrong or missing");
        }
        let since: u64 = query
            .get("since")
            .and_then(|value| value.parse().ok())
            .unwrap_or(0);
        let relay = ctx.0.relay.lock().unwrap();
        let entry = relay.rooms.get(room_id);
        let messages: Vec<&RtcMessage> = entry
            .map(|room| {
                room.rtc
                    .iter()
                    .filter(|m| m.from == "viewer" && m.seq > since)
                    .collect()
            })
            .unwrap_or_default();
        return json_response(
            StatusCode::OK,
            &json!({
                "seq": entry.map(|room| room.rtc_seq).unwrap_or(0),
                "messages": messages,
            }),
            &cors(),
        );
    }
    if method != Method::POST {
        return error(StatusCode::METHOD_NOT_ALLOWED, "rtc signalling needs GET or POST");
    }
    let presented = headers.contains_key("x-vclass-token");
    if presented && !crate::token_matches(headers, &ctx.0.token) {
        return error(StatusCode::UNAUTHORIZED, "the teacher token is wrong");
    }
    let teacher = crate::token_matches(headers, &ctx.0.token);
    if !teacher {
        let verdict = ctx
            .0
            .shares
            .lock()
            .unwrap()
            .authorize_viewer(headers, room_id);
        if let Err((status, message)) = verdict {
            return error(status, &message);
        }
    }
    if body.len() > MAX_RTC_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "rtc message is too large");
    }
    let parsed: RtcBody = match serde_json::from_slice(body) {
        Ok(parsed) => parsed,
        Err(_) => return error(StatusCode::BAD_REQUEST, "the rtc message is not valid JSON"),
    };
    let peer = parsed.peer.unwrap_or_default();
    let kind = parsed.kind.unwrap_or_default();
    if peer.is_empty()
        || peer.len() > 64
        || !peer
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return error(StatusCode::BAD_REQUEST, "the rtc message needs a peer id and an allowed kind");
    }
    if !rtc_allowed(teacher, &kind) {
        return error(StatusCode::BAD_REQUEST, "the rtc message needs a peer id and an allowed kind");
    }
    let mut relay = ctx.0.relay.lock().unwrap();
    let room = relay.room(room_id);
    let now = Instant::now();
    if room
        .rtc_since
        .map(|at| now.duration_since(at) >= Duration::from_secs(1))
        .unwrap_or(true)
    {
        room.rtc_since = Some(now);
        room.rtc_count = 0;
    }
    room.rtc_count += 1;
    if room.rtc_count > MAX_RTC_PER_SECOND {
        return error(StatusCode::TOO_MANY_REQUESTS, "too much rtc signalling; slow down");
    }
    let mut message = RtcMessage {
        seq: room.rtc_seq + 1,
        from: if teacher { "teacher" } else { "viewer" }.into(),
        peer,
        kind: kind.clone(),
        sdp: None,
        candidate: None,
        control: None,
    };
    if kind == "offer" || kind == "answer" {
        let valid = parsed.sdp.as_ref().and_then(|sdp| {
            let ty = sdp.get("type")?.as_str()?;
            let text = sdp.get("sdp")?.as_str()?;
            if text.len() > 32_000 {
                return None;
            }
            Some(json!({"type": ty, "sdp": text}))
        });
        let Some(sdp) = valid else {
            return error(StatusCode::BAD_REQUEST, "the rtc description is not valid");
        };
        message.sdp = Some(sdp);
    }
    if kind == "ice" {
        let valid = parsed.candidate.as_ref().and_then(|candidate| {
            let text = candidate.get("candidate")?.as_str()?;
            if text.len() > 2_000 {
                return None;
            }
            Some(json!({
                "candidate": text,
                "sdpMid": candidate.get("sdpMid").cloned().unwrap_or(Value::Null),
                "sdpMLineIndex": candidate.get("sdpMLineIndex").cloned().unwrap_or(Value::Null),
            }))
        });
        let Some(candidate) = valid else {
            return error(StatusCode::BAD_REQUEST, "the rtc candidate is not valid");
        };
        message.candidate = Some(candidate);
    }
    if kind == "control" {
        let valid = parsed.control.as_ref().and_then(|control| {
            let audio = control.get("audio").and_then(Value::as_bool);
            let video = control.get("video").and_then(Value::as_bool);
            if audio.is_none() && video.is_none() {
                return None;
            }
            Some(json!({
                "audio": audio,
                "video": video,
            }))
        });
        let Some(control) = valid else {
            return error(StatusCode::BAD_REQUEST, "the rtc control is not valid");
        };
        message.control = Some(control);
    }
    room.rtc_seq += 1;
    room.rtc.push_back(message.clone());
    while room.rtc.len() > MAX_RTC_MESSAGES {
        room.rtc.pop_front();
    }
    let seq = message.seq;
    if teacher {
        let event = Event::default()
            .event("rtc")
            .data(serde_json::to_string(&message).unwrap_or_else(|_| "{}".into()));
        Relay::broadcast(room, event);
    }
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "seq": seq}),
        &cors(),
    )
}

#[derive(Deserialize)]
struct HandBody {
    name: Option<String>,
}

/// Trim and collapse whitespace so "  Rima   Akter " is one stable name; 64 characters at most.
fn hand_name(raw: &str) -> Option<String> {
    let name = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() || name.chars().count() > MAX_HAND_NAME {
        return None;
    }
    Some(name)
}

fn can_add_hand(hands: &[RaisedHand], name: &str) -> bool {
    hands.iter().any(|hand| hand.name == name) || hands.len() < MAX_HANDS
}

fn now_millis() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// The LAN raise-hand list. A student may write with the room's share ticket; only the teacher
/// token may read, lower one hand or clear the room. This is a classroom cue, not an identity.
fn hand(
    ctx: &Ctx,
    room_id: &str,
    method: &Method,
    headers: &HeaderMap,
    body: &[u8],
    query: &HashMap<String, String>,
) -> Response {
    let teacher = crate::token_matches(headers, &ctx.0.token);
    if !teacher {
        let verdict = ctx
            .0
            .shares
            .lock()
            .unwrap()
            .authorize_viewer(headers, room_id);
        if let Err((status, message)) = verdict {
            return error(status, &message);
        }
    }

    if *method == Method::POST {
        if body.len() > 2_000 {
            return error(StatusCode::PAYLOAD_TOO_LARGE, "hand request is too large");
        }
        let parsed: HandBody = match serde_json::from_slice(body) {
            Ok(parsed) => parsed,
            Err(_) => return error(StatusCode::BAD_REQUEST, "a raise-hand request needs {name}"),
        };
        let Some(name) = parsed.name.as_deref().and_then(hand_name) else {
            return error(
                StatusCode::BAD_REQUEST,
                "a student name is required (64 characters at most)",
            );
        };
        let mut relay = ctx.0.relay.lock().unwrap();
        let room = relay.room(room_id);
        if !can_add_hand(&room.hands, &name) {
            return error(
                StatusCode::TOO_MANY_REQUESTS,
                "too many raised hands in this classroom",
            );
        }
        let at = now_millis();
        if let Some(hand) = room.hands.iter_mut().find(|hand| hand.name == name) {
            hand.at = at;
        } else {
            room.hands.push(RaisedHand { name, at });
        }
        let count = room.hands.len();
        return json_response(
            StatusCode::OK,
            &json!({"ok": true, "count": count}),
            &cors(),
        );
    }

    if !teacher {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    let mut relay = ctx.0.relay.lock().unwrap();
    let room = relay.room(room_id);
    if *method == Method::DELETE {
        let raw = query.get("name").map(String::as_str).unwrap_or("");
        if raw.trim().is_empty() {
            room.hands.clear();
        } else {
            let Some(name) = hand_name(raw) else {
                return error(StatusCode::BAD_REQUEST, "invalid student name");
            };
            let before = room.hands.len();
            room.hands.retain(|hand| hand.name != name);
            if room.hands.len() == before {
                return error(StatusCode::NOT_FOUND, "that hand is not raised");
            }
        }
    } else if *method != Method::GET {
        return error(StatusCode::METHOD_NOT_ALLOWED, "raise-hand needs GET, POST or DELETE");
    }
    let mut hands = room.hands.clone();
    hands.sort_by(|a, b| a.at.cmp(&b.at).then_with(|| a.name.cmp(&b.name)));
    json_response(
        StatusCode::OK,
        &json!({"ok": true, "hands": hands, "count": hands.len()}),
        &cors(),
    )
}

fn stream(
    ctx: &Ctx,
    room_id: &str,
    addr: SocketAddr,
    headers: &HeaderMap,
    query: &HashMap<String, String>,
) -> Response {
    let verdict = ctx
        .0
        .shares
        .lock()
        .unwrap()
        .authorize_viewer(headers, room_id);
    if let Err((status, message)) = verdict {
        return error(status, &message);
    }
    let audio = match query.get("codec").map(String::as_str) {
        Some("adpcm") => AudioCodec::Adpcm,
        _ => AudioCodec::Pcm,
    };
    let (tx, rx) = mpsc::unbounded_channel();
    let mut relay = ctx.0.relay.lock().unwrap();
    let max_viewers = relay.max_viewers;
    let room = relay.room(room_id);
    if room.viewers.len() >= max_viewers {
        return error(StatusCode::TOO_MANY_REQUESTS, "this classroom has reached its viewer limit");
    }
    if let Some(state) = &room.state {
        let _ = tx.send(Ok(Event::default()
            .event("state")
            .data(json!({"seq": room.seq, "state": state}).to_string())));
    }
    room.viewers.push(Viewer { tx: tx.clone(), audio });
    drop(relay);

    // a revoked or expired ticket must end an open stream, not just the next request
    let shares = ctx.0.shares.clone();
    let headers = headers.clone();
    let room_id = room_id.to_string();
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(20)).await;
            if shares
                .lock()
                .unwrap()
                .authorize_viewer(&headers, &room_id)
                .is_err()
            {
                let _ = tx.send(Ok(Event::default()
                    .event("closed")
                    .data(json!({"error": "access ended"}).to_string())));
                break;
            }
        }
    });

    let sse = Sse::new(UnboundedReceiverStream::new(rx)).keep_alive(KeepAlive::default());
    let mut response = sse.into_response();
    for (name, value) in cors() {
        if let (Ok(name), Ok(value)) = (
            name.parse::<axum::http::HeaderName>(),
            value.parse::<axum::http::HeaderValue>(),
        ) {
            response.headers_mut().insert(name, value);
        }
    }
    let _ = addr;
    response
}

use axum::response::IntoResponse;

/// Publishers post the snapshot itself; tests and older clients may wrap it in `{state}`.
/// Accepts a revision only when it is newer than the last one from the same publisher. An absent
/// revision (an older client) is accepted for compatibility and does not move the high-water mark.
fn accept_revision(
    revisions: &mut HashMap<String, (u64, Instant)>,
    writer: &str,
    next: u64,
    now: Instant,
) -> bool {
    if next == 0 {
        return false;
    }
    revisions.retain(|_, (_, seen)| now.duration_since(*seen) <= PUBLISHER_TTL);
    match revisions.get(writer) {
        Some((last, _)) if next <= *last => false,
        _ => {
            revisions.insert(writer.to_string(), (next, now));
            true
        }
    }
}

fn snapshot_from_body(body: &Value) -> Value {
    body.get("state").cloned().unwrap_or_else(|| body.clone())
}

/// Which rtc messages each side may post. A student may offer, trickle and leave — never control:
/// only the teacher can mute a student's microphone, and nobody can mute the teacher from a student
/// window. This is the whole rule, in one place, so a new kind has to be added here deliberately.
fn rtc_allowed(teacher: bool, kind: &str) -> bool {
    let allowed: &[&str] = if teacher {
        &["answer", "ice", "bye", "control"]
    } else {
        &["offer", "ice", "bye"]
    };
    allowed.contains(&kind)
}

#[cfg(test)]
mod tests {
    use super::{
        accept_revision, can_add_hand, hand_name, requested_audio_rate, rtc_allowed,
        snapshot_from_body, RaisedHand, MAX_HANDS,
    };
    use axum::http::HeaderMap;
    use serde_json::json;
    use std::collections::HashMap;

    #[test]
    fn an_audio_rate_is_taken_only_when_the_kernel_can_reach_it() {
        let mut headers = HeaderMap::new();
        // no header is the relay's own rate, not an error
        assert_eq!(requested_audio_rate(&headers), None);
        headers.insert("x-vclass-rate", "48000".parse().unwrap());
        assert_eq!(requested_audio_rate(&headers), Some(48_000));
        headers.insert("x-vclass-rate", "16000".parse().unwrap());
        assert_eq!(requested_audio_rate(&headers), Some(16_000));
        // 44.1 kHz is taken since ADR-156: the C++ kernel resamples it with a windowed-sinc rather than dropping samples
        headers.insert("x-vclass-rate", "44100".parse().unwrap());
        assert_eq!(requested_audio_rate(&headers), Some(44_100));
        // 22.05 kHz is neither an integer multiple nor a rate the kernel owns, so the frame is refused
        headers.insert("x-vclass-rate", "22050".parse().unwrap());
        assert_eq!(requested_audio_rate(&headers), None);
        headers.insert("x-vclass-rate", "fast".parse().unwrap());
        assert_eq!(requested_audio_rate(&headers), None);
    }

    #[test]
    fn a_publisher_snapshot_may_be_raw_or_wrapped() {
        let raw = json!({"schema": 1, "objects": []});
        assert_eq!(snapshot_from_body(&raw), raw);
        let wrapped = json!({"seq": 3, "state": {"schema": 1, "objects": []}});
        assert_eq!(snapshot_from_body(&wrapped), json!({"schema": 1, "objects": []}));
    }

    #[test]
    fn a_snapshot_revision_must_move_forward_per_writer() {
        let now = std::time::Instant::now();
        let mut revisions = HashMap::new();
        assert!(accept_revision(&mut revisions, "window-a", 1, now));
        assert!(accept_revision(&mut revisions, "window-a", 2, now));
        assert!(!accept_revision(&mut revisions, "window-a", 2, now));
        assert!(!accept_revision(&mut revisions, "window-a", 1, now));
        assert!(accept_revision(&mut revisions, "window-b", 1, now));
        assert!(!accept_revision(&mut revisions, "window-a", 0, now));
        assert_eq!(revisions.get("window-a").map(|(value, _)| *value), Some(2));
    }

    #[test]
    fn a_hand_name_is_trimmed_and_capped() {
        assert_eq!(hand_name("  Rima   Akter ").as_deref(), Some("Rima Akter"));
        assert_eq!(hand_name("   "), None);
        assert_eq!(hand_name(&"x".repeat(65)), None);
    }

    #[test]
    fn a_room_holds_at_most_one_hundred_hands() {
        let hands: Vec<RaisedHand> = (0..MAX_HANDS)
            .map(|i| RaisedHand { name: format!("S{i}"), at: i as u64 })
            .collect();
        assert!(!can_add_hand(&hands, "overflow"));
        assert!(can_add_hand(&hands, "S0"));
    }

    #[test]
    fn only_the_teacher_may_send_control() {
        assert!(rtc_allowed(true, "control"));
        assert!(!rtc_allowed(false, "control"));
        for kind in ["offer", "ice", "bye"] {
            assert!(rtc_allowed(false, kind), "{kind} from a student");
        }
        assert!(rtc_allowed(true, "answer"));
        assert!(!rtc_allowed(false, "answer"));
    }
}
