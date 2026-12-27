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
per-user NSIS installer (`V-Class-Setup-x64.exe`). The installer is unsigned and not launched on a real
Windows machine yet; there is no Tauri bundle or macOS/Linux installer.
