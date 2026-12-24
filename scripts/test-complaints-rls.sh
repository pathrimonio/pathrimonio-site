#!/usr/bin/env bash
# Prueba las reglas de public.complaints contra un PostgreSQL local de usar y tirar.
# Uso: bash scripts/test-complaints-rls.sh   (necesita initdb, pg_ctl y psql de PostgreSQL 15+;
# PG_BIN apunta a su carpeta si no están en el PATH). Como root, se vuelve a lanzar con el usuario postgres.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ "$(id -u)" = "0" ]; then
  exec runuser -u postgres -- env PG_BIN="${PG_BIN:-}" bash "$ROOT/scripts/test-complaints-rls.sh"
fi

if [ -z "${PG_BIN:-}" ]; then
  PG_BIN="$(dirname "$(command -v initdb 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/initdb | tail -1)")"
fi
MIG="$ROOT/supabase/migrations"
WORK="$(mktemp -d)"
trap '"$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"' EXIT

"$PG_BIN/initdb" -D "$WORK/data" -A trust -U postgres >/dev/null
"$PG_BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null
PSQL=("$PG_BIN/psql" -h "$WORK" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)

# Solo las piezas de migraciones anteriores que tocan complaints o is_portal_admin.
awk '/create table if not exists public.complaints/{on=1} on' "$MIG/20261125000250_quotes_privacy_consent.sql" > "$WORK/01_complaints.sql"
awk '/create or replace function public.is_portal_admin\(\)/{on=1} on{print} on && /^grant execute on function public.is_portal_admin/{exit}' \
  "$MIG/20261209000100_portal_users_lockdown.sql" > "$WORK/02_is_portal_admin.sql"
awk '/-- 3. Libro de Reclamaciones/{on=1; next} /-- 4\./{on=0} on' \
  "$MIG/20261224000100_permisos_arbol_formularios_y_turnos.sql" > "$WORK/03_complaints_select.sql"

"${PSQL[@]}" -f "$ROOT/supabase/tests/complaints_rls_setup.sql"
"${PSQL[@]}" -f "$WORK/01_complaints.sql" -f "$WORK/02_is_portal_admin.sql" -f "$WORK/03_complaints_select.sql"
echo "Migración 20261224000200, primera vez"
"${PSQL[@]}" -f "$MIG/20261224000200_reclamos_respuesta.sql"
echo "Migración 20261224000200, segunda vez"
"${PSQL[@]}" -f "$MIG/20261224000200_reclamos_respuesta.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/complaints_rls_test.sql"
echo "Reglas de complaints: todas las comprobaciones pasaron."
