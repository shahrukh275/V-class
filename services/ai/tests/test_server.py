"""The service over real HTTP: health, maths, intent, and a closed door for anything else."""

import base64
import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

from vclass_ai import server
from vclass_ai.asr import AsrResult


@pytest.fixture()
def base_url():
    httpd: ThreadingHTTPServer = server.serve(port=0)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    host, port = httpd.server_address[:2]
    yield f"http://{host}:{port}"
    httpd.shutdown()
    httpd.server_close()


def post(url, payload):
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.load(response)


def test_health_reports_the_engine(base_url):
    with urllib.request.urlopen(f"{base_url}/health", timeout=10) as response:
        data = json.load(response)
    assert data["ok"] and data["service"] == "vclass-ai"
    assert "solve" in data["ops"] and "integrate" in data["ops"]


def test_math_round_trip(base_url):
    data = post(f"{base_url}/math", {"op": "solve", "input": "x^2 - 4 = 0"})
    assert data["ok"]
    assert data["outcome"]["resultLatex"] == "x = -2, x = 2"
    assert [step["note"] for step in data["outcome"]["steps"]][0] == "given"


def test_bad_maths_is_answered_not_crashed(base_url):
    data = post(f"{base_url}/math", {"op": "solve", "input": "x^2 +"})
    assert data["ok"] is False
    assert data["error"]


def test_intent_proposal(base_url):
    data = post(f"{base_url}/intent", {"text": "differentiate 5x^2 + 2x"})
    assert data["ok"] and data["action"]["op"] == "differentiate"


def test_unknown_route_is_404(base_url):
    with pytest.raises(urllib.error.HTTPError) as error:
        urllib.request.urlopen(f"{base_url}/nope", timeout=10)
    assert error.value.code == 404


def test_origin_outside_loopback_gets_no_cors_approval(base_url):
    request = urllib.request.Request(f"{base_url}/health", headers={"Origin": "https://example.com"})
    with urllib.request.urlopen(request, timeout=10) as response:
        assert response.headers.get("Access-Control-Allow-Origin") is None

def test_asr_without_a_model_says_how_to_configure_it(base_url):
    data = post(f"{base_url}/asr", {"audioBase64": base64.b64encode(b"RIFF").decode(), "language": "bn"})
    assert data["ok"] is False
    assert "VCLASS_ASR_MODEL" in data["error"]


def test_asr_transcribes_an_uploaded_wav(base_url, tmp_path, monkeypatch):
    model = tmp_path / "ggml-small.bin"
    model.write_bytes(b"model")
    monkeypatch.setenv("VCLASS_ASR_MODEL", str(model))
    seen = {}

    def fake(audio, model_path, *, language="bn"):
        seen["audio"] = audio.read_bytes()
        seen["model"] = model_path
        return AsrResult(text="আমি লিখছি", language=language, model=str(model_path), latency_ms=12)

    monkeypatch.setattr(server.asr, "transcribe_any", fake)
    data = post(
        f"{base_url}/asr",
        {"audioBase64": base64.b64encode(b"RIFFdata").decode(), "mime": "audio/wav", "language": "bn"},
    )
    assert data == {
        "ok": True,
        "text": "আমি লিখছি",
        "language": "bn",
        "latencyMs": 12,
        "confidence": None,
        "lowConfidence": False,
    }
    assert seen["audio"] == b"RIFFdata"


def test_asr_rejects_invalid_base64_and_wrong_mime(base_url):
    with pytest.raises(urllib.error.HTTPError) as error:
        post(f"{base_url}/asr", {"audioBase64": "not base64!"})
    assert error.value.code == 400
    with pytest.raises(urllib.error.HTTPError) as error:
        post(f"{base_url}/asr", {"audioBase64": base64.b64encode(b"RIFF").decode(), "mime": "video/mp4"})
    assert error.value.code == 415
