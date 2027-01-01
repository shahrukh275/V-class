# The classroom on one VPS

A school (or you, for several schools) runs the whole classroom on one machine. Everything in this
folder is free software: the only recurring cost is the VPS itself, plus whatever domain you use.

```
browser / phone ──TLS──> Caddy ──> gateway (Go) ──> shard (Rust + web bundle + SymPy)
                                     │                  │
                                     └── mints TURN credentials ──> coturn (UDP relay)
                                     └── mints LiveKit tokens   ──> LiveKit (optional profile)
```

## First install

On Ubuntu 22.04/24.04 or Debian 12, as root (or with `sudo`):

```bash
git clone <this repo> /opt/vclass && cd /opt/vclass/deploy/vps
./install.sh
```

The first run writes `.env` with fresh secrets and stops, telling you to set `DOMAIN`. Point the
domain's DNS `A` record at the machine, then run `./install.sh` again. It builds the images (10–25
minutes the first time: `npm ci` and a release `cargo build`), starts the stack, and prints the health
answer.

Then issue the first licence:

```bash
node ../../scripts/issue-license.mjs issue --name "My School" --days 30 --routes ./routes.json
```

Give that token to the teacher. They open `https://<domain>/`, choose শিক্ষক · teacher, and paste it —
or, from the Android app, paste the school address and the same token once.

## Ports the provider firewall must allow

| Port | Why |
|---|---|
| tcp 80, 443 | the classroom and the TLS certificate |
| tcp+udp 3478 | TURN (media for strict NATs) |
| udp 49160-49200 | TURN relay range |
| tcp 7881, udp 7882 | LiveKit, only when the `sfu` profile runs |

## Files that matter

| File | What it is | Back it up |
|---|---|---|
| `.env` | secrets: `TURN_SECRET`, `SHARD_TOKEN` | yes, secret |
| `routes.json` | shard map + **the licence ledger** (`licences`) | yes |
| `data/shard/class.sqlite` | saved classes, boards, share definitions | yes |
| `data/gateway/` | quizzes, class feed, private uploads (`feed-files/`) | yes |

```bash
# a nightly copy, kept outside the compose folder
tar czf /root/vclass-$(date +%F).tgz .env routes.json data/
```

Restoring is the same three files back in place, then `docker compose up -d`. The gateway re-reads
`routes.json` every few seconds, so a renewal or a new licence needs no restart.

## Monthly money, by hand

```bash
node ../../scripts/issue-license.mjs list                      --routes ./routes.json
node ../../scripts/issue-license.mjs renew --name "My School" --days 30 --routes ./routes.json
```

When a licence runs out the teacher's own screens answer **403 `licence_expired`** with the last valid
day, in Bangla and English. Students keep the boards they already have; a new class needs a live
licence. There is no payment integration and no auto-renew: the operator takes the money and runs one
command.

## A second shard (only if one machine is not enough)

One shard is one Rust process: `MAX_ROOMS` and `MAX_VIEWERS` in `.env` cap it. For more classrooms add
another `shard` service with `VCLASS_ROOM_PREFIX=b`, a second `data/shard-b` volume, and a second row in
`routes.json`'s `shards`. The gateway routes a student by the room prefix (`s_b_…`), so nothing else
changes. Do **not** raise a single process to a market-size number.

## Optional SFU

```bash
docker compose --profile sfu up -d
# and set LIVEKIT_URL/LIVEKIT_KEY/LIVEKIT_SECRET in .env, then docker compose up -d gateway shard
```

Without it, browsers use the mesh and the classroom still works on a LAN and on ordinary home NATs.
The activity list says "through the SFU" only when the join really happened there.

## What has been measured, and what has not

Measured in the development container (2026-12-29): both images build; the shard container serves the
bundle and starts the SymPy sidecar; the gateway container answers `/api/gateway/health`, serves the
page, answers 200 for a live licence and 401 without a token; a live licence after its date answers 403
`licence_expired`; `renew` returns it to 200 with no restart; a minted TURN credential matches an
independently computed `base64(HMAC-SHA1(secret, "<expiry>:vclass"))`.

**Not measured:** a real Let's Encrypt certificate, a real coturn relay on a public address, LiveKit on
a public address, and any load test with 100 students. Those need the VPS. Do not promise 100+
students until that run exists.

## Retention: one cron line per shard

A recording has an age as well as a size. The 4 GB room cap only drops the oldest when a room fills, so a
school that records every lesson can fill a disk without ever crossing a line. Put the sweep on a daily
cron, one per shard container, with the shard's teacher token:

```cron
# 03:20 every night: recordings older than 30 days go, blob and row
20 3 * * *  docker compose exec -T shard sh -c 'curl -sf -X POST -H "x-vclass-token: $VCLASS_TOKEN" "http://127.0.0.1:7791/api/metrics/sweep?days=30"' >> /var/log/vclass-sweep.log 2>&1
```

The call answers `{"ok":true,"days":30,"swept":N}`; a window outside 1..3650 days is a 400. Nothing else is
touched — the board, the quiz, the register and the feed are not housekeeping targets. Watch
`GET /api/metrics` for `worstRoomPercent` and `bytes` before and after a term.
