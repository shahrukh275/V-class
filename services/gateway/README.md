# V-Class online gateway (Go)

The gateway puts the Rust classroom server on the internet. It is the distributed edge in the language
allocation: Go handles the public listener, teacher-token mapping and the live quiz/exam API; Rust keeps
the classroom file, share tickets and local relay; the browser keeps the UI and WebRTC.

## Run it

Start the classroom server on loopback (it must not be exposed directly):

```bash
VCLASS_TOKEN='change-me' ./target/release/vclass-server \
  --root apps/web/dist --host 127.0.0.1 --port 7777 --no-open
```

Start the gateway with one or more teacher tokens:

```bash
cd services/gateway
VCLASS_TOKEN='change-me' \
VCLASS_GATEWAY_TEACHERS='teacher-1,teacher-2' \
go run . --listen :8080 --upstream http://127.0.0.1:7777
```

Open `https://your-host:8080/?token=teacher-1` as the teacher. The token is stored in that tab and every
teacher request is mapped to the Rust server's token. A second teacher opens the same URL with
`teacher-2`; both publish to the same room with the gateway's single publisher id, so the last snapshot
wins (there is no CRDT merge yet). The share panel creates the student link with the gateway origin.

For TLS either pass `--cert cert.pem --key key.pem`, or put Caddy/nginx in front. Camera and microphone
capture require HTTPS (except on localhost).

## What it protects

- `/api/commands`, `/api/sessions`, `/api/system`, `/api/ai` and share create/revoke require a gateway
  teacher token. The Rust server sees a loopback request through the proxy, so the gateway must enforce this
  itself. `/api/share/{id}/close` stays public: it is a student closing their own viewer.
- Students keep using the Rust share ticket; the gateway does not replace it. `/api/classroom/*/stream`,
  share info/open and the public quiz read are open by design.
- Relay state/audio/RTC still carry the Rust token or the student ticket; the gateway injects the Rust
  token only after its own teacher check.

## Quiz/exam API

The in-memory assessment service lives beside the proxy:

| Method | Path | Who |
|---|---|---|
| `POST` | `/api/gateway/assessment/{room}` | teacher |
| `GET` | `/api/gateway/assessment/{room}` | student (answers omitted) |
| `POST` | `/api/gateway/assessment/{room}/answer` | student |
| `GET` | `/api/gateway/assessment/{room}/results` | teacher |
| `DELETE` | `/api/gateway/assessment/{room}` | teacher |

It keeps one active paper per room (at most 64 rooms) and at most 500 answers, and it is cleared on restart. The teacher
panel polls the results every three seconds; the student card appears when a paper is published.

## Honest limits

- **No TURN server.** Internet WebRTC uses a free STUN server for discovery; symmetric NAT or a strict
  firewall still needs a self-hosted TURN (coturn) or an SFU. Without it, media may fail even though the
  board and quiz work.
- **The gateway is a single process.** Sessions and quizzes are in memory; use a load balancer with
  sticky sessions, or add a shared store, before running several replicas.
- **Co-teacher media is one presenter.** Several teachers can write and publish a quiz, but only one
  should start the camera/student-media link at a time; two teacher windows answering the same student
  offer would race.
- **The quiz answer endpoint is link-scoped, not identity-scoped.** Anyone with the room name can submit;
  names are self-declared. It is a classroom tool, not an exam proctoring system.
