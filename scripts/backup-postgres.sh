#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# Run from the deployment directory on the VPS.
# Captures both the provisioned PostgreSQL database and current JSON runtime volume.
BACKUP_DIR="${BACKUP_DIR:-./backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
[[ -f .env ]] || { echo "Missing .env" >&2; exit 1; }
set -a
# shellcheck disable=SC1091
source ./.env
set +a
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"

pg_tmp="$BACKUP_DIR/.asaba-postgres-$STAMP.sql.gz.tmp"
app_tmp="$BACKUP_DIR/.asaba-app-data-$STAMP.tar.gz.tmp"
pg_out="$BACKUP_DIR/asaba-postgres-$STAMP.sql.gz"
app_out="$BACKUP_DIR/asaba-app-data-$STAMP.tar.gz"

docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump --no-owner --no-privileges -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip -9 > "$pg_tmp"
gzip -t "$pg_tmp"
mv "$pg_tmp" "$pg_out"

# This volume contains db.json, the session secret and uploaded assets while
# the current application is still JSON-backed.
docker compose -f docker-compose.prod.yml exec -T web \
  tar -czf - -C /data . > "$app_tmp"
gzip -t "$app_tmp"
mv "$app_tmp" "$app_out"

(
  cd "$BACKUP_DIR"
  sha256sum "$(basename "$pg_out")" "$(basename "$app_out")" > "asaba-$STAMP.sha256"
)
chmod 600 "$pg_out" "$app_out" "$BACKUP_DIR/asaba-$STAMP.sha256"
echo "Backups created:"
echo "  $pg_out"
echo "  $app_out"
echo "  $BACKUP_DIR/asaba-$STAMP.sha256"
echo "Copy these files to encrypted off-server storage and test restoration regularly."
