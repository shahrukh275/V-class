//! V-Class local classroom server (Rust).
//!
//! Replaces the Node launcher: static app, SSE board/audio stream, WebRTC signalling, share tickets,
//! saved classes, the AI proxy and the hardware report. One binary, no Node runtime, no cloud.

mod ai;
mod audio_codec;
mod local_assessment;
mod local_feed;
mod local_homework;
mod local_marks;
mod local_recordings;
mod metrics;
mod local_register;
mod local_roster;
mod relay;
mod share;
mod static_files;
mod store_api;
mod system;

use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::extract::{DefaultBodyLimit, State};
use axum::http::HeaderMap;
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{any, get, post};
use axum::Router;
use serde_json::json;
use subtle::ConstantTimeEq;
use tokio::net::TcpListener;
use vclass_core::Store;

use ai::AiService;
use local_assessment::LocalAssessment;
use local_feed::LocalFeed;
use local_homework::LocalHomework;
use local_marks::LocalMarks;
use local_register::LocalRegister;
use local_roster::LocalRoster;
use relay::Relay;
use share::ShareStore;

pub struct AppState {
    pub token: String,
    pub root: PathBuf,
    pub store: Option<Mutex<Store>>,
    pub relay: Mutex<Relay>,
    pub shares: Arc<Mutex<ShareStore>>,
    pub ai: Option<AiService>,
    pub assessment: Mutex<LocalAssessment>,
    pub homework: Mutex<LocalHomework>,
    pub feed: Mutex<LocalFeed>,
    pub register: Mutex<LocalRegister>,
    pub roster: Mutex<LocalRoster>,
    pub marks: Mutex<LocalMarks>,
    pub recordings: Mutex<local_recordings::LocalRecordings>,
    pub http: reqwest::Client,
}

impl AppState {
    pub fn has_store(&self) -> bool {
        self.store.is_some()
    }
    pub fn has_ai(&self) -> bool {
        self.ai.is_some()
    }
}

#[derive(Clone)]
pub struct Ctx(pub Arc<AppState>);

fn main() {
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .expect("runtime");
    runtime.block_on(run());
}

fn arg(args: &[String], name: &str, fallback: &str) -> String {
    args.iter()
        .position(|a| a == name)
        .and_then(|i| args.get(i + 1))
        .cloned()
        .unwrap_or_else(|| fallback.to_string())
}

fn flag(args: &[String], name: &str) -> bool {
    args.iter().any(|a| a == name)
}

