#!/usr/bin/env bash
# Prueba la migración de la conexión con GitHub en un Postgres local desechable: nunca apunta a Supabase.
# Uso: scripts/test-github-migration.sh   (necesita initdb, pg_ctl y psql de PostgreSQL 15 o superior)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v initdb 2>/dev/null || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}"
DATA="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
trap '"$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"' EXIT

"$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k $DATA -c listen_addresses=''" -w start >/dev/null
run() { psql -X -q -v ON_ERROR_STOP=1 -h "$DATA" -p "$PORT" -U postgres -d postgres "$@"; }

quiet() { PGOPTIONS='-c client_min_messages=warning' run "$@"; }
quiet -f "$ROOT/supabase/tests/supabase_local_stub.sql"
quiet -f "$ROOT/supabase/migrations/20261206000100_agent_tasks.sql"
MIGRATION="$ROOT/supabase/migrations/20261227000100_github_repository_events.sql"
for i in 1 2; do
  echo "Aplicando la migración de GitHub (vez $i)"
  quiet -f "$MIGRATION"
done
run -o /dev/null -f "$ROOT/supabase/tests/github_repository_events.test.sql"

echo "Revirtiendo y volviendo a aplicar"
quiet -f "$ROOT/supabase/rollbacks/20261227000100_github_repository_events.down.sql"
if [ -n "$(run -tA -c "select 1 from information_schema.tables where table_name = 'repository_events'")" ]; then
  echo "repository_events sigue existiendo"; exit 1
fi
quiet -f "$MIGRATION"
echo "Migración, pruebas, reversión y nueva aplicación: bien"
