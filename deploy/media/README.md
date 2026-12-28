# Self-hosted TURN/SFU tier (starting point)

This directory holds a **free-software deployment** for a public classroom:

- **coturn** — TURN/STUN relay for strict NAT and firewall cases;
- **LiveKit** — SFU for camera/microphone fan-out beyond a browser mesh;
- **gateway token route** — `GET /api/gateway/sfu/token` mints a short-lived LiveKit JWT; a teacher gets
  `canPublish` + `roomAdmin`, a student is read-only unless it asks with `publish=1` for camera/mic.

## What is verified

- `iceServers()` in `apps/web/src/engine/rtc.ts` adds a configured TURN relay for a public host and
  keeps a LAN classroom host-only; tests cover both.
- The gateway token route has HMAC-SHA256 claim tests and a teacher/read-only/student-camera gate.
- LiveKit 1.9.0 started from this config; the gateway returned a real token against it.
- `apps/web/src/engine/sfu.ts` joins LiveKit, publishes local tracks and falls back to the mesh.

## What is not verified

- coturn was not run; no browser joined LiveKit; no simulcast/quality measurement.
- The 100-student load/fault test is still missing. Do not claim 100+ camera support from this
  directory alone.

## Run (on a host with public IP and open UDP ports)

```bash
cd deploy/media
TURN_USER=vclass TURN_PASSWORD='change-me' sudo -E docker compose up -d
```

Point the gateway at it:

```bash
export VCLASS_LIVEKIT_URL=ws://media.example.com:7880
export VCLASS_LIVEKIT_KEY=devkey
export VCLASS_LIVEKIT_SECRET=secret
```

For the browser TURN path, build the web app with:

```bash
VITE_TURN_URL='turn:media.example.com:3478?transport=udp,turns:media.example.com:5349?transport=tcp' \
VITE_TURN_USERNAME=vclass \
VITE_TURN_CREDENTIAL='change-me' \
npm run build
```

Use short-lived TURN credentials in production; a static credential in a `VITE_*` variable is visible
to every browser.
