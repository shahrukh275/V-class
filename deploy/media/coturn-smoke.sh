#!/usr/bin/env bash
# Loopback TURN smoke test.
#
# Starts coturn with `--use-auth-secret`, mints the same `<expiry>:<name>` + HMAC-SHA1 credential
# that services/gateway/turn.go gives the browser, and relays UDP between two local clients. This
# proves the credential format and the relay path on one machine; it does not prove a public NAT
# traversal or a 100-student load.
set -euo pipefail

PORT="${TURN_PORT:-3478}"
SECRET="${TURN_SECRET:-vclass-smoke-secret}"
NAME="smoke"
LOG="$(mktemp -t vclass-turn.XXXXXX.log)"
PIDFILE="$(mktemp -u -t vclass-turn.XXXXXX.pid)"

command -v turnserver >/dev/null || { echo "turnserver is required (apt-get install coturn)" >&2; exit 2; }
command -v turnutils_uclient >/dev/null || { echo "turnutils_uclient is required" >&2; exit 2; }
command -v openssl >/dev/null || { echo "openssl is required" >&2; exit 2; }

cleanup() {
  if [ -f "$PIDFILE" ]; then kill "$(cat "$PIDFILE")" 2>/dev/null || true; fi
  rm -f "$PIDFILE"
}
trap cleanup EXIT

turnserver -n --pidfile="$PIDFILE" --log-file=stdout \
  --listening-ip=127.0.0.1 --relay-ip=127.0.0.1 --listening-port="$PORT" \
  --min-port=49160 --max-port=49200 \
  --use-auth-secret --static-auth-secret="$SECRET" --realm=vclass.test \
  --fingerprint --no-tls --no-dtls --no-cli \
  --allow-loopback-peers --no-multicast-peers >"$LOG" 2>&1 &
for _ in $(seq 1 30); do
  if grep -q 'Total General servers' "$LOG" 2>/dev/null; then break; fi
  sleep 0.2
done

EXPIRY=$(( $(date +%s) + 3600 ))
USERNAME="$EXPIRY:$NAME"
CREDENTIAL="$(printf %s "$USERNAME" | openssl dgst -sha1 -hmac "$SECRET" -binary | base64)"

OUT="$(turnutils_uclient -v -y -u "$USERNAME" -w "$CREDENTIAL" -p "$PORT" -n 5 -m 1 127.0.0.1 2>&1)"
printf '%s\n' "$OUT" | grep -q 'success' || { echo "$OUT" | tail -30; echo "TURN allocation failed" >&2; exit 1; }
printf '%s\n' "$OUT" | grep -qi 'total lost packets 0' || { echo "$OUT" | tail -30; echo "TURN relay lost packets" >&2; exit 1; }
printf '%s\n' "$OUT" | grep -Eq 'tot_send_msgs=[1-9][0-9]*' || { echo "$OUT" | tail -30; echo "TURN relay sent nothing" >&2; exit 1; }
echo "coturn loopback relay: credentials accepted, packets relayed, 0 lost"
