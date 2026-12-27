const PAGE = 1000;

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
