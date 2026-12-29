import { isPathcomStaffRole } from '../../src/lib/pathcom/rbacPolicy.js';

// Lee con service_role: el acceso a cada proyecto se decide aquí, no en RLS.
export async function listAccessibleProjects(sb, actor) {
  const isStaff = isPathcomStaffRole(actor?.roleCode);
  const cleanEmail = String(actor?.userEmail || '').trim().toLowerCase();
  const [projRes, membersRes] = await Promise.all([
    sb.from('projects').select('*').order('name', { ascending: true }),
    actor?.userId
      ? sb.from('project_members').select('project_id, user_id, role').eq('user_id', actor.userId)
      : Promise.resolve({ data: [] })
  ]);
  const memberships = membersRes.data || [];
  const memberOf = new Set(memberships.map((m) => String(m.project_id)));
  const projects = (projRes.data || []).filter(
    (p) =>
      isStaff ||
      memberOf.has(String(p.id)) ||
      (cleanEmail && String(p.owner_email || '').toLowerCase() === cleanEmail) ||
      (cleanEmail && String(p.client || '').toLowerCase() === cleanEmail)
  );
  return { projects, memberships, error: projRes.error || null };
}

/** `projectId: 'none'` devuelve solo los proyectos visibles; una lista que falla vuelve como null, nunca vacía. */
export async function readProjectStatusSources(sb, { projectId = 'all', actor = null } = {}) {
  const { projects, error } = await listAccessibleProjects(sb, actor);
  if (error) throw new Error(`No se pudieron leer los proyectos: ${error.message}`);
  const targetIds = projects.map((p) => String(p.id)).filter((id) => projectId === 'all' || id === String(projectId));
  if (!targetIds.length) return { projects };

  const isStaff = isPathcomStaffRole(actor?.roleCode);
  const single = projectId !== 'all';
  const unreadable = [];
  const read = async (label, query) => {
    const { data, error: readError } = await query;
    if (!readError) return data || [];
    unreadable.push(label);
    return null;
  };
  const inTarget = (table, columns) => sb.from(table).select(columns).in('project_id', targetIds);
  const [stories, tasks, interfaces, flows, plans, inbox, changes] = await Promise.all([
    read('las historias', inTarget('stories', 'id, project_id, action, priority, status')),
    // Tareas y planes son solo del equipo, igual que en sus políticas RLS.
    isStaff ? read('las tareas', inTarget('agent_tasks', 'id, project_id, title, priority, status')) : null,
    single ? read('las pantallas', inTarget('interfaces', 'id, project_id, status')) : null,
    single ? read('los flujos', inTarget('business_flows', 'id, project_id, status')) : null,
    single && isStaff ? read('los planes', inTarget('development_plans', 'id, project_id, title, status')) : null,
    single ? read('el buzón', inTarget('project_inbox_items', 'id, project_id, title, status, created_at').order('created_at', { ascending: false })) : null,
    single
      ? read(
          'los cambios recientes',
          sb
            .from('system_audit_logs')
            .select('target_id, action_type, summary, created_at')
            .in('target_id', targetIds)
            .not('action_type', 'like', 'mcp_%')
            .order('created_at', { ascending: false })
            .limit(30)
        )
      : null
  ]);
  return { projects, stories, tasks, interfaces, flows, plans, inbox, changes, unreadable };
}