async fn run() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let here = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(|dir| dir.to_path_buf()));
    let shipped = exe_dir
        .as_ref()
        .filter(|dir| dir.join("web").is_dir())
        .map(|dir| dir.join("web"));
    let repo_root = if shipped.is_some() {
        exe_dir.clone().unwrap_or_else(|| here.clone())
    } else {
        here.join("../..")
    };
    let default_root = shipped.unwrap_or_else(|| here.join("../../apps/web/dist"));
    let root = PathBuf::from(arg(&args, "--root", default_root.to_string_lossy().as_ref()));
    let port: u16 = arg(
        &args,
        "--port",
        &std::env::var("VCLASS_PORT").unwrap_or_else(|_| "7777".into()),
    )
    .parse()
    .unwrap_or(7777);
    let host = arg(
        &args,
        "--host",
        &std::env::var("VCLASS_HOST").unwrap_or_else(|_| "0.0.0.0".into()),
    );
    let token = arg(
        &args,
        "--token",
        &std::env::var("VCLASS_TOKEN").unwrap_or_else(|_| random_hex(16)),
    );
    let open = !flag(&args, "--no-open");
    let app_window = flag(&args, "--app");
    let home = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .unwrap_or_else(|_| ".".into());
    let data = PathBuf::from(arg(
        &args,
        "--data",
        &std::env::var("VCLASS_DATA")
            .unwrap_or_else(|_| format!("{home}/.vclass/classroom.sqlite")),
    ));
    let ai_port: u16 = arg(
        &args,
        "--ai-port",
        &std::env::var("VCLASS_AI_PORT").unwrap_or_else(|_| "8790".into()),
    )
    .parse()
    .unwrap_or(8790);

    let store = if flag(&args, "--no-store") {
        None
    } else {
        match Store::open(&data) {
            Ok(store) => Some(Mutex::new(store)),
            Err(error) => {
                eprintln!("vclass-server: cannot open {}: {error}", data.display());
                None
            }
        }
    };
    let shares = match ShareStore::load(format!("{}.shares.json", data.display())) {
        Ok(shares) => shares,
        Err(error) => {
            eprintln!("vclass-server: {error}");
            std::process::exit(1);
        }
    };
    let assessment = LocalAssessment::load(Some(PathBuf::from(format!(
        "{}.assessment.json",
        data.display()
    ))));
    let homework = LocalHomework::load(Some(PathBuf::from(format!(
        "{}.homework.json",
        data.display()
    ))));
    let roster = LocalRoster::load(Some(PathBuf::from(data.display().to_string())));
    let register = LocalRegister::load(Some(PathBuf::from(format!(
        "{}.register.json",
        data.display()
    ))));
    let marks = LocalMarks::load(Some(PathBuf::from(format!(
        "{}.marks.json",
        data.display()
    ))));
    let feed = LocalFeed::load(Some(PathBuf::from(format!("{}.feed", data.display()))));
    let recordings = local_recordings::LocalRecordings::load(Some(PathBuf::from(format!(
        "{}.recordings",
        data.display()
    ))));
    let ai = if flag(&args, "--no-ai") {
        None
    } else {
        AiService::start(&repo_root, ai_port).await
    };

    let state = Arc::new(AppState {
        token: token.clone(),
        root: root.clone(),
        store,
        relay: Mutex::new(Relay::default()),
        shares: Arc::new(Mutex::new(shares)),
        ai,
        assessment: Mutex::new(assessment),
        homework: Mutex::new(homework),
        feed: Mutex::new(feed),
        register: Mutex::new(register),
        roster: Mutex::new(roster),
        marks: Mutex::new(marks),
        recordings: Mutex::new(recordings),
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(5))
            .build()
            .expect("http client"),
    });

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/metrics", get(metrics::metrics))
        .route("/api/metrics/sweep", post(metrics::sweep))
        .route("/api/gateway/health", get(local_assessment::health))
        .route("/api/gateway/roster/{room}", any(local_roster::room_root))
        .route(
            "/api/gateway/roster/{room}/{action}",
            any(local_roster::room_action),
        )
        .route("/api/gateway/attendance/{room}", any(local_register::room_root))
        .route(
            "/api/gateway/attendance/{room}/{action}",
            any(local_register::room_action),
        )
        .route("/api/gateway/marks/{room}", any(local_marks::room_root))
        .route(
            "/api/gateway/marks/{room}/{action}",
            any(local_marks::room_action),
        )
        .route("/api/gateway/assessment/{room}", any(local_assessment::root))
        .route("/api/gateway/assessment/{room}/{action}", any(local_assessment::action))
        .route("/api/gateway/assignments/{room}", any(local_homework::room_root))
        .route("/api/gateway/assignments/{room}/{id}", any(local_homework::room_item))
        .route(
            "/api/gateway/assignments/{room}/{id}/{action}",
            any(local_homework::room_action),
        )
        .route("/api/gateway/room/{room}/{action}", any(local_feed::action))
        .route("/api/gateway/room/{room}/upload", any(local_feed::upload))
        .route("/api/gateway/room/{room}/file/{id}", get(local_feed::file))
        .route(
            "/api/recordings/{room}",
            any(local_recordings::room_root).layer(DefaultBodyLimit::disable()),
        )
        .route(
            "/api/recordings/{room}/{id}",
            any(local_recordings::item).layer(DefaultBodyLimit::disable()),
        )
        .route("/api/system", get(system::system_handler))
        .route("/api/ai/{*path}", any(ai::ai_handler))
        .route("/api/classroom/{room}/{action}", any(relay::relay_handler))
        .route("/api/share", any(share::share_root))
        .route("/api/share/{id}", any(share::share_item))
        .route("/api/share/{id}/{verb}", any(share::share_verb))
        .route("/api/sessions", any(store_api::sessions))
        .route("/api/sessions/{id}", any(store_api::session))
        .route("/api/sessions/{id}/verify", get(store_api::verify))
        .route("/api/commands", any(store_api::commands))
        .route("/api/commands/history", get(store_api::command_history))
        .route("/api/commands/{id}", any(store_api::command_delete))
        .fallback(static_files::static_handler)
        .layer(DefaultBodyLimit::max(8 * 1024 * 1024))
        .layer(middleware::from_fn(security_headers))
        .with_state(Ctx(state.clone()));

    let bind = format!("{host}:{port}");
    let listener = match TcpListener::bind(&bind).await {
        Ok(listener) => listener,
        Err(error) => {
            eprintln!("vclass-server: cannot listen on {bind}: {error}");
            std::process::exit(1);
        }
    };
    let actual = listener.local_addr().map(|a| a.port()).unwrap_or(port);
    let url = format!("http://127.0.0.1:{actual}/");
    println!("V-Class is running at {url}");
    println!("Serving {}", root.display());
    for address in lan_addresses(actual) {
        println!("Students on this network: {address}");
    }
    println!("Teacher publish token: {token}");
    if state.has_store() {
        println!("Classes are stored in {}", data.display());
    } else {
        println!("No classroom store: classes stay in the browser.");
    }
    println!("Share sessions are stored in {}.shares.json", data.display());
    println!(
        "Homework, the register, the rubric and the class feed are stored in {}.homework.json, {}.register.json, {}.marks.json and {}.feed/",
        data.display(),
        data.display(),
        data.display(),
        data.display()
    );
    if state.has_ai() {
        println!("AI service: SymPy at http://127.0.0.1:{ai_port} (mathematics, unclear speech)");
    } else {
        println!("AI service: not started (the offline engine still answers).");
    }
    println!("Offline classroom. Press Ctrl+C to stop.");

    if open {
        let url = url.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(350)).await;
            open_browser(&url, app_window);
        });
    }

    let shutdown_state = state.clone();
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        let _ = tokio::signal::ctrl_c().await;
        if let Some(ai) = &shutdown_state.ai {
            ai.stop();
        }
    })
    .await
    .expect("server");
}

