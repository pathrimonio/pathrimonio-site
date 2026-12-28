// Todas las tareas y planes, sin el tope de 200 de las vistas: una diferencia antigua no puede desaparecer por vieja.
const PAGE = 1000;

async function allRows(client, table, projectId, columns = '*') {
  const all = [];
  for (let from = 0; ; from += PAGE) {
    let query = client.from(table).select(columns);
    if (projectId && projectId !== 'all') query = query.eq('project_id', projectId);
    const { data, error } = await query.order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message || `No se pudo leer ${table}.`);
    all.push(...(data || []));
    if ((data || []).length < PAGE) return all;
  }
}

const ELEMENT_SOURCES = {
  story: ['stories', 'id,project_id,status,action,role', (row) => row.action || row.role],
  flow: ['business_flows', 'id,project_id,status,code,name', (row) => `${row.code} · ${row.name}`],
  rule: ['business_rules', 'id,project_id,status,code,name,source', (row) => `${row.code} · ${row.name}`],
  data_model: ['data_models', 'id,project_id,status,name,table_name', (row) => row.table_name || row.name]
};

/** Historias, procesos, reglas y tablas con lo justo para compararlos. */
export async function loadElements(client, { projectId = 'all' } = {}) {
  const entries = await Promise.all(
    Object.entries(ELEMENT_SOURCES).map(async ([type, [table, columns, title]]) => {
      const rows = await allRows(client, table, projectId, columns);
      return [type, rows.map((row) => ({ id: String(row.id), project_id: row.project_id, status: row.status, title: title(row) || String(row.id), source: row.source }))];
    })
  );
  return Object.fromEntries(entries);
}

export async function loadWorkItems(client, { projectId = 'all' } = {}) {
  const [tasks, plans] = await Promise.all([allRows(client, 'agent_tasks', projectId), allRows(client, 'development_plans', projectId)]);
  return { tasks, plans };
}
