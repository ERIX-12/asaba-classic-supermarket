#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# Destructive PostgreSQL restore. Stop traffic and take a fresh backup first.
if [[ $# -lt 1 || $# -gt 2 || ! -f "$1" ]]; then
  echo "Usage: $0 path/to/asaba-postgres-backup.sql.gz [path/to/asaba-TIMESTAMP.sha256]" >&2
  exit 2
fi
BACKUP="$1"
if [[ $# -eq 2 ]]; then
  (cd "$(dirname "$2")" && sha256sum -c "$(basename "$2")" --ignore-missing)
fi
gzip -t "$BACKUP"
set -a
# shellcheck disable=SC1091
source ./.env
set +a
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
echo "WARNING: existing PostgreSQL public schema objects will be dropped and recreated."
read -r -p "Type RESTORE to continue: " confirm
[[ "$confirm" == "RESTORE" ]] || { echo "Aborted."; exit 1; }
docker compose -f docker-compose.prod.yml exec -T postgres \
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
gzip -dc "$BACKUP" | docker compose -f docker-compose.prod.yml exec -T postgres \
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"
echo "PostgreSQL restore completed. Verify row counts and run a test before reopening traffic."
echo "The JSON runtime volume is separate; restore its tar backup separately if required."
