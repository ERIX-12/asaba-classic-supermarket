#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# Run from the deployment directory on the VPS.
# Requires docker compose, gzip, sha256sum and tar on the host.
BACKUP_DIR="${BACKUP_DIR:-./backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [[ ! -f .env ]]; then
  echo "Missing .env; refusing to back up an unidentified deployment." >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
source ./.env
set +a

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"

tmp="$BACKUP_DIR/.asaba-$STAMP.sql.gz.tmp"
out="$BACKUP_DIR/asaba-postgres-$STAMP.sql.gz"
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump --no-owner --no-privileges -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip -9 > "$tmp"
gzip -t "$tmp"
mv "$tmp" "$out"
(
  cd "$BACKUP_DIR"
  sha256sum "$(basename "$out")" > "$(basename "$out").sha256"
)
chmod 600 "$out" "$BACKUP_DIR/$(basename "$out").sha256"
echo "PostgreSQL backup created: $out"
echo "NOTE: This is a database backup only. The current application still stores runtime data in the asaba_data Docker volume; preserve that volume separately until the PostgreSQL cutover is complete."
