#!/bin/bash
# Builds the songbook image from this checkout and starts the container on Unraid.
# Safe to run again: it rebuilds the image and replaces only the container named "songbook".
# It never changes anything inside the Obsidian vault.
#
#   bash unraid/install.sh
#
# Override with SONGS_DIR, CONFIG_DIR or PORT in the environment if your paths differ.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
SONGS="${SONGS_DIR:-/mnt/user/appdata/obsidian/Obsidian Vault/Guitar Chords}"
CONFIG="${CONFIG_DIR:-/mnt/user/appdata/songbook}"
PORT="${PORT:-8085}"
TEMPLATES="${TEMPLATE_DIR:-/boot/config/plugins/dockerMan/templates-user}"
NAME=songbook
IMAGE=songbook:latest

say()  { printf '\n== %s\n' "$*"; }
stop() { printf '\nRESULT: STOPPED. %s\nNothing else was changed.\n' "$*"; exit 1; }

# ---- checks first, before anything is changed ----
command -v docker >/dev/null 2>&1 || stop "Docker is not available here."
docker info >/dev/null 2>&1 || stop "The Docker service is not running."
[ -f "$HERE/Dockerfile" ] || stop "Run this from a checkout of the songbook repository."
[ -d "$SONGS" ] || stop "The songs folder was not found: $SONGS"
other="$(docker ps -a --format '{{.Names}} {{.Ports}}' | grep -v "^$NAME " | grep ":$PORT->" || true)"
[ -z "$other" ] || stop "Port $PORT is already used by another container: ${other%% *}"
if ! docker ps --format '{{.Names}}' | grep -qx "$NAME"; then
  if command -v ss >/dev/null 2>&1 && ss -ltnH "sport = :$PORT" 2>/dev/null | grep -q .; then
    stop "Port $PORT is already in use on this server."
  fi
fi

say "Settings folder: $CONFIG"
mkdir -p "$CONFIG"
chown 99:100 "$CONFIG"

say "Building the image"
docker build -t "$IMAGE" "$HERE"

say "Checking the songs folder as the container's user"
writable=yes
docker run --rm --user 99:100 -v "$SONGS:/songs" "$IMAGE" sh -c 'test -w /songs' || writable=no
count="$(find "$SONGS" -name '*.md' -not -name '.*' -not -name '_*' | wc -l)"
echo "notes found: $count, writable by nobody:users: $writable"

say "Starting the container"
docker rm -f "$NAME" >/dev/null 2>&1 || true
tz="$(readlink -f /etc/localtime 2>/dev/null | sed -n 's|.*/zoneinfo/||p' || true)"
docker run -d --name "$NAME" --restart unless-stopped --user 99:100 \
  ${tz:+-e TZ="$tz"} \
  -p "$PORT:8080" \
  -v "$SONGS:/songs" \
  -v "$CONFIG:/config" \
  --label net.unraid.docker.managed=dockerman \
  --label "net.unraid.docker.webui=http://[IP]:[PORT:8080]/" \
  "$IMAGE" >/dev/null

# Lets the Docker tab edit the container like any other.
if [ -d "$TEMPLATES" ]; then
  sed "s|>8085</Config>|>$PORT</Config>|" "$HERE/unraid/my-songbook.xml" > "$TEMPLATES/my-songbook.xml"
  echo "template saved to $TEMPLATES/my-songbook.xml"
fi

say "Waiting for it to answer"
health=""
for _ in $(seq 1 30); do
  health="$(docker exec "$NAME" node -e "fetch('http://127.0.0.1:8080/api/health').then(r => r.text()).then(t => console.log(t))" 2>/dev/null || true)"
  [ -n "$health" ] && break
  sleep 1
done
docker logs --tail 5 "$NAME" 2>&1 | sed 's/^/log: /'

ip="$(ip route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' || true)"
url="http://${ip:-SERVER}:$PORT"
case "$health" in
  *'"ok":true'*) printf '\nRESULT: OK. Songs found: %s. Open %s\n' "$(echo "$health" | sed -n 's/.*"songs":\([0-9]*\).*/\1/p')" "$url"
                 [ ! -d "$TEMPLATES" ] || grep -qs "^$NAME\b" /var/lib/docker/unraid-autostart || echo "Turn on Autostart for $NAME in the Docker tab so it starts after a reboot." ;;
  "")            printf '\nRESULT: PROBLEM. The container did not answer. See the log lines above.\n'; exit 1 ;;
  *)             printf '\nRESULT: RUNNING WITH A PROBLEM. %s\n' "$health"
                 [ "$writable" = yes ] || printf 'The songs folder is not writable by nobody:users. To fix:\n  chown -R 99:100 "%s"\n' "$SONGS"
                 printf 'Open %s to see it.\n' "$url" ;;
esac
