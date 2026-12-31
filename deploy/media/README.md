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
- coturn ran on loopback: `coturn-smoke.sh` minted the gateway's HMAC credential, the allocation succeeded
  and 20/20 UDP packets were relayed with 0 lost.

## What is not verified

- No public coturn, no browser LiveKit join, no simulcast/quality measurement.
- The 100-student load/fault test is still missing. Do not claim 100+ camera support from this
  directory alone.

## Run (on a host with public IP and open UDP ports)

TURN with short-lived credentials is documented step by step in [`turn.md`](turn.md): coturn uses
`--use-auth-secret`, the gateway mints `<expiry>:<name>` + HMAC at `GET /api/gateway/turn`, and the browser
asks for it (a LAN classroom never does). Never bake a static TURN password into the web build.

```bash
cd deploy/media
TURN_SECRET="$(openssl rand -hex 32)" TURN_REALM=class.example.com \
  sudo -E docker compose up -d livekit turn
```

Point the gateway at it:

```bash
export VCLASS_LIVEKIT_URL=ws://media.example.com:7880
export VCLASS_LIVEKIT_KEY=devkey
export VCLASS_LIVEKIT_SECRET=secret
```

The browser gets TURN from the gateway:

```bash
export VCLASS_TURN_URLS='turn:media.example.com:3478?transport=udp,turn:media.example.com:3478?transport=tcp'
export VCLASS_TURN_SECRET='<the coturn static-auth-secret>'
```

`VITE_TURN_*` still exists as a fallback, but a static credential in a `VITE_*` variable is visible to
every browser and never expires; use it only for a throwaway test.
