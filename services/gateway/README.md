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
go run . --listen :8080 --upstream http://127.0.0.1:7777 \
  --data "$HOME/.vclass-gateway"
```

`--data` (or `VCLASS_GATEWAY_DATA`) is optional; without it the quiz/exam API and class feed keep their
old in-memory behaviour. With it the gateway loads `assessment.json`, `feed.json` and `feed-files/` at
startup and writes a snapshot after every publish, answer, close, post and upload. The directory is
created with owner-only permissions.

Open `https://your-host:8080/?token=teacher-1` as the teacher. The token is stored in that tab and every
teacher request is mapped to the Rust server's token. A second teacher opens the same URL with
`teacher-2`; both publish to the same room with the gateway's single publisher id, so the last snapshot
wins (there is no CRDT merge yet). The share panel creates the student link with the gateway origin.

For TLS either pass `--cert cert.pem --key key.pem`, or put Caddy/nginx in front. Camera and microphone
capture require HTTPS (except on localhost).

## Scale out with shards

One Rust server is a single-teacher desktop process, not a 100,000-teacher server. Run one Rust process per
group of rooms and give each process a short shard prefix:

```bash
VCLASS_TOKEN='shard-a-secret' VCLASS_ROOM_PREFIX='a' \
  ./target/release/vclass-server --root apps/web/dist --host 127.0.0.1 --port 7801 --no-open
VCLASS_TOKEN='shard-b-secret' VCLASS_ROOM_PREFIX='b' \
  ./target/release/vclass-server --root apps/web/dist --host 127.0.0.1 --port 7802 --no-open
```

The server then creates rooms like `s_a_<16 hex>`, and a student's share link carries the room in the
query. The Go gateway routes a request by the teacher token first, then by the `s_<shard>_` room prefix,
so no global share-id registry is needed:

```json
{
  "shards": [
    { "id": "a", "upstream": "http://127.0.0.1:7801", "token": "shard-a-secret" },
    { "id": "b", "upstream": "http://127.0.0.1:7802", "token": "shard-b-secret" }
  ],
  "teachers": {
    "teacher-a-token": "a",
    "teacher-b-token": "b"
  }
}
```

```bash
cd services/gateway
go run . --listen :8080 --routes /etc/vclass/routes.json --cert cert.pem --key key.pem
```

Each shard owns its own SQLite classroom file, share list and SSE relay. Add shards for capacity; the
gateway is stateless for routing, but quiz/feed snapshots are local to one gateway, so use sticky sessions
for those endpoints before running several gateway replicas. This scales the board, audio relay and quiz
control plane; it does not by itself scale camera video (see the limits below).

## What it protects

- `/api/commands`, `/api/sessions`, `/api/system`, `/api/ai`, share create/revoke and the class-feed
  teacher routes require a gateway teacher token. The Rust server sees a loopback request through the proxy, so the gateway must enforce this
  itself. `/api/share/{id}/close` stays public: it is a student closing their own viewer.
- Students keep using the Rust share ticket; the gateway does not replace it. `/api/classroom/*/stream`,
  share info/open and the public quiz read are open by design.
- Relay state/audio/RTC still carry the Rust token or the student ticket; the gateway injects the Rust
  token only after its own teacher check.

## The class book (saved lessons)

One saved classroom per room, so a lesson written on a laptop opens on the classroom PC (ADR-131):

| Method | Path | Who |
|---|---|---|
| `PUT` / `POST` | `/api/gateway/store/{room}` | teacher |
| `GET` | `/api/gateway/store/{room}` | teacher |
| `DELETE` | `/api/gateway/store/{room}` | teacher |

The body is the document the Lesson menu writes to a file — `{app:'v-class', version:1, exportedAt,
sessions[]}` — and anything else is a 400. A book is capped at 8 MB, kept at `<data>/store/<room>.json`
when `--data` is set (atomic write, 0o600), and read back untouched so the browser's `importSessions` stays
the only validator. A room with no book answers 404. A student never reads this route: the room's share
ticket is not enough. It is a deliberate save and fetch, not a live sync — the last save wins and the copy
is one file per room on one gateway's disk, so it is not a fleet store.

