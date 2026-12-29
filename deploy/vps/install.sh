#!/usr/bin/env bash
# One command to put the classroom on a VPS. Ubuntu 22.04/24.04 or Debian 12, root or sudo.
# Free software only; the machine is the only cost.
set -euo pipefail

cd "$(dirname "$0")"
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n%s\n' "$*" >&2; exit 1; }

say "1/6  checking docker"
if ! command -v docker >/dev/null 2>&1; then
  say "installing docker from the official repository"
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc \
    || curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/${ID} ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
docker compose version >/dev/null 2>&1 || die "docker compose plugin is missing"
command -v node >/dev/null 2>&1 || say "note: node is not installed; the licence CLI (scripts/issue-license.mjs) needs it"

say "2/6  environment"
if [ ! -f .env ]; then
  cp .env.example .env
  secret() { openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
  turn_secret=$(secret)
  shard_token=$(secret)
  public_ip=$(curl -fsS https://api.ipify.org 2>/dev/null || true)
  sed -i "s|^TURN_SECRET=.*|TURN_SECRET=${turn_secret}|" .env
  sed -i "s|^SHARD_TOKEN=.*|SHARD_TOKEN=${shard_token}|" .env
  [ -n "$public_ip" ] && sed -i "s|^VPS_IP=.*|VPS_IP=${public_ip}|" .env
  chmod 600 .env
  say "   created .env with fresh secrets"
  die "set DOMAIN in .env to this server's name, point its DNS A record here, then run ./install.sh again"
fi

set -a; . ./.env; set +a
[ "${DOMAIN}" != "class.example.com" ] || die "DOMAIN is still the example value in .env"
[ -n "${SHARD_TOKEN}" ] && [ "${SHARD_TOKEN}" != "replace-with-openssl-rand-hex-32" ] || die "SHARD_TOKEN is unset in .env"
[ -n "${TURN_SECRET}" ] && [ "${TURN_SECRET}" != "replace-with-openssl-rand-hex-32" ] || die "TURN_SECRET is unset in .env"
[ -n "${VPS_IP}" ] || die "VPS_IP is unset in .env"

say "3/6  routes file"
mkdir -p data/gateway data/shard
# the gateway image runs as an unprivileged user (65532) and must be able to write its snapshots
chown -R 65532:65532 data/gateway 2>/dev/null || say "   note: could not chown data/gateway; run install.sh as root"
if [ ! -f routes.json ]; then
  sed "s|\"the value of SHARD_TOKEN in .env\"|\"${SHARD_TOKEN}\"|" routes.example.json > routes.json
  chmod 600 routes.json
  say "   wrote routes.json (no teacher licences yet)"
fi

say "4/6  firewall reminder"
cat <<'EOF'
   open these on the provider firewall and on the host:
     tcp 80, 443            web and TLS
     tcp+udp 3478           TURN
     udp 49160-49200        TURN relay range
     tcp 7881, udp 7882     LiveKit (only with --profile sfu)
   ufw example:
     ufw allow 80,443/tcp && ufw allow 3478 && ufw allow 3478/udp
     ufw allow 49160:49200/udp && ufw allow 7881/tcp && ufw allow 7882/udp
EOF

say "5/6  build and start (first build takes 10-25 minutes: npm ci + cargo build)"
docker compose up -d --build

say "6/6  health"
for _ in $(seq 1 30); do
  if curl -fsS "https://${DOMAIN}/api/gateway/health" >/dev/null 2>&1; then break; fi
  sleep 5
done
curl -fsS "https://${DOMAIN}/api/gateway/health" || true
cat <<EOF

Done. Next:
  1. issue the first teacher licence (30 days):
       node ../../scripts/issue-license.mjs issue --name "My School" --days 30 --routes ./routes.json
  2. open https://${DOMAIN}/ , choose শিক্ষক · teacher, paste the token
  3. students open the share link (or scan its QR) from the share panel
  4. monthly: node ../../scripts/issue-license.mjs renew --name "My School" --days 30 --routes ./routes.json

The classroom keeps working with no internet beyond this server. See README.md for backups,
a second shard, and the load test that has not been run yet.
EOF