async fn health(State(ctx): State<Ctx>) -> Response {
    let relay = ctx.0.relay.lock().unwrap();
    let viewers: usize = relay.rooms.values().map(|room| room.viewers.len()).sum();
    json_response(
        axum::http::StatusCode::OK,
        &json!({
            "ok": true,
            "rooms": relay.rooms.len(),
            "viewers": viewers,
            "store": if ctx.0.has_store() { "sqlite" } else { "unavailable" },
            "ai": if ctx.0.has_ai() { "sympy" } else { "offline engine" },
            "share": "ticket",
            // every rate the C++ kernel can bring to 16 kHz, so a client only opts in when the server can honour it
            "audioRates": crate::audio_codec::supported_rates(),
        }),
        &[],
    )
}

pub fn json_response(
    status: axum::http::StatusCode,
    body: &serde_json::Value,
    extra: &[(&str, String)],
) -> Response {
    let mut response = (status, axum::Json(body.clone())).into_response();
    for (name, value) in extra {
        if let (Ok(name), Ok(value)) = (
            name.parse::<axum::http::HeaderName>(),
            value.parse::<axum::http::HeaderValue>(),
        ) {
            response.headers_mut().insert(name, value);
        }
    }
    response
}

/// API answers are JSON/SSE, never a document: no caching, no sniffing, no framing and no
/// accidental camera/microphone grant inheritance.
async fn security_headers(request: axum::extract::Request, next: Next) -> Response {
    let api = request.uri().path().starts_with("/api/");
    let mut response = next.run(request).await;
    if api {
        let headers = response.headers_mut();
        headers.insert("Cache-Control", "no-store".parse().unwrap());
        headers.insert("Pragma", "no-cache".parse().unwrap());
        headers.insert("X-Content-Type-Options", "nosniff".parse().unwrap());
        headers.insert("Referrer-Policy", "no-referrer".parse().unwrap());
        headers.insert("X-Frame-Options", "DENY".parse().unwrap());
        headers.insert("Cross-Origin-Resource-Policy", "same-origin".parse().unwrap());
        headers.insert(
            "Permissions-Policy",
            "camera=(self), microphone=(self), display-capture=(self)".parse().unwrap(),
        );
    }
    response
}

