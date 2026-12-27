//! The built web app from a folder, with a locked-down CSP and an app-shell fallback.

use std::path::{Path, PathBuf};

use axum::body::Body;
use axum::extract::State;
use axum::http::{header, HeaderMap, Method, StatusCode, Uri};
use axum::response::{IntoResponse, Response};

use crate::Ctx;

const CSP: &str = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:";

fn mime(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json; charset=utf-8",
        "webmanifest" => "application/manifest+json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn inside(root: &Path, path: &Path) -> bool {
    let Ok(root) = root.canonicalize() else {
        return false;
    };
    let Ok(path) = path.canonicalize() else {
        return false;
    };
    path == root || path.starts_with(&root)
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

fn response(
    status: StatusCode,
    body: Vec<u8>,
    file: &Path,
    method: &Method,
    meta: &str,
) -> Response {
    let mut body = body;
    let name = file.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if name == "index.html" {
        let text = String::from_utf8_lossy(&body);
        let marked = if text.contains("</title>") {
            text.replacen("</title>", &format!("</title>{meta}"), 1)
        } else {
            text.replacen("</head>", &format!("{meta}</head>"), 1)
        };
        body = marked.into_bytes();
    }
    let cache = if matches!(name, "index.html" | "sw.js" | "manifest.webmanifest") {
        "no-cache"
    } else {
        "public, max-age=31536000, immutable"
    };
    let builder = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, mime(file))
        .header("Content-Security-Policy", CSP)
        .header("X-Content-Type-Options", "nosniff")
        .header("Referrer-Policy", "no-referrer")
        .header(header::CACHE_CONTROL, cache);
    if method == Method::HEAD {
        builder.body(Body::empty()).unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
    } else {
        builder
            .body(Body::from(body))
            .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
    }
}

fn text(status: StatusCode, message: &str) -> Response {
    (
        status,
        [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
        message.to_string(),
    )
        .into_response()
}

pub async fn static_handler(
    State(ctx): State<Ctx>,
    method: Method,
    uri: Uri,
    _headers: HeaderMap,
) -> Response {
    if method != Method::GET && method != Method::HEAD {
        return text(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
    }
    let raw_path = percent_decode(uri.path());
    if raw_path.starts_with("/api/") {
        return text(StatusCode::NOT_FOUND, "unknown API endpoint");
    }
    let root = &ctx.0.root;
    let shell = root.join("index.html");
    let meta = format!(
        "<meta name=\"vclass-store\" content=\"{}\" />{}",
        if ctx.0.has_store() { "sqlite" } else { "unavailable" },
        if ctx.0.has_ai() {
            "<meta name=\"vclass-ai\" content=\"/api/ai\" />"
        } else {
            ""
        }
    );
    if !shell.exists() {
        return text(
            StatusCode::NOT_FOUND,
            &format!(
                "V-Class is not built yet. Run \"npm run build\" in apps/web.\nLooked for {}",
                shell.display()
            ),
        );
    }
    let relative = raw_path.trim_start_matches('/');
    let candidate = if relative.is_empty() {
        shell.clone()
    } else {
        root.join(relative)
    };
    if inside(root, &candidate) && candidate.is_file() {
        return match tokio::fs::read(&candidate).await {
            Ok(bytes) => response(StatusCode::OK, bytes, &candidate, &method, &meta),
            Err(_) => text(StatusCode::INTERNAL_SERVER_ERROR, "the file could not be read"),
        };
    }
    let looks_like_asset = PathBuf::from(relative)
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some();
    if looks_like_asset {
        return text(StatusCode::NOT_FOUND, &format!("not found: {raw_path}"));
    }
    match tokio::fs::read(&shell).await {
        Ok(bytes) => response(StatusCode::OK, bytes, &shell, &method, &meta),
        Err(_) => text(StatusCode::INTERNAL_SERVER_ERROR, "the app shell could not be read"),
    }
}
