#!/usr/bin/env bash
# Prueba de RLS en el CI (F7): levanta un Postgres temporal, aplica TODAS las
# migraciones desde cero y corre scripts/rls-check.sql.
#
# No toca Supabase ni necesita claves: la base vive en una carpeta temporal,
# escucha solo en un socket local (sin puerto de red) y se borra al terminar.
# De paso comprueba que las migraciones sirven para armar la base de cero.
#
# Requiere los binarios de Postgres 15 o más (initdb, pg_ctl, psql).
# Uso: ./scripts/rls-ci.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C # mensajes en inglés: más abajo se busca «ERROR»

for programa in initdb pg_ctl psql; do
  if ! command -v "$programa" >/dev/null; then
    echo "Falta $programa: instala Postgres 15 o más para correr esta prueba." >&2
    exit 1
  fi
done

dir=$(mktemp -d)
terminar() {
  pg_ctl -D "$dir/datos" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$dir"
}
trap terminar EXIT

initdb -D "$dir/datos" -U postgres -A trust -E UTF8 --locale=C --no-sync >/dev/null
pg_ctl -D "$dir/datos" -w -l "$dir/log" \
  -o "-c listen_addresses='' -c unix_socket_directories='$dir' -c fsync=off" start >/dev/null

sql() { psql -X -q -h "$dir" -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }

# Lo mínimo de Supabase que usan las migraciones: los roles de la API, la
# tabla de cuentas y las dos funciones que leen el token.
sql <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key,
  instance_id uuid,
  aud text,
  role text,
  email text,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb,
  created_at timestamptz,
  updated_at timestamptz
);
create function auth.jwt() returns jsonb language sql stable as
  $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as
  $$ select (auth.jwt() ->> 'sub')::uuid $$;
SQL

n=0
for migracion in supabase/migrations/*.sql; do
  sql -1 -f "$migracion" >/dev/null || { echo "Falló la migración $migracion" >&2; exit 1; }
  n=$((n + 1))
done
echo "Migraciones aplicadas desde cero: $n"

# rls-check.sql SIEMPRE termina en error (así deshace sus filas): el resultado
# está en el mensaje, no en el código de salida. Solo aprueba el «RLS OK».
salida=$(sql -f scripts/rls-check.sql 2>&1 || true)
if grep -q 'ERROR:  RLS OK: ' <<<"$salida"; then
  grep -o 'RLS OK: .*0 fallas' <<<"$salida"
else
  echo "$salida" >&2
  exit 1
fi
