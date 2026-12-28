const PAGE = 1000;

const isMissing = (error) => ['PGRST205', '42P01'].includes(error?.code);

function unwrap({ data, error }) {
  // El mensaje de Postgres puede citar valores: a los registros solo llega el código.
  if (error) throw new Error(`base de datos ${error.code || 'sin código'}`);
  return data;
}

export function createRepositoryStore(supabase) {
  return {
    async listActiveRepositories() {
      return unwrap(await supabase.from('project_repositories').select('*').eq('active', true));
    },

    async findRepository(fullName) {
      // Se compara aquí: en ilike, el «_» de un nombre de repositorio sería un comodín.
      const wanted = String(fullName ?? '').toLowerCase();
      const rows = await this.listActiveRepositories();
      return rows.find((row) => row.github_full_name.toLowerCase() === wanted) ?? null;
    },

    async record(event) {
      return unwrap(await supabase.rpc('record_repository_event', { p_event: event }));
    },

    /** Merges guardados, del más reciente al más antiguo. */
    async mergeRows(repositoryId) {
      const rows = [];
      for (let from = 0; ; from += PAGE) {
        const batch = unwrap(
          await supabase
            .from('repository_events')
            .select('commits,pr_number,url')
            .eq('repository_id', repositoryId)
            .eq('type', 'merge')
            .order('occurred_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, from + PAGE - 1)
        );
        rows.push(...batch);
        if (batch.length < PAGE) return rows;
      }
    },

    /** Anclas vigentes del repositorio con su última comprobación; vacío si faltan las tablas. */
    async listAnchors(repositoryId) {
      const anchors = [];
      for (let from = 0; ; from += PAGE) {
        const response = await supabase
          .from('element_anchors')
          .select('id,path,symbol,anchor_checks(state,commit_sha,checked_at)')
          .eq('repository_id', repositoryId)
          .is('removed_at', null)
          .order('id')
          .range(from, from + PAGE - 1);
        if (isMissing(response.error)) return [];
        const batch = unwrap(response);
        // PostgREST da el embebido como objeto si la llave es única y como lista si no lo detecta.
        anchors.push(...batch.map(({ anchor_checks: check, ...anchor }) => ({ ...anchor, check: [check].flat()[0] ?? null })));
        if (batch.length < PAGE) return anchors;
      }
    },

    async anchorCommits(repositoryId) {
      const anchors = await this.listAnchors(repositoryId);
      return [...new Set(anchors.filter((anchor) => anchor.check?.state === 'present').map((anchor) => anchor.check.commit_sha))];
    },

    async saveAnchorCheck(row) {
      unwrap(await supabase.from('anchor_checks').upsert(row, { onConflict: 'anchor_id' }));
    },

    async appliedMigrations() {
      const { data, error } = await supabase.rpc('applied_migration_names');
      return error ? null : data ?? [];
    },

    /** El despliegue en producción vigente y las ejecuciones de CI más recientes. */
    async signalRows(repositoryId) {
      const newest = (type) =>
        supabase.from('repository_events').select('*').eq('repository_id', repositoryId).eq('type', type);
      const order = (query) => query.order('occurred_at', { ascending: false }).order('id', { ascending: false });
      const live = unwrap(await order(newest('deployment').eq('environment', 'production').eq('result', 'success')).limit(1));
      return [...live, ...unwrap(await order(newest('ci')).limit(5))];
    },

    async touchRepository(repositoryId, at) {
      unwrap(
        await supabase
          .from('project_repositories')
          .update({ last_signal_at: at })
          .eq('id', repositoryId)
          // Entre comillas: los puntos y dos puntos de la fecha son caracteres reservados en PostgREST.
          .or(`last_signal_at.is.null,last_signal_at.lt."${at}"`)
      );
    }
  };
}

export async function storeFromEnv(env) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  // Sin respaldo en la llave anónima: con ella RLS rechazaría cada hecho.
  if (!url || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { createClient } = await import('@supabase/supabase-js');
  return createRepositoryStore(createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }));
}
