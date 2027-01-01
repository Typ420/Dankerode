#!/usr/bin/env bash
# Backup: Datenbank-Dump (pg_dump, gzip) + Storage-Dateien (tar.gz).
# Aufruf: ./backup.sh
# Optional per Umgebung: BACKUP_DIR=/pfad RETENTION_DAYS=14 ./backup.sh
# Fuer Cron z. B. taeglich um 3 Uhr:
#   0 3 * * * cd /opt/dankerode/server && ./backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")"

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

if [ ! -f .env ]; then
  echo "Fehler: .env fehlt." >&2
  exit 1
fi
POSTGRES_PASSWORD="$(grep -E '^POSTGRES_PASSWORD=' .env | tail -1 | cut -d= -f2-)"

DB_FILE="$BACKUP_DIR/db-$STAMP.sql.gz"
STORAGE_FILE="$BACKUP_DIR/storage-$STAMP.tar.gz"

echo "Sichere Datenbank nach $DB_FILE ..."
docker compose exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" db \
  pg_dump -U postgres -d postgres --clean --if-exists | gzip > "$DB_FILE.tmp"
mv "$DB_FILE.tmp" "$DB_FILE"

echo "Sichere Storage-Dateien nach $STORAGE_FILE ..."
docker compose exec -T storage tar czf - -C /var/lib/storage . > "$STORAGE_FILE.tmp"
mv "$STORAGE_FILE.tmp" "$STORAGE_FILE"

for f in "$DB_FILE" "$STORAGE_FILE"; do
  if [ ! -s "$f" ]; then
    echo "Fehler: Backup-Datei ist leer: $f" >&2
    exit 1
  fi
done

echo "Loesche Backups aelter als $RETENTION_DAYS Tage ..."
find "$BACKUP_DIR" -maxdepth 1 -type f \
  \( -name 'db-*.sql.gz' -o -name 'storage-*.tar.gz' \) \
  -mtime "+$RETENTION_DAYS" -delete

ls -lh "$DB_FILE" "$STORAGE_FILE"
echo "Backup fertig. Kopie ausserhalb des Servers nicht vergessen!"
