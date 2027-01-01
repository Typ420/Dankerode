#!/usr/bin/env bash
# Einmalige Datenbank-Einrichtung nach dem ersten Start des db-Containers:
# Rollen-Passwoerter auf POSTGRES_PASSWORD setzen, JWT-Secret in der DB
# hinterlegen und die Realtime-Publikation anlegen.
#
# Ablauf:
#   docker compose up -d db
#   ./init-db.sh
#   docker compose up -d
#
# Das Skript ist idempotent und kann erneut laufen.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Fehler: .env fehlt. Erst ./generate-keys.sh laufen lassen." >&2
  exit 1
fi

# Nur die zwei gebrauchten Werte aus .env lesen, ohne die Datei auszufuehren.
POSTGRES_PASSWORD="$(grep -E '^POSTGRES_PASSWORD=' .env | tail -1 | cut -d= -f2-)"
JWT_SECRET="$(grep -E '^JWT_SECRET=' .env | tail -1 | cut -d= -f2-)"
if [ -z "$POSTGRES_PASSWORD" ] || [ -z "$JWT_SECRET" ]; then
  echo "Fehler: POSTGRES_PASSWORD oder JWT_SECRET leer in .env." >&2
  exit 1
fi

echo "Warte, bis die Datenbank bereit ist ..."
for _ in $(seq 1 60); do
  if docker compose exec -T db pg_isready -U postgres -d postgres >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
docker compose exec -T db pg_isready -U postgres -d postgres

docker compose exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" db \
  psql -v ON_ERROR_STOP=1 -U postgres -d postgres \
       -v pw="$POSTGRES_PASSWORD" -v jwt_secret="$JWT_SECRET" <<'SQL'
-- Rollen anlegen, falls das Postgres-Image sie nicht schon mitbringt.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    create role supabase_auth_admin login createrole;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_storage_admin') then
    create role supabase_storage_admin login;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    create role supabase_admin login superuser;
  end if;
end $$;

grant anon, authenticated, service_role to authenticator;

-- Alle Dienst-Rollen nutzen dasselbe Passwort aus der .env,
-- wie im offiziellen Supabase-Self-Hosting.
alter user authenticator with password :'pw';
alter user supabase_auth_admin with password :'pw';
alter user supabase_storage_admin with password :'pw';
alter user supabase_admin with password :'pw';

-- Schemas fuer Auth, Storage, Realtime und GraphQL.
create schema if not exists auth authorization supabase_auth_admin;
create schema if not exists storage authorization supabase_storage_admin;
create schema if not exists _realtime authorization supabase_admin;
create schema if not exists graphql_public;
grant usage on schema public, graphql_public to anon, authenticated, service_role;

-- JWT-Secret fuer auth.uid() und Co. in der Datenbank hinterlegen.
alter database postgres set app.settings.jwt_secret to :'jwt_secret';
alter database postgres set app.settings.jwt_exp to '3600';

-- Realtime-Publikation, die unsere Migration spaeter befuellt.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
SQL

echo "Datenbank eingerichtet. Jetzt: docker compose up -d"
echo "Danach, wenn auth und storage laufen: ./init-migration.sh"
