# V-Class desktop runtime (Rust)

The Node launcher and the Electron shell are gone. The classroom now starts from one Rust binary:
`crates/vclass-server`. It serves the built web app, the SSE board/audio relay, WebRTC signalling,
share tickets, saved classes and the optional Python AI proxy.

```bash
# build the classroom and the server
cd apps/web && npm install && npm run build
cd ../..
cargo build --release -p vclass-server

# start it (opens the default browser; --app asks for a Chromium app window)
./target/release/vclass-server --root apps/web/dist --app
```

Options: `--port`, `--host`, `--token`, `--data`, `--no-store`, `--no-ai`, `--ai-port`, `--no-open`.
The teacher token is printed at startup; paste it into the share panel on the teacher page.

The Windows release workflow publishes a portable zip (`vclass-server.exe` + `apps/web/dist`) and a
per-user NSIS installer (`V-Class-Setup-x64.exe`). The installer is unsigned. CI silently installs it on
a `windows-latest` runner and checks that the installed server answers `/api/health`; no GUI browser
window is opened. There is no Tauri bundle or macOS/Linux installer.

## Offline Bengali speech (optional, large)

The microphone works without any model: the browser's own recogniser hears the teacher, and the
board answers. When the browser has no Bengali service — or the teacher prefers to stay off the
network — the app recognises speech on this machine instead.

```bash
node scripts/fetch-asr-model.mjs --engine wav2vec2        # 1.3 GB, Apache-2.0, sha256-checked
pip install -r services/ai/requirements-asr.txt           # torch (CPU), transformers, soundfile
```

The model lands in `models/wav2vec2-bengali`; the Rust server passes that directory to the Python
sidecar as `VCLASS_ASR_MODEL` and sets `VCLASS_ASR_ENGINE=wav2vec2`. `models/ggml-*.bin` plus a
`bin/whisper-cli` binary are still honoured for English (`--engine whisper`). Nothing is committed.

The voice panel shows which recogniser is listening and switches with one tap. Measured on this
machine with a synthetic Bengali sentence ("দুই এক্স যোগ পাঁচ সমান সাত"): whisper-tiny answered
`Duik's job patch shaman shad`, whisper-small answered Telugu/Gurmukhi glyphs, and the wav2vec2 model
answered `দিকস জোভ ৫াসমান ৭` — Bengali script, the numbers right — in 1.0–1.5 s. Real classroom
accuracy is not measured yet; `services/ai/vclass_ai/benchmark.py` is the harness for that.
