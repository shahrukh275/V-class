//! Optional local AI sidecar (Python + SymPy) and its same-origin proxy.
//!
//! The classroom never depends on it. When Python and SymPy exist, the server starts the service on
//! loopback and forwards `/api/ai/*` for a peer on this machine only.

use std::net::SocketAddr;
use std::path::Path as StdPath;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

use axum::extract::{ConnectInfo, Path, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::Response;

use crate::{is_loopback, json_response, Ctx};

const STARTUP_TIMEOUT: Duration = Duration::from_secs(12);
const MAX_BODY: usize = 5 * 1024 * 1024;

pub struct AiService {
    pub base: String,
    child: Mutex<Option<Child>>,
}

impl AiService {
    pub async fn start(repo: &StdPath, port: u16) -> Option<Self> {
        let dir = repo.join("services/ai");
        if !dir.join("vclass_ai/server.py").exists() {
            return None;
        }
        let python = python_command(repo);
        let probe = Command::new(&python)
            .args(["-c", "import sympy"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
        if !probe.map(|status| status.success()).unwrap_or(false) {
            return None;
        }
        let mut command = Command::new(python);
        command
            .args(["-m", "vclass_ai.server", "--port", &port.to_string()])
            .current_dir(&dir)
            .env("PYTHONPATH", &dir)
            .env("PYTHONUNBUFFERED", "1");
        // the release carries whisper.cpp and one model beside the server; point the sidecar at them
        // so a Bengali teacher gets offline speech without setting an environment variable by hand
        for (key, value) in asr_env(repo) {
            command.env(key, value);
        }
        let child = command
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .ok()?;
        let base = format!("http://127.0.0.1:{port}");
        let client = reqwest::Client::new();
        let deadline = tokio::time::Instant::now() + STARTUP_TIMEOUT;
        while tokio::time::Instant::now() < deadline {
            if let Ok(response) = client.get(format!("{base}/health")).send().await {
                if let Ok(body) = response.json::<serde_json::Value>().await {
                    if body.get("ok").and_then(|v| v.as_bool()) == Some(true)
                        && body.get("service").and_then(|v| v.as_str()) == Some("vclass-ai")
                    {
                        return Some(Self {
                            base,
                            child: Mutex::new(Some(child)),
                        });
                    }
                }
            }
            tokio::time::sleep(Duration::from_millis(300)).await;
        }
        let mut child = child;
        let _ = child.kill();
        None
    }

    pub fn stop(&self) {
        if let Some(mut child) = self.child.lock().unwrap().take() {
            let _ = child.kill();
        }
    }
}

impl Drop for AiService {
    fn drop(&mut self) {
        self.stop();
    }
}

/// The installer ships an embeddable Python beside the server when it can. Prefer it over the
/// machine's Python, so a fresh Windows install gets SymPy without a separate setup step.
fn python_command(repo: &StdPath) -> String {
    python_from(repo, std::env::var("VCLASS_PYTHON").ok())
}

fn python_from(repo: &StdPath, explicit: Option<String>) -> String {
    if let Some(explicit) = explicit {
        if !explicit.trim().is_empty() {
            return explicit;
        }
    }
    let bundled = repo
        .join("python")
        .join(if cfg!(windows) { "python.exe" } else { "python3" });
    if bundled.is_file() {
        return bundled.to_string_lossy().into_owned();
    }
    if cfg!(windows) {
        "python".into()
    } else {
        "python3".into()
    }
}

/// Where the bundled recogniser lives: `<root>/bin/whisper-cli(.exe)` and `<root>/models/ggml-*.bin`.
///
/// The sidecar reads `VCLASS_ASR_BIN` and `VCLASS_ASR_MODEL`; an explicit environment value always
/// wins, so an operator can point at a bigger model without touching the installer. Among several
/// models the smallest name wins by preference order, because a slow model on a school laptop is
/// worse than a slightly less accurate one.
fn asr_env(repo: &StdPath) -> Vec<(String, String)> {
    let mut env = Vec::new();
    if std::env::var("VCLASS_ASR_BIN").map(|v| v.trim().is_empty()).unwrap_or(true) {
        let exe = repo
            .join("bin")
            .join(if cfg!(windows) { "whisper-cli.exe" } else { "whisper-cli" });
        if exe.is_file() {
            env.push(("VCLASS_ASR_BIN".into(), exe.to_string_lossy().into_owned()));
        }
    }
    if std::env::var("VCLASS_ASR_MODEL").map(|v| v.trim().is_empty()).unwrap_or(true) {
        if let Some((model, engine)) = bundled_model(repo) {
            env.push(("VCLASS_ASR_MODEL".into(), model.to_string_lossy().into_owned()));
            env.push(("VCLASS_ASR_ENGINE".into(), engine.into()));
        }
    }
    env
}

/// The Bengali wav2vec2 directory is the default when it is present, because stock Whisper gets
/// Bengali script wrong; a ggml file is the fallback (English, or a teacher's own whisper model).
fn bundled_model(repo: &StdPath) -> Option<(std::path::PathBuf, &'static str)> {
    let dir = repo.join("models");
    for name in ["wav2vec2-bengali", "wav2vec2"] {
        let candidate = dir.join(name);
        if candidate.join("config.json").is_file() {
            return Some((candidate, "wav2vec2"));
        }
    }
    ggml_model(repo).map(|path| (path, "whisper"))
}

/// `ggml-small.bin` beats `ggml-base.bin` beats `ggml-tiny.bin`; anything else is a last resort.
fn ggml_model(repo: &StdPath) -> Option<std::path::PathBuf> {
    const ORDER: [&str; 3] = ["ggml-small.bin", "ggml-base.bin", "ggml-tiny.bin"];
    let dir = repo.join("models");
    for name in ORDER {
        let candidate = dir.join(name);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    let mut found: Vec<_> = std::fs::read_dir(&dir)
        .ok()?
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .filter(|path| {
            path.extension().and_then(|e| e.to_str()) == Some("bin")
                && path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n.starts_with("ggml-"))
                    .unwrap_or(false)
        })
        .collect();
    found.sort();
    found.into_iter().next()
}

/// The only routes the loopback proxy forwards. Keep this list explicit: an unknown path is a 404,
/// not a generic tunnel to anything the Python service might add later.
fn allowed_route(route: &str) -> bool {
    matches!(route, "/health" | "/math" | "/intent" | "/asr" | "/science")
}

pub async fn ai_handler(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Path(path): Path<String>,
    method: Method,
    body: axum::body::Bytes,
) -> Response {
    let route = format!("/{}", path.trim_start_matches('/'));
    if !allowed_route(&route) {
        return json_response(
            StatusCode::NOT_FOUND,
            &serde_json::json!({"ok": false, "error": "unknown AI route"}),
            &[],
        );
    }
    if !is_loopback(addr) {
        return json_response(
            StatusCode::FORBIDDEN,
            &serde_json::json!({"ok": false, "error": "the AI service answers the teacher machine only"}),
            &[],
        );
    }
    let Some(base) = ctx.0.ai.as_ref().map(|ai| ai.base.clone()) else {
        return json_response(
            StatusCode::BAD_GATEWAY,
            &serde_json::json!({"ok": false, "error": "the AI service is not answering"}),
            &[],
        );
    };
    if method == Method::GET && route != "/health" {
        return json_response(
            StatusCode::METHOD_NOT_ALLOWED,
            &serde_json::json!({"ok": false, "error": "method not allowed"}),
            &[],
        );
    }
    if method != Method::GET && method != Method::POST {
        return json_response(
            StatusCode::METHOD_NOT_ALLOWED,
            &serde_json::json!({"ok": false, "error": "method not allowed"}),
            &[],
        );
    }
    if body.len() > MAX_BODY {
        return json_response(
            StatusCode::PAYLOAD_TOO_LARGE,
            &serde_json::json!({"ok": false, "error": "the request is too large"}),
            &[],
        );
    }
    let mut request = ctx.0.http.request(
        if method == Method::POST {
            reqwest::Method::POST
        } else {
            reqwest::Method::GET
        },
        format!("{base}{route}"),
    );
    if method == Method::POST {
        request = request
            .header("content-type", "application/json")
            .body(body.to_vec());
    }
    match request.send().await {
        Ok(response) => {
            let status = response.status().as_u16();
            let text = response.text().await.unwrap_or_default();
            let status = StatusCode::from_u16(status).unwrap_or(StatusCode::BAD_GATEWAY);
            let mut out = (status, text).into_response();
            out.headers_mut().insert(
                axum::http::header::CONTENT_TYPE,
                axum::http::HeaderValue::from_static("application/json; charset=utf-8"),
            );
            out
        }
        Err(_) => json_response(
            StatusCode::BAD_GATEWAY,
            &serde_json::json!({"ok": false, "error": "the AI service is not answering"}),
            &[],
        ),
    }
}

use axum::response::IntoResponse;

#[allow(dead_code)]
fn _headers(_headers: &HeaderMap) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_ai_routes_are_forwarded() {
        assert!(allowed_route("/health"));
        assert!(allowed_route("/asr"));
        assert!(!allowed_route("/admin"));
        assert!(!allowed_route("/asr/extra"));
    }

    #[test]
    fn finds_the_bundled_recogniser_and_prefers_the_smallest_useful_model() {
        let dir = std::env::temp_dir().join(format!("vclass-asr-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("bin")).unwrap();
        std::fs::create_dir_all(dir.join("models")).unwrap();
        let exe = dir.join("bin").join(if cfg!(windows) { "whisper-cli.exe" } else { "whisper-cli" });
        std::fs::write(&exe, b"stub").unwrap();
        std::fs::write(dir.join("models/ggml-tiny.bin"), b"stub").unwrap();
        std::fs::write(dir.join("models/ggml-base.bin"), b"stub").unwrap();

        let env: std::collections::HashMap<_, _> = asr_env(&dir).into_iter().collect();
        assert_eq!(env.get("VCLASS_ASR_BIN").map(String::as_str), Some(exe.to_string_lossy().as_ref()));
        assert!(env.get("VCLASS_ASR_MODEL").unwrap().ends_with("ggml-base.bin"));
        assert_eq!(env.get("VCLASS_ASR_ENGINE").map(String::as_str), Some("whisper"));
        assert_eq!(ggml_model(&dir), Some(dir.join("models/ggml-base.bin")));

        std::fs::write(dir.join("models/ggml-small.bin"), b"stub").unwrap();
        assert_eq!(ggml_model(&dir), Some(dir.join("models/ggml-small.bin")));

        // the Bengali directory wins over any ggml file: whisper mis-scripts Bengali
        std::fs::create_dir_all(dir.join("models/wav2vec2-bengali")).unwrap();
        std::fs::write(dir.join("models/wav2vec2-bengali/config.json"), b"{}").unwrap();
        assert_eq!(
            bundled_model(&dir),
            Some((dir.join("models/wav2vec2-bengali"), "wav2vec2"))
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn prefers_a_bundled_python_beside_the_server() {
        let dir = std::env::temp_dir().join(format!("vclass-python-test-{}", std::process::id()));
        let bin = dir.join("python").join(if cfg!(windows) { "python.exe" } else { "python3" });
        std::fs::create_dir_all(bin.parent().unwrap()).unwrap();
        std::fs::write(&bin, b"").unwrap();
        assert_eq!(python_from(&dir, None), bin.to_string_lossy().to_string());
        assert_eq!(python_from(&dir, Some("explicit-python".into())), "explicit-python");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_loopback_proxy_forwards_only_known_routes() {
        for route in ["/health", "/math", "/intent", "/asr", "/science"] {
            assert!(allowed_route(route), "{route} should be forwarded");
        }
        for route in ["/", "/admin", "/science/../../etc", "/math/extra"] {
            assert!(!allowed_route(route), "{route} must stay a 404");
        }
    }
}
