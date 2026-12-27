//! Hardware report for the teacher's own eyes. Loopback only; estimates, never benchmark claims.

use std::net::SocketAddr;
use std::process::Command;

use axum::extract::{ConnectInfo, State};
use axum::http::{Method, StatusCode};
use axum::response::Response;
use serde_json::{json, Value};

use crate::{is_loopback, json_response, Ctx};

const GB: f64 = 1024.0 * 1024.0 * 1024.0;

fn machine() -> (String, u32, f64, String) {
    let mut system = sysinfo::System::new_all();
    system.refresh_all();
    let cores = system.cpus().len().max(
        std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(1),
    ) as u32;
    let model = system
        .cpus()
        .first()
        .map(|cpu| cpu.brand().trim().to_string())
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| "unknown CPU".into());
    let ram = (system.total_memory() as f64 / GB * 10.0).round() / 10.0;
    let release = sysinfo::System::long_os_version().unwrap_or_default();
    (model, cores, ram, release)
}

fn gpu() -> Option<String> {
    let output = if cfg!(target_os = "windows") {
        Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "(Get-CimInstance Win32_VideoController).Name",
            ])
            .output()
            .ok()
    } else if cfg!(target_os = "macos") {
        Command::new("system_profiler")
            .args(["SPDisplaysDataType"])
            .output()
            .ok()
    } else {
        Command::new("sh")
            .args([
                "-c",
                "nvidia-smi --query-gpu=name --format=csv,noheader 2>/dev/null || lspci 2>/dev/null | grep -Ei \"(vga|3d|display)\"",
            ])
            .output()
            .ok()
    }?;
    let text = String::from_utf8_lossy(&output.stdout);
    text.lines()
        .map(|line| line.trim())
        .find(|line| !line.is_empty() && !line.starts_with('['))
        .map(|line| {
            if cfg!(target_os = "linux") {
                line.split_once(':').map(|(_, value)| value.trim()).unwrap_or(line)
            } else {
                line
            }
            .to_string()
        })
}

fn verdict(need_cores: u32, need_ram: f64, cores: u32, ram: f64) -> &'static str {
    if cores >= need_cores * 2 && ram >= need_ram * 2.0 {
        "comfortable"
    } else if cores >= need_cores && ram >= need_ram {
        "workable"
    } else {
        "too small"
    }
}

fn profile(cores: u32, ram: f64, gpu: Option<&str>) -> Value {
    let name = if ram >= 32.0 {
        "advanced"
    } else if ram >= 16.0 && cores >= 8 {
        "high"
    } else if ram >= 16.0 || (ram >= 8.0 && cores >= 4) {
        "balanced"
    } else {
        "low"
    };
    let (bn, board, tasks, avatar, speech, llm) = match name {
        "advanced" => ("উন্নত", 2000, 8, true, "largest model options", "optional model pack"),
        "high" => ("উচ্চ", 1000, 4, true, "larger model options", "optional model pack"),
        "balanced" => ("ভারসাম্যপূর্ণ", 500, 2, false, "medium model options", "off by default: optional model pack"),
        _ => ("কম রিসোর্স", 200, 1, false, "small quantised model only", "off: no local LLM is bundled"),
    };
    let mut reasons = vec![format!("{ram} GB RAM and {cores} cores")];
    if name == "balanced" && ram < 16.0 {
        reasons.push("8 GB with 4 or more cores: the classroom fits, big AI models do not".into());
    }
    if name == "low" {
        reasons.push("under 8 GB or under 4 cores: the board and the classroom still run, AI stays off".into());
    }
    if name == "high" {
        reasons.push("16 GB or more with 8 or more cores; the high profile needs both".into());
    }
    if name == "balanced" && ram >= 16.0 {
        reasons.push("16 GB or more but fewer than 8 cores: the high profile needs 8 cores".into());
    }
    if name == "advanced" {
        reasons.push("32 GB or more: larger optional models and 3D become reasonable".into());
    }
    if let Some(gpu) = gpu {
        reasons.push(format!("GPU seen ({gpu}); it changes nothing today because no bundled component uses one"));
    } else {
        reasons.push("no GPU detected, and none is required".into());
    }
    json!({
        "name": name,
        "bn": bn,
        "boardObjects": board,
        "backgroundTasks": tasks,
        "avatar3d": avatar,
        "speech": speech,
        "llm": llm,
        "reasons": reasons,
    })
}

fn report() -> Value {
    let (cpu, cores, ram, release) = machine();
    let gpu = gpu();
    json!({
        "os": {
            "platform": std::env::consts::OS,
            "release": release,
            "arch": std::env::consts::ARCH,
        },
        "cpu": { "model": cpu, "cores": cores },
        "ramGB": ram,
        "gpu": gpu,
        "node": format!("rust vclass-server {}", env!("CARGO_PKG_VERSION")),
        "verdicts": {
            "classroom": {
                "status": verdict(2, 2.0, cores, ram),
                "why": "the board, the writing engine and the LAN stream need 2 cores and 2 GB",
            },
            "maths": {
                "status": verdict(2, 2.0, cores, ram),
                "why": "the local SymPy service is CPU only, no GPU needed (2 cores, 2 GB)",
            },
            "voice": {
                "status": "unavailable",
                "why": "no self-hosted speech recognition or voice is built yet, so this row is advice only",
                "wouldNeed": "4 cores and 8 GB for a CPU-only voice model; a GPU makes it comfortable",
                "gpuHelps": true,
            },
        },
        "profile": profile(cores, ram, gpu.as_deref()),
        "notes": [
            if gpu.is_some() {
                "GPU seen. Nothing in the classroom needs it today.".to_string()
            } else {
                "No GPU detected. Nothing in the classroom needs one today.".to_string()
            },
            "These verdicts are estimates for choosing hardware, not measurements of this machine.".to_string(),
        ],
    })
}

pub async fn system_handler(
    State(_ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    method: Method,
) -> Response {
    if method != Method::GET && method != Method::HEAD {
        return json_response(
            StatusCode::METHOD_NOT_ALLOWED,
            &json!({"ok": false, "error": "method not allowed"}),
            &[],
        );
    }
    if !is_loopback(addr) {
        return json_response(
            StatusCode::FORBIDDEN,
            &json!({"ok": false, "error": "the hardware report answers the teacher machine only"}),
            &[],
        );
    }
    json_response(StatusCode::OK, &json!({"ok": true, "report": report()}), &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profiles_follow_ram_and_cores() {
        assert_eq!(profile(4, 8.0, None)["name"], "balanced");
        assert_eq!(profile(8, 16.0, None)["name"], "high");
        assert_eq!(profile(16, 32.0, None)["name"], "advanced");
        assert_eq!(profile(2, 4.0, None)["name"], "low");
    }

    #[test]
    fn verdicts_are_estimates_with_a_floor() {
        assert_eq!(verdict(2, 2.0, 4, 4.0), "comfortable");
        assert_eq!(verdict(2, 2.0, 2, 2.0), "workable");
        assert_eq!(verdict(2, 2.0, 1, 1.0), "too small");
    }
}
