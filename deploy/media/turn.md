# TURN on your own VPS (coturn + short-lived credentials)

This is the piece that makes a classroom work over the public internet when a student sits behind a
strict NAT or a school firewall. Without it, WebRTC only works when both sides can reach each other
directly (a LAN, or two friendly NATs).

The gateway mints **short-lived credentials** (`GET /api/gateway/turn`, RFC 5766 REST): the shared secret
never leaves the server and a leaked credential expires in an hour. A static credential baked into the
web build is visible to every student and never expires — do not use it.

## 1. Open the ports

| port | protocol | why |
|---|---|---|
| 3478 | UDP + TCP | STUN/TURN |
| 5349 | TCP + UDP | TURN over TLS (needed when a firewall allows only 443-like traffic) |
| 49152–65535 | UDP | the relay range; a small VPS may narrow it to 49160–49200 |

## 2. Run coturn

```bash
cd deploy/media
TURN_SECRET="$(openssl rand -hex 32)" \
TURN_REALM="class.example.com" \
TURN_EXTERNAL_IP="203.0.113.10" \
sudo -E docker compose --profile turn up -d coturn
```

The secret you pass here is the same `VCLASS_TURN_SECRET` the gateway needs. Put it in a file only root
can read (`chmod 600`), not in a shell history.

TLS on 5349 needs a certificate; without one, browsers still use 3478 over UDP, which is enough for most
homes and blocked by the strictest school firewalls.

## 3. Point the gateway at it

```bash
export VCLASS_TURN_URLS='turn:class.example.com:3478?transport=udp,turn:class.example.com:3478?transport=tcp'
export VCLASS_TURN_SECRET='<the same secret>'
export VCLASS_TURN_TTL=3600
```

A student page calls `/api/gateway/turn` after the share ticket check and adds the reply to its
`RTCPeerConnection`. On a LAN host the browser never asks: host candidates are all that is needed.

## 4. Verify, do not assume

```bash
# a credential must be short-lived and different every time
curl -s -H "x-vclass-teacher: $TEACHER_TOKEN" http://127.0.0.1:8080/api/gateway/turn | jq
# an unauthenticated call must be refused
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/gateway/turn   # 401
```

Then open the student view on a phone **on mobile data** (not the same Wi-Fi) and confirm the teacher's
voice and camera arrive. That single test is the acceptance criterion; the unit tests only prove the
HMAC and the 401.

## What is still not done

- No measured 100-student load test; see `docs/03-architecture/language-and-stack-matrix.md`.
- coturn was run on loopback (`deploy/media/coturn-smoke.sh`, 20/20 packets, 0 lost), but not on a public
  IP with UDP ingress; a strict NAT and a real phone are still unmeasured.
- The LiveKit SFU path (`deploy/media/docker-compose.yml`, `/api/gateway/sfu/token`) is separate: TURN
  relays a mesh, LiveKit replaces it. Use TURN first; move to the SFU when the mesh stops scaling.
