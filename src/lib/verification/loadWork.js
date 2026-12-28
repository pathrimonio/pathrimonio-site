// Todas las tareas y planes, sin el tope de 200 de las vistas: una diferencia antigua no puede desaparecer por vieja.
const PAGE = 1000;

async function allRows(client, table, projectId) {
  const all = [];
  for (let from = 0; ; from += PAGE) {
    let query = client.from(table).select('*');
    if (projectId && projectId !== 'all') query = query.eq('project_id', projectId);
    const { data, error } = await query.order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message || `No se pudo leer ${table}.`);
    all.push(...(data || []));
    if ((data || []).length < PAGE) return all;
  }
}

export async function loadWorkItems(client, { projectId = 'all' } = {}) {
  const [tasks, plans] = await Promise.all([allRows(client, 'agent_tasks', projectId), allRows(client, 'development_plans', projectId)]);
  return { tasks, plans };
}