/// A teacher token must be compared in constant time. A variable-time `==` leaks how many leading
/// characters matched; the token is the only teacher credential on the local server.
pub fn token_matches(headers: &HeaderMap, expected: &str) -> bool {
    let Some(presented) = headers.get("x-vclass-token").and_then(|v| v.to_str().ok()) else {
        return false;
    };
    !expected.is_empty()
        && presented.len() == expected.len()
        && presented.as_bytes().ct_eq(expected.as_bytes()).into()
}

/// A classroom name is a routing key: letters, digits, `_` and `-`, capped at 64 characters.
pub fn valid_room(room: &str) -> bool {
    !room.is_empty()
        && room.len() <= 64
        && room
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// The roll of every room, beside the classroom file.
pub fn roster_path(dir: &std::path::Path) -> PathBuf {
    PathBuf::from(format!("{}.roster", dir.display()))
}

/// The token signing key, so a restart does not log the class out.
pub fn roster_secret_path(dir: &std::path::Path) -> PathBuf {
    PathBuf::from(format!("{}.roster-secret", dir.display()))
}

pub fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

pub fn is_loopback(addr: SocketAddr) -> bool {
    addr.ip().is_loopback()
}

pub fn same_origin(headers: &HeaderMap) -> bool {
    let Some(origin) = headers.get("origin").and_then(|v| v.to_str().ok()) else {
        return true;
    };
    let Some(host) = headers.get("host").and_then(|v| v.to_str().ok()) else {
        return false;
    };
    origin
        .split("://")
        .nth(1)
        .map(|rest| rest.trim_end_matches('/') == host)
        .unwrap_or(false)
}

pub fn may_write(headers: &HeaderMap, addr: SocketAddr, token: &str) -> bool {
    if token_matches(headers, token) {
        return true;
    }
    is_loopback(addr) && same_origin(headers)
}

pub fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get("cookie")?.to_str().ok()?;
    for part in raw.split(';') {
        let Some((key, value)) = part.split_once('=') else {
            continue;
        };
        if key.trim() == name {
            return Some(percent_decode(value.trim()));
        }
    }
    None
}

pub fn set_cookie(name: &str, value: &str, max_age_secs: i64) -> String {
    format!(
        "{name}={}; Path=/api; HttpOnly; SameSite=Lax; Max-Age={}",
        percent_encode(value),
        max_age_secs.max(0)
    )
}