## Quiz/exam API

The assessment service lives beside the proxy:

| Method | Path | Who |
|---|---|---|
| `POST` | `/api/gateway/assessment/{room}` | teacher |
| `GET` | `/api/gateway/assessment/{room}` | student (answers omitted) |
| `POST` | `/api/gateway/assessment/{room}/answer` | student |
| `GET` | `/api/gateway/assessment/{room}/results` | teacher |
| `DELETE` | `/api/gateway/assessment/{room}` | teacher |

It keeps one active paper per room (at most 4096 rooms) and at most 2000 answers per room. It is in
memory by default and survives a restart when the gateway runs with `--data`; the snapshot is one
directory for the whole gateway, not a shared multi-replica store. An `exam` paper requires `camera: true` on each answer; that flag is client-asserted,
not proof that a camera was on. The teacher panel polls the results every three seconds; the student card appears
when a paper is published.

## The class register (attendance)

A per-room roll that survives a restart with `--data` (`services/gateway/attendance.go`):

| Method | Path | Who |
|---|---|---|
| `POST` | `/api/gateway/attendance/{room}` | teacher (open the roll) |
| `DELETE` | `/api/gateway/attendance/{room}` | teacher (close it) |
| `POST` | `/api/gateway/attendance/{room}/present` | student (put a name on the roll) |
| `POST` | `/api/gateway/attendance/{room}/mark` | teacher (set present/absent, add a name) |
| `GET` | `/api/gateway/attendance/{room}` | teacher (the roll, with names) |
| `GET` | `/api/gateway/attendance/{room}/status` | anyone (`{open, openedAt, present}`, no names) |
| `GET` | `/api/gateway/attendance/{room}/csv` | teacher (download) |

Names are whitespace-collapsed and capped at 64 bytes; a check-in needs the roll to be open (`409`
otherwise) and a repeated name updates `lastAt` instead of adding a row. Only `status` is public: a
student must be able to see that the roll is open, not who is on it. `mark` is how the teacher corrects
a name or records a student who never checked in — that is why `firstAt` can be `0` for an absent row.
At most 4096 rooms and 200 names per room; the snapshot is `attendance.json` in the `--data` directory.

A name is self-declared and the room link is the only credential, so this is a roll call, not identity
or proctoring. Two students can type the same name, and anyone who knows the room can check in while
the roll is open.

## Homework (assignments)

A per-room homework book (`services/gateway/assignments.go`), snapshot to `assignments.json` with `--data`:

| Method | Path | Who |
|---|---|---|
| `POST` | `/api/gateway/assignments/{room}` | teacher (set work) |
| `GET` | `/api/gateway/assignments/{room}` | teacher (every assignment with its answers) |
| `DELETE` | `/api/gateway/assignments/{room}/{id}` | teacher (close it) |
| `GET` | `/api/gateway/assignments/{room}/open` | anyone (what is set; no names, no text) |
| `POST` | `/api/gateway/assignments/{room}/{id}/submit` | student (`{name, text}`) |
| `POST` | `/api/gateway/assignments/{room}/{id}/check` | teacher (`{name, checked}` — a paper was read) |
| `GET` | `/api/gateway/assignments/{room}/{id}/csv` | teacher (download) |

A title is required and capped at 120 characters, instructions at 2000, an answer at 4000; at most 4096
rooms, 200 assignments per room and 200 answers per assignment. A second answer from the same name
replaces the first (so a student can correct a typo) and clears its "read" tick. An answer is refused
with `409` when the assignment is closed or its `dueAt` has passed, and both cases leave it off the
student sheet. `open` carries the answer *count* only.

There is no score anywhere in this file on purpose. The name is self-declared and the room link is the
credential, so a mark here would look like an assessment the gateway cannot support. `check` records
that the teacher read a paper; the CSV is what a teacher keeps.

