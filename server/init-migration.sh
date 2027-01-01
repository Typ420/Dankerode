#!/usr/bin/env bash
# Spielt die Dankerode-Migration in die laufende Datenbank ein.
# Voraussetzung: docker compose up -d laeuft und auth/storage hatten
# Zeit, ihre eigenen Schemas (auth.users, storage.buckets) anzulegen,
# weil die Migration darauf aufbaut.
#
# Die Migration ist idempotent und kann mehrfach laufen.
set -euo pipefail
cd "$(dirname "$0")"

MIGRATION_FILE="${MIGRATION_FILE:-../supabase/migrations/20270101000000_erweiterte_funktionen.sql}"

if [ ! -f "$MIGRATION_FILE" ]; then
  echo "Fehler: Migration nicht gefunden: $MIGRATION_FILE" >&2
  echo "Repo vollstaendig klonen oder MIGRATION_FILE=/pfad/datei.sql setzen." >&2
  exit 1
fi
if [ ! -f .env ]; then
  echo "Fehler: .env fehlt." >&2
  exit 1
fi
POSTGRES_PASSWORD="$(grep -E '^POSTGRES_PASSWORD=' .env | tail -1 | cut -d= -f2-)"

psql_db() {
  docker compose exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" db \
    psql -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"
}

echo "Pruefe, ob Auth- und Storage-Schema schon existieren ..."
ready="$(psql_db -tA -c "select (to_regclass('auth.users') is not null) and (to_regclass('storage.buckets') is not null)")"
if [ "$ready" != "t" ]; then
  echo "Fehler: auth.users oder storage.buckets fehlt noch." >&2
  echo "Erst 'docker compose up -d' laufen lassen, Logs von auth/storage pruefen" >&2
  echo "(docker compose logs auth storage) und dann dieses Skript erneut starten." >&2
  exit 1
fi

echo "Spiele Migration ein: $MIGRATION_FILE"
psql_db < "$MIGRATION_FILE"

echo "Fertig. Kontrolle:"
psql_db -c "select count(*) as tabellen from information_schema.tables where table_schema = 'public';"
psql_db -c "select id, public from storage.buckets;"
echo "Danach PostgREST-Schema-Cache neu laden:"
echo "  docker compose restart rest"
