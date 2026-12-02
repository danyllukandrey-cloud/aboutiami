#!/usr/bin/env bash
# Deploys compose.prod.yaml to a Docker host with a Windows OpenSSH server.
# The source is packed here and the images are built on the host itself,
# so this machine needs no Docker. Needs deploy/remote.env and .env.prod.
#
#   bash scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f deploy/remote.env ] || { echo "deploy/remote.env is missing (see deploy/remote.env.example)"; exit 1; }
[ -f .env.prod ] || { echo ".env.prod is missing (see .env.prod.example)"; exit 1; }
# shellcheck disable=SC1091
source deploy/remote.env

SSH_KEY="${SSH_KEY/#\~/$HOME}"
SSH_OPTS=(-i "$SSH_KEY" -o BatchMode=yes -o ConnectTimeout=10)
TARGET="$REMOTE_USER@$REMOTE_HOST"
COMPOSE="docker compose -f compose.prod.yaml --env-file .env.prod"
SRC="$REMOTE_DIR\\src"
# Docker on the host runs with its own config: the default credential helper
# needs an interactive desktop login, which an SSH session does not have.
DOCKER_DIR="%USERPROFILE%\\$REMOTE_DIR\\docker-config"
DOCKER_ENV="set DOCKER_CONFIG=$DOCKER_DIR&& set PATH=$DOCKER_DIR;%PATH%&&"

step() { printf '\n==> %s\n' "$*"; }
remote() { ssh "${SSH_OPTS[@]}" "$TARGET" "$1"; }
rdocker() { remote "$DOCKER_ENV $1"; }

step "Checking Docker on $REMOTE_HOST"
remote "docker info --format {{.ServerVersion}}"

step "Packing the source"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
# Tracked and untracked files, minus everything git ignores (.env*, node_modules, .next).
git ls-files -z --cached --others --exclude-standard | tar --null -T - -czf "$WORK/src.tar.gz"
du -h "$WORK/src.tar.gz" | cut -f1

step "Copying to $TARGET:$REMOTE_DIR"
remote "if not exist $REMOTE_DIR\\backups mkdir $REMOTE_DIR\\backups"
remote "if not exist $REMOTE_DIR\\docker-config mkdir $REMOTE_DIR\\docker-config"
scp "${SSH_OPTS[@]}" deploy/docker-config/* "$TARGET:$REMOTE_DIR/docker-config/"
remote "if exist $SRC rmdir /s /q $SRC"
remote "mkdir $SRC"
scp "${SSH_OPTS[@]}" "$WORK/src.tar.gz" "$TARGET:$REMOTE_DIR/src/"
scp "${SSH_OPTS[@]}" compose.prod.yaml .env.prod "$TARGET:$REMOTE_DIR/"
remote "cd $SRC && tar -xzf src.tar.gz && del src.tar.gz"

step "Building images on $REMOTE_HOST"
rdocker "docker build --target runner -t aboutiami:latest $SRC"
rdocker "docker build --target tools -t aboutiami-tools:latest $SRC"

step "Backing up the database (skipped on first deploy)"
STAMP="$(date +%Y%m%d_%H%M%S)"
rdocker "cd $REMOTE_DIR && $COMPOSE exec -T db pg_dump -U app app > backups\\db_$STAMP.sql" \
  || echo "No running database yet, nothing to back up."

step "Starting the database, applying migrations"
rdocker "cd $REMOTE_DIR && $COMPOSE up -d db"
rdocker "cd $REMOTE_DIR && $COMPOSE --profile tools run --rm migrate"

step "Starting the app"
rdocker "cd $REMOTE_DIR && $COMPOSE up -d --force-recreate app scheduler"

step "Waiting for the app"
for attempt in $(seq 1 40); do
  status="$(rdocker "docker inspect -f {{.State.Health.Status}} aboutiami-app-1" 2>/dev/null || true)"
  status="${status//$'\r'/}"
  if [ "$status" = "healthy" ]; then
    echo "Healthy"
    if grep -qE '^TELEGRAM_BOT_TOKEN=.+' .env.prod; then
      step "Pointing the Telegram bot at this deployment"
      base="$(grep -E '^BETTER_AUTH_URL=' .env.prod | cut -d= -f2-)"
      secret="$(grep -E '^TELEGRAM_WEBHOOK_SECRET=' .env.prod | cut -d= -f2-)"
      curl -fsS -X POST -H "x-setup-secret: $secret" "$base/api/telegram/setup"
      echo
    fi
    exit 0
  fi
  sleep 3
done
echo "The app did not become healthy. Check: $COMPOSE logs app"
exit 1
