#!/usr/bin/env bash
# Prueba la lectura de justificaciones en un Postgres local desechable: nunca apunta a Supabase.
# Uso: scripts/test-justifications-migration.sh   (necesita initdb, pg_ctl y psql de PostgreSQL 15 o superior)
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
for name in 20261206000100_agent_tasks 20261224001000_development_plans 20261227000100_github_repository_events \
  20261227000200_work_event_links 20261227000300_status_decisions 20261227000400_element_anchors; do
  quiet -f "$ROOT/supabase/migrations/$name.sql"
done
MIGRATION="$ROOT/supabase/migrations/20261227000500_agent_justifications.sql"
for i in 1 2; do
  echo "Aplicando la lectura de justificaciones (vez $i)"
  quiet -f "$MIGRATION"
done
# Las primeras definen los ayudantes y comprueban que las fases 1 a 4 siguen igual.
for name in github_repository_events work_event_links status_decisions element_anchors agent_justifications; do
  run -o /dev/null -f "$ROOT/supabase/tests/$name.test.sql"
done

echo "Revirtiendo y volviendo a aplicar"
quiet -f "$ROOT/supabase/rollbacks/20261227000500_agent_justifications.down.sql"
if [ -n "$(run -tA -c "select 1 from pg_proc where proname = 'status_justifications'")" ]; then
  echo "la función sigue existiendo"; exit 1
fi
run -o /dev/null -f "$ROOT/supabase/tests/element_anchors.test.sql"
quiet -f "$MIGRATION"
echo "Migración, pruebas, reversión y nueva aplicación: bien"
