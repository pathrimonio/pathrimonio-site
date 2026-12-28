// Lee de Supabase lo que hace falta para calcular el nivel comprobado. Recibe el cliente para poder probarlo.
// Ninguna consulta es por tarea y todas paginan: Supabase corta en 1000 filas sin avisar.
const PAGE = 1000;
const CI_PAGE = 100;
const MAX_CI_PAGES = 10;

const EVENT_COLUMNS =
  'id,repository_id,type,source,commits,pr_number,branch,result,environment,url,plan_ids,task_ids,historical,occurred_at';

export const UNAVAILABLE_MESSAGES = {
  inactive: 'La conexión con GitHub aún no está activa.',
  network: 'No se pudo consultar GitHub por un fallo de red. El estado declarado no cambia; vuelve a intentarlo.',
  error: 'No se pudieron leer los datos de GitHub. El estado declarado no cambia; vuelve a intentarlo.'
};

class QueryError extends Error {
  constructor(cause) {
    super(cause?.message || 'consulta fallida');
    this.code = cause?.code;
  }
}

export const isMissingTable = (error) =>
  ['PGRST205', '42P01'].includes(error?.code) || /does not exist|schema cache|could not find the table/i.test(error?.message || '');

const isNetworkError = (error) => /failed to fetch|networkerror|fetch failed|load failed|timeout/i.test(error?.message || '');

async function rows(query) {
  const { data, error } = await query;
  if (error) throw new QueryError(error);
  return data || [];
}

async function allPages(build) {
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const batch = await rows(build().range(from, from + PAGE - 1));
    all.push(...batch);
    if (batch.length < PAGE) return all;
  }
}

/** De cada repositorio: el despliegue vigente y las ejecuciones de CI que alcanzan a sus merges. */
async function signalsOf(client, repository, merges) {
  const events = () => client.from('repository_events').select(EVENT_COLUMNS).eq('repository_id', repository.id);
  const newestFirst = (query) => query.order('occurred_at', { ascending: false }).order('id', { ascending: false });
  const live = await rows(
    newestFirst(events().eq('type', 'deployment').eq('environment', 'production').eq('result', 'success')).limit(1)
  );

  const pending = new Set(merges.map((merge) => merge.commits[0]));
  const oldest = Math.min(...merges.map((merge) => Date.parse(merge.occurred_at)));
  const ci = [];
  for (let page = 0; page < MAX_CI_PAGES && pending.size; page += 1) {
    const batch = await rows(newestFirst(events().eq('type', 'ci')).range(page * CI_PAGE, (page + 1) * CI_PAGE - 1));
    ci.push(...batch);
    batch.forEach((run) => run.commits.forEach((sha) => pending.delete(sha)));
    // Una ejecución anterior al merge más antiguo ya no puede contener ninguno.
    if (batch.length < CI_PAGE || Date.parse(batch.at(-1).occurred_at) < oldest) break;
  }
  return [...live, ...ci];
}

async function activeLinks(client) {
  try {
    const links = await allPages(() => client.from('work_event_links').select('*').is('removed_at', null).order('id'));
    return { links, linksAvailable: true };
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    return { links: [], linksAvailable: false };
  }
}

async function anchorsOf(client, projectId) {
  try {
    const anchors = await allPages(() => {
      const query = client.from('element_anchors').select('*').is('removed_at', null);
      return (projectId && projectId !== 'all' ? query.eq('project_id', projectId) : query).order('id');
    });
    const anchorChecks = anchors.length ? await allPages(() => client.from('anchor_checks').select('*').order('anchor_id')) : [];
    return { anchors, anchorChecks, anchorsAvailable: true };
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    return { anchors: [], anchorChecks: [], anchorsAvailable: false };
  }
}

// A un agente la tabla le llega vacía sin error; la función dice además si la migración está aplicada.
async function decisionsOf(client, projectId, viaFunction) {
  const scoped = projectId && projectId !== 'all';
  try {
    const decisions = await allPages(() => {
      if (viaFunction) return client.rpc('status_justifications', { p_project_id: scoped ? projectId : null });
      const query = client.from('status_decisions').select('*');
      return (scoped ? query.eq('project_id', projectId) : query).order('id');
    });
    return { decisions, decisionsAvailable: true };
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    return { decisions: [], decisionsAvailable: false };
  }
}

/** `projectId` «all» trae todos los proyectos. Nunca lanza: el portal tiene que seguir funcionando. */
export async function loadRepositoryData(client, { projectId = 'all', justificationsViaFunction = false } = {}) {
  if (!client) return { status: 'inactive', message: UNAVAILABLE_MESSAGES.inactive };
  try {
    let repositoryQuery = client.from('project_repositories').select('*').order('github_full_name');
    if (projectId && projectId !== 'all') repositoryQuery = repositoryQuery.eq('project_id', projectId);
    const repositories = await rows(repositoryQuery);
    if (!repositories.length) {
      return {
        status: 'ready',
        repositories,
        events: [],
        links: [],
        linksAvailable: true,
        ...(await anchorsOf(client, projectId)),
        ...(await decisionsOf(client, projectId, justificationsViaFunction))
      };
    }

    const ids = repositories.map((repository) => repository.id);
    const changes = await allPages(() =>
      client
        .from('repository_events')
        .select(EVENT_COLUMNS)
        .in('repository_id', ids)
        .in('type', ['pull_request_opened', 'merge', 'revert'])
        .order('id')
    );
    const anchored = await anchorsOf(client, projectId);
    // El archivo anclado cuenta como un cambio fusionado: sus señales también hay que traerlas.
    const anchorMerges = anchored.anchors.flatMap((anchor) => {
      const check = anchored.anchorChecks.find((entry) => entry.anchor_id === anchor.id && entry.state === 'present');
      return check ? [{ type: 'merge', repository_id: anchor.repository_id, commits: [check.commit_sha], occurred_at: check.committed_at }] : [];
    });
    const signals = await Promise.all(
      repositories.map((repository) => {
        const merges = [...changes, ...anchorMerges].filter((event) => event.type === 'merge' && event.repository_id === repository.id);
        return merges.length ? signalsOf(client, repository, merges) : [];
      })
    );
    return {
      status: 'ready',
      repositories,
      events: [...changes, ...signals.flat()],
      ...(await activeLinks(client)),
      ...anchored,
      ...(await decisionsOf(client, projectId, justificationsViaFunction))
    };
  } catch (error) {
    const status = isMissingTable(error) ? 'inactive' : isNetworkError(error) ? 'network' : 'error';
    return { status, message: UNAVAILABLE_MESSAGES[status] };
  }
}
