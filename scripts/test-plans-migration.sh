#!/usr/bin/env bash
# Prueba la migración de planes en un Postgres local desechable: nunca apunta a Supabase.
# Uso: scripts/test-plans-migration.sh   (necesita initdb, pg_ctl y psql de PostgreSQL 15 o superior)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v initdb 2>/dev/null || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}"
DATA="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
trap '"$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"' EXIT

"$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k $DATA -c listen_addresses=''" -w start >/dev/null
run() { psql -X -q -v ON_ERROR_STOP=1 -h "$DATA" -p "$PORT" -U postgres -d postgres "$@"; }

# Los avisos de «ya existe, se omite» de la segunda pasada no aportan; los errores sí se ven.
quiet() { PGOPTIONS='-c client_min_messages=warning' run "$@"; }
quiet -f "$ROOT/supabase/tests/supabase_local_stub.sql"
quiet -f "$ROOT/supabase/migrations/20261206000100_agent_tasks.sql"
for i in 1 2; do
  echo "Aplicando las migraciones de planes (vez $i)"
  quiet -f "$ROOT/supabase/migrations/20261224001000_development_plans.sql"
  quiet -f "$ROOT/supabase/migrations/20261224004000_development_plan_review_comments.sql"
done
run -o /dev/null -f "$ROOT/supabase/tests/development_plans.test.sql"
run -o /dev/null -f "$ROOT/supabase/tests/development_plan_review_comments.test.sql"

echo "Revirtiendo y volviendo a aplicar"
quiet -f "$ROOT/supabase/rollbacks/20261224004000_development_plan_review_comments.down.sql"
if [ -n "$(run -tA -c "select 1 from information_schema.tables where table_name = 'development_plan_comments'")" ]; then
  echo "development_plan_comments sigue existiendo"; exit 1
fi
quiet -f "$ROOT/supabase/rollbacks/20261224001000_development_plans.down.sql"
if [ -n "$(run -tA -c "select 1 from information_schema.columns where table_name = 'agent_tasks' and column_name = 'plan_id'")" ]; then
  echo "plan_id sigue en agent_tasks"; exit 1
fi
quiet -f "$ROOT/supabase/migrations/20261224001000_development_plans.sql"
quiet -f "$ROOT/supabase/migrations/20261224004000_development_plan_review_comments.sql"
echo "Migración, pruebas, reversión y nueva aplicación: bien"
