#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# Explicitly destructive: restores into the configured PostgreSQL database.
# Stop web traffic first and take a fresh backup before running this.
if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo "Usage: $0 path/to/asaba-postgres-backup.sql.gz" >&2
  exit 2
fi
BACKUP="$1"
if [[ -f "$BACKUP.sha256" ]]; then
  sha256sum -c "$BACKUP.sha256"
fi
gzip -t "$BACKUP"
set -a
# shellcheck disable=SC1091
source ./.env
set +a
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
echo "WARNING: existing public schema objects will be dropped and recreated."
read -r -p "Type RESTORE to continue: " confirm
[[ "$confirm" == "RESTORE" ]] || { echo "Aborted."; exit 1; }
docker compose -f docker-compose.prod.yml exec -T postgres \
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
gzip -dc "$BACKUP" | docker compose -f docker-compose.prod.yml exec -T postgres \
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"
echo "Restore completed. Verify application data and run a test checkout before reopening traffic."
