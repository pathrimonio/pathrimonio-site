// Dos proyectos inventados: el repositorio es público.
export const NOW = Date.parse('2026-07-01T12:00:00Z');
const at = '2026-07-01T06:00:00Z';
const sha = (letter) => letter.repeat(40);

const repo = (id, project_id, name) => ({ id, project_id, github_full_name: name, default_branch: 'main', deploys: true, active: true, last_signal_at: at });
const event = (id, repository_id, type, commits, extra = {}) => ({
  id,
  repository_id,
  type,
  source: 'github',
  commits,
  result: ['ci', 'deployment'].includes(type) ? 'success' : null,
  environment: type === 'deployment' ? 'production' : null,
  url: `https://github.com/demo-org/demo/commit/${commits[0]}`,
  plan_ids: [],
  task_ids: [],
  pr_number: null,
  historical: false,
  occurred_at: at,
  ...extra
});
const task = (id, project_id, status, extra = {}) => ({ id, project_id, status, title: `Tarea inventada ${id}`, plan_id: null, result_files: [], result_details: {}, ...extra });

export function statusTables() {
  return {
    project_repositories: [repo('R1', 'demo', 'demo-org/demo'), repo('R2', 'otro', 'demo-org/otro')],
    repository_events: [
      event(1, 'R1', 'merge', [sha('a')], { task_ids: ['TASK-A'], pr_number: 1 }),
      event(2, 'R1', 'ci', [sha('a')]),
      event(3, 'R1', 'deployment', [sha('a')]),
      event(4, 'R1', 'merge', [sha('b')], { pr_number: 2 })
    ],
    work_event_links: [],
    element_anchors: [],
    anchor_checks: [],
    agent_tasks: [
      task('TASK-A', 'demo', 'in_progress'),
      task('TASK-B', 'demo', 'done', { result_files: ['src/inventado.js'], result_details: { review: { verdict: 'approved', by: 'persona@example.test', at } } }),
      task('TASK-C', 'demo', 'queued'),
      task('TASK-D', 'demo', 'cancelled'),
      task('TASK-E', 'otro', 'done')
    ],
    development_plans: [],
    stories: [
      { id: 'US-1', project_id: 'demo', status: 'Implementada', action: 'ver algo inventado' },
      { id: 'US-2', project_id: 'demo', status: 'Pendiente', action: 'otra cosa' }
    ],
    data_models: [],
    business_flows: [],
    business_rules: []
  };
}

/** Cliente de solo lectura que anota lo que se le pide. `justifications` en null imita que falta la migración. */
export function fakeClient(tables = statusTables(), { justifications = [] } = {}) {
  const calls = [];
  const query = (name, rows) => {
    const filters = [];
    let range = null;
    const builder = new Proxy(
      {},
      {
        get(_target, method) {
          if (method === 'then') {
            return (resolve) => {
              let found = rows.filter((row) => filters.every((test) => test(row)));
              if (range) found = found.slice(range[0], range[1] + 1);
              resolve({ data: structuredClone(found), error: null });
            };
          }
          return (...args) => {
            calls.push({ table: name, method });
            const [key, value] = args;
            if (method === 'eq') filters.push((row) => !(key in row) || row[key] === value);
            if (method === 'is') filters.push((row) => (row[key] ?? null) === value);
            if (method === 'in') filters.push((row) => value.includes(row[key]));
            if (method === 'range') range = args;
            return builder;
          };
        }
      }
    );
    return builder;
  };
  return {
    calls,
    from: (table) => query(table, tables[table] || []),
    rpc(name, params) {
      calls.push({ rpc: name, params });
      if (justifications === null) {
        const missing = { code: 'PGRST202', message: 'Could not find the function in the schema cache' };
        return { range: async () => ({ data: null, error: missing }) };
      }
      return query(name, justifications);
    }
  };
}
