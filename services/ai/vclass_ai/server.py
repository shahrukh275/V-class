"""The local AI service: one small HTTP server on loopback, no cloud, no credentials.

The teacher's desktop app starts it next to the Rust core. Students never call it: it binds
127.0.0.1 only and nothing it returns is executable — an intent is a proposal the classroom
validates, and mathematics comes back as text the board renders.
"""

from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import sympy as sp

from . import asr, intent, math_engine, science

MAX_BODY = 5 * 1024 * 1024
MAX_AUDIO_BYTES = 3 * 1024 * 1024
LOOPBACK_ORIGIN = ("http://127.0.0.1", "http://localhost")


def _allowed_origin(origin: str | None) -> str | None:
    if not origin:
        return None
    if origin.startswith(LOOPBACK_ORIGIN):
        return origin
    return None


def _asr_model() -> Path | None:
    """A whisper.cpp `.bin` file or a wav2vec2 model directory; both are valid configurations."""
    raw = os.environ.get("VCLASS_ASR_MODEL", "").strip()
    if not raw:
        return None
    path = Path(raw).expanduser()
    return path if path.exists() else None


class Handler(BaseHTTPRequestHandler):
    server_version = "VClassAI/0.1"

    def log_message(self, fmt: str, *args: Any) -> None:  # keep the teacher's console quiet
        if "--verbose" in sys.argv:
            super().log_message(fmt, *args)

    # ------------------------------------------------------------------ helpers

    def _json(self, payload: dict[str, Any], status: HTTPStatus = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        origin = _allowed_origin(self.headers.get("Origin"))
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            raise ValueError("an empty request")
        if length > MAX_BODY:
            raise ValueError("the request is too large")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise ValueError("the body is not JSON") from error
        if not isinstance(data, dict):
            raise ValueError("the body must be a JSON object")
        return data

    # ------------------------------------------------------------------ routes

    def do_OPTIONS(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler naming
        origin = _allowed_origin(self.headers.get("Origin"))
        self.send_response(HTTPStatus.NO_CONTENT)
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/health":
            self._json(
                {
                    "ok": True,
                    "service": "vclass-ai",
                    "sympy": sp.__version__,
                    "ops": list(math_engine.OPS),
                    "science": list(science.OPS),
                    "intent": True,
                    "asr": _asr_model() is not None,
                }
            )
            return
        self._json({"ok": False, "error": "not found"}, HTTPStatus.NOT_FOUND)

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            data = self._body()
        except ValueError as error:
            self._json({"ok": False, "error": str(error)}, HTTPStatus.BAD_REQUEST)
            return

        if path == "/math":
            op = str(data.get("op") or "")
            src = str(data.get("input") or "")
            try:
                outcome = math_engine.run(op, src)
            except math_engine.MathInputError as error:
                self._json({"ok": False, "error": str(error)})
                return
            except Exception:  # a sympy failure must never take the service down
                self._json({"ok": False, "error": "the mathematics engine could not read that line"})
                return
            self._json({"ok": True, "outcome": outcome})
            return

        if path == "/intent":
            proposal = intent.classify(str(data.get("text") or ""))
            self._json({"ok": True, "action": proposal})
            return

        if path == "/science":
            op = str(data.get("op") or "")
            src = str(data.get("input") or "")
            try:
                outcome = science.run(op, src)
            except science.ScienceInputError as error:
                self._json({"ok": False, "error": str(error)})
                return
            except Exception:  # a solver failure must never take the service down
                self._json({"ok": False, "error": "the science engine could not read that line"})
                return
            self._json({"ok": True, "outcome": outcome})
            return

        if path == "/asr":
            raw = data.get("audioBase64")
            if not isinstance(raw, str) or not raw:
                self._json({"ok": False, "error": "audioBase64 is required"}, HTTPStatus.BAD_REQUEST)
                return
            try:
                audio_bytes = base64.b64decode(raw, validate=True)
            except ValueError:
                self._json({"ok": False, "error": "audioBase64 is not valid base64"}, HTTPStatus.BAD_REQUEST)
                return
            if not audio_bytes:
                self._json({"ok": False, "error": "the audio is empty"}, HTTPStatus.BAD_REQUEST)
                return
            if len(audio_bytes) > MAX_AUDIO_BYTES:
                self._json({"ok": False, "error": "the audio is too large"}, HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
                return
            if str(data.get("mime") or "audio/wav").lower() not in ("audio/wav", "audio/x-wav"):
                self._json({"ok": False, "error": "offline ASR accepts 16 kHz WAV only"}, HTTPStatus.UNSUPPORTED_MEDIA_TYPE)
                return
            language = str(data.get("language") or "bn").lower()
            if language not in ("bn", "en"):
                self._json({"ok": False, "error": "language must be bn or en"}, HTTPStatus.BAD_REQUEST)
                return
            model = _asr_model()
            if model is None:
                self._json(
                    {
                        "ok": False,
                        "error": "offline ASR is not configured; set VCLASS_ASR_MODEL to a model file or directory",
                    }
                )
                return
            handle = tempfile.NamedTemporaryFile(prefix="vclass-asr-", suffix=".wav", delete=False)
            handle.write(audio_bytes)
            handle.close()
            try:
                result = asr.transcribe_any(Path(handle.name), model, language=language)
            except asr.AsrUnavailable as error:
                self._json({"ok": False, "error": str(error)})
                return
            except Exception:
                self._json({"ok": False, "error": "the offline recogniser failed"})
                return
            finally:
                try:
                    os.unlink(handle.name)
                except OSError:
                    pass
            self._json(
                {
                    "ok": True,
                    "text": result.text,
                    "language": result.language,
                    "latencyMs": result.latency_ms,
                    "confidence": result.confidence,
                    "lowConfidence": result.low_confidence,
                }
            )
            return

        self._json({"ok": False, "error": "not found"}, HTTPStatus.NOT_FOUND)


def serve(port: int = 8790, host: str = "127.0.0.1") -> ThreadingHTTPServer:
    httpd = ThreadingHTTPServer((host, port), Handler)
    print(f"V-Class AI service on http://{host}:{port} (SymPy {sp.__version__})", flush=True)
    return httpd


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    port = 8790
    if "--port" in args:
        port = int(args[args.index("--port") + 1])
    httpd = serve(port)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("stopping", flush=True)
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