fn percent_encode(value: &str) -> String {
    let mut out = String::new();
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

fn percent_decode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(byte) = u8::from_str_radix(&value[i + 1..i + 3], 16) {
                out.push(byte);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub fn random_hex(bytes: usize) -> String {
    use rand::RngCore;
    let mut buffer = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buffer);
    hex::encode(buffer)
}

fn lan_addresses(port: u16) -> Vec<String> {
    if_addrs::get_if_addrs()
        .map(|list| {
            list.into_iter()
                .filter(|iface| !iface.is_loopback())
                .filter_map(|iface| match iface.addr {
                    if_addrs::IfAddr::V4(v4) => Some(format!("http://{}:{port}/", v4.ip)),
                    _ => None,
                })
                .collect()
        })
        .unwrap_or_default()
}

fn open_browser(url: &str, app: bool) {
    use std::process::Command;
    for (cmd, args) in browser_candidates(url, app) {
        if Command::new(cmd).args(&args).spawn().is_ok() {
            return;
        }
    }
    eprintln!("Open {url} in a browser to start the class.");
}

fn browser_candidates(url: &str, app: bool) -> Vec<(&'static str, Vec<String>)> {
    let app_url = format!("--app={url}");
    if cfg!(target_os = "windows") {
        if app {
            return vec![
                (
                    "cmd",
                    vec![
                        "/C".into(),
                        "start".into(),
                        "".into(),
                        "msedge".into(),
                        app_url.clone(),
                    ],
                ),
                (
                    "cmd",
                    vec![
                        "/C".into(),
                        "start".into(),
                        "".into(),
                        "chrome".into(),
                        app_url,
                    ],
                ),
                (
                    "cmd",
                    vec!["/C".into(), "start".into(), "".into(), url.into()],
                ),
            ];
        }
        return vec![(
            "cmd",
            vec!["/C".into(), "start".into(), "".into(), url.into()],
        )];
    }
    if cfg!(target_os = "macos") {
        if app {
            return vec![
                (
                    "open",
                    vec![
                        "-a".into(),
                        "Google Chrome".into(),
                        "--args".into(),
                        app_url.clone(),
                    ],
                ),
                (
                    "open",
                    vec![
                        "-a".into(),
                        "Microsoft Edge".into(),
                        "--args".into(),
                        app_url,
                    ],
                ),
                ("open", vec![url.into()]),
            ];
        }
        return vec![("open", vec![url.into()])];
    }
    if app {
        return vec![
            ("chromium", vec![app_url.clone()]),
            ("google-chrome", vec![app_url.clone()]),
            ("microsoft-edge", vec![app_url]),
            ("xdg-open", vec![url.into()]),
        ];
    }
    vec![("xdg-open", vec![url.into()])]
}

#[cfg(test)]
mod tests {
    use super::{browser_candidates, may_write, token_matches};
    use axum::http::HeaderMap;
    use std::net::SocketAddr;

    #[test]
    fn teacher_tokens_are_compared_exactly_and_a_missing_token_fails() {
        let mut headers = HeaderMap::new();
        assert!(!token_matches(&headers, "secret"));
        headers.insert("x-vclass-token", "secreu".parse().unwrap());
        assert!(!token_matches(&headers, "secret"));
        headers.insert("x-vclass-token", "secret ".parse().unwrap());
        assert!(!token_matches(&headers, "secret"));
        headers.insert("x-vclass-token", "secret".parse().unwrap());
        assert!(token_matches(&headers, "secret"));
        assert!(!token_matches(&headers, ""));
        let remote: SocketAddr = "203.0.113.5:4000".parse().unwrap();
        assert!(may_write(&headers, remote, "secret"));
        assert!(!may_write(&HeaderMap::new(), remote, "secret"));
    }

    #[test]
    fn app_launch_asks_for_a_chromium_app_window() {
        let url = "http://127.0.0.1:7777/";
        let candidates = browser_candidates(url, true);
        assert!(
            candidates
                .iter()
                .any(|(_, args)| args.iter().any(|arg| arg == &format!("--app={url}"))),
            "an app launch must pass --app=URL: {candidates:?}"
        );
        assert!(browser_candidates(url, false)
            .iter()
            .all(|(_, args)| args.iter().all(|arg| !arg.starts_with("--app="))));
    }
}
