#!/usr/bin/env bash
# Automated PostgreSQL Backup Script for Linux VPS (Cron-ready)
# Example crontab (daily 2:00 AM):
#   0 2 * * * /opt/leadfinder/scripts/backup-db.sh >> /var/log/leadfinder-backup.log 2>&1

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/opt/leadfinder/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-leadfinder_prod_postgres}"
PG_USER="${POSTGRES_USER:-leadfinder}"
PG_DB="${POSTGRES_DB:-leadfinder_prod}"

mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/leadfinder_${TIMESTAMP}.sql.gz"

echo "[$(date -Is)] Starting PostgreSQL backup -> ${OUT_FILE}"

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  docker exec "$CONTAINER_NAME" pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --no-acl | gzip -9 > "$OUT_FILE"
elif [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "$DATABASE_URL" --no-owner --no-acl | gzip -9 > "$OUT_FILE"
else
  echo "ERROR: Neither running Docker container '${CONTAINER_NAME}' nor DATABASE_URL found." >&2
  exit 1
fi

sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"

# Prune backups older than retention window
find "$BACKUP_DIR" -type f -name "leadfinder_*.sql.gz*" -mtime "+${RETENTION_DAYS}" -delete

echo "[$(date -Is)] Backup completed successfully: ${OUT_FILE}"
