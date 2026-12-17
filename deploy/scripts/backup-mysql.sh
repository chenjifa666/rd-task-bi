#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/opt/immp-bi/backups}"
DB_NAME="${DB_NAME:-immp_bi}"
DB_USER="${DB_USER:-immp}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

mkdir -p "${BACKUP_DIR}"
TS="$(date +%Y%m%d-%H%M%S)"
OUT="${BACKUP_DIR}/${DB_NAME}-${TS}.sql.gz"

mysqldump \
  --single-transaction \
  --no-tablespaces \
  --routines \
  --triggers \
  --default-character-set=utf8mb4 \
  -u "${DB_USER}" \
  "${DB_NAME}" | gzip > "${OUT}"

find "${BACKUP_DIR}" -type f -name "${DB_NAME}-*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "Backup saved: ${OUT}"