## Class feed, links and exam-paper photos

The gateway also owns a per-room notice board and a private student inbox (`services/gateway/feed.go`):

| Method | Path | Who |
|---|---|---|
| `POST` | `/api/gateway/room/{room}/feed` | teacher (message or link) |
| `GET` | `/api/gateway/room/{room}/feed` | student (teacher posts only) |
| `POST` | `/api/gateway/room/{room}/inbox` | student (private message or link) |
| `GET` | `/api/gateway/room/{room}/inbox` | teacher (private inbox) |
| `POST` | `/api/gateway/room/{room}/upload` | teacher (public) or student (private) |
| `GET` | `/api/gateway/room/{room}/file/{id}` | public file, or teacher for a private file |

Teacher posts are visible to the whole room. Student messages, links and exam-paper photos are private:
the inbox and a private file require the teacher token. Files are allow-listed to PDF, PNG, JPEG and WebP
by magic bytes; one file is at most 5 MB, a room holds at most 100 files / 64 MB and 200 posts, the whole service
holds at most 256 MB of files and 4096 room feeds. Files are served with `X-Content-Type-Options: nosniff`,
`Content-Security-Policy: default-src 'none'`, `Cache-Control: no-store`, and PDFs are an attachment.

The feed is link-scoped. With `--data` its metadata and file blobs are snapshotted to `feed.json` and
`feed-files/` and survive a restart; without it they are cleared. There is no per-student identity, no
virus scan, no image re-encode, and the snapshot is local to one gateway. Treat it as a classroom notice
board and submission tray, not a gradebook or an evidence store.

## SFU token (optional media tier)

When `VCLASS_LIVEKIT_URL`, `VCLASS_LIVEKIT_KEY` and `VCLASS_LIVEKIT_SECRET` are set, the gateway mints a
short-lived LiveKit JWT:

| Method | Path | Who |
|---|---|---|
| `GET` | `/api/gateway/sfu/token?room={room}&identity={id}` | teacher or student |

A read-only student token gets `canPublish: false`. A teacher token gets `canPublish: true` and
`roomAdmin: true`. A student that joins with its camera/mic adds `publish=1`; that grants `canPublish`
without `roomAdmin` (the same self-declared student capability the mesh already has). If the three
variables are unset the route returns `503`. `deploy/media/` has a coturn + LiveKit compose file.
`apps/web/src/engine/sfu.ts` uses this route and falls back to the mesh when it is unavailable; a
100-student load test has not run.

## Honest limits

- **No production TURN/SFU tier.** Internet WebRTC uses a free STUN server for discovery, and a public
  build can add TURN through `VITE_TURN_*`; `deploy/media/` has configs, and LiveKit/token smoke tests ran,
  but coturn and a browser join were not exercised and no 100-student load test exists. Symmetric NAT can
  still fail without a deployed TURN.
- **The gateway is stateless for routing; quiz/feed snapshots are local.** Without `--data` they are in
  memory. With `--data` they survive a restart on that gateway, but another replica does not see them. Use
  sticky sessions or move the stores to Redis/Postgres/object storage before running several replicas.
  Board, share and classroom routes already route by token/room prefix and can use any replica.
- **A shard is still a single Rust process.** The relay caps are `VCLASS_MAX_ROOMS` (default 4096) and
  `VCLASS_MAX_VIEWERS` per room (default 1000). Run more shards for more simultaneous rooms; the gateway
  does not share a room across shards.
- **100,000 teachers and 1,000,000 students is a fleet target, not one binary.** It needs many shards and,
  for camera video, an SFU/TURN tier. The current browser mesh is suitable for a small class, not a
  thousand-camera call.
- **Co-teacher media is one presenter.** Several teachers can write and publish a quiz, but only one
  should start the camera/student-media link at a time; two teacher windows answering the same student
  offer would race.
- **The quiz answer endpoint is link-scoped, not identity-scoped.** Anyone with the room name can submit;
  names are self-declared. It is a classroom tool, not an exam proctoring system.
