#!/usr/bin/env bash
set -euo pipefail

# Script sao lưu tự động PostgreSQL cho hệ thống OnlineQuizz
# Có thể chạy định kỳ qua cron (VD: 0 2 * * * /path/to/Backend/scripts/backup-db.sh)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [ -f "$BACKEND_DIR/.env" ]; then
  set -a
  source "$BACKEND_DIR/.env"
  set +a
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[ERROR] Thiếu biến môi trường DATABASE_URL." >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-$BACKEND_DIR/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
OUT_FILE="$BACKUP_DIR/onlinequizz_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

echo "[INFO] Đang sao lưu cơ sở dữ liệu vào $OUT_FILE ..."
pg_dump "$DATABASE_URL" --no-owner --no-privileges | gzip > "$OUT_FILE"

echo "[INFO] Sao lưu thành công! Kích thước: $(du -h "$OUT_FILE" | cut -f1)"

# Tự động dọn các bản sao lưu cũ hơn RETENTION_DAYS ngày
find "$BACKUP_DIR" -type f -name "onlinequizz_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
echo "[INFO] Đã dọn bản sao lưu cũ hơn ${RETENTION_DAYS} ngày."
