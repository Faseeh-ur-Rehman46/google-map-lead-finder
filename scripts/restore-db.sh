#!/usr/bin/env bash
# Verified PostgreSQL Restore Script for Linux VPS
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>" >&2
  exit 1
fi

BACKUP_FILE="$1"
CONTAINER_NAME="${POSTGRES_CONTAINER:-leadfinder_prod_postgres}"
PG_USER="${POSTGRES_USER:-leadfinder}"
PG_DB="${POSTGRES_DB:-leadfinder_prod}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "ERROR: Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

if [ -f "${BACKUP_FILE}.sha256" ]; then
  echo "Verifying SHA-256 checksum..."
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

echo "Restoring ${BACKUP_FILE} into ${PG_DB}..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  gunzip -c "$BACKUP_FILE" | docker exec -i "$CONTAINER_NAME" psql -U "$PG_USER" -d "$PG_DB"
elif [ -n "${DATABASE_URL:-}" ]; then
  gunzip -c "$BACKUP_FILE" | psql "$DATABASE_URL"
else
  echo "ERROR: Neither Docker container '${CONTAINER_NAME}' nor DATABASE_URL found." >&2
  exit 1
fi

echo "Restore completed successfully."
