#!/usr/bin/env bash
set -euo pipefail

# Script phục hồi dữ liệu PostgreSQL từ bản sao lưu .sql.gz
# Cách dùng: ./Backend/scripts/restore-db.sh Backend/backups/onlinequizz_YYYYMMDD_HHMMSS.sql.gz
# Nếu khôi phục từ bản sao lưu đã mã hóa (.sql.gz.enc tải từ GitHub Actions Artifacts), giải mã trước bằng 1 lệnh:
#   BACKUP_ENCRYPTION_KEY="<khóa_bí_mật>" openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in onlinequizz_YYYYMMDD_HHMMSS.sql.gz.enc -out onlinequizz_YYYYMMDD_HHMMSS.sql.gz

if [ "$#" -lt 1 ]; then
  echo "Cách dùng: $0 <đường_dẫn_file_backup.sql.gz>" >&2
  exit 1
fi

BACKUP_FILE="$1"
if [ ! -f "$BACKUP_FILE" ]; then
  echo "[ERROR] Không tìm thấy file sao lưu: $BACKUP_FILE" >&2
  exit 1
fi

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

echo "[WARN] Sắp khôi phục dữ liệu từ $BACKUP_FILE vào DATABASE_URL hiện tại."
gunzip -c "$BACKUP_FILE" | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
echo "[INFO] Khôi phục cơ sở dữ liệu hoàn tất!"
