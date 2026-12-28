// Herramientas que leen o escriben el disco de la PC donde corre el MCP: en el servidor remoto
// leerían el sistema de archivos del despliegue, no el repositorio de quien llama.
export const REMOTE_UNAVAILABLE_TOOLS = new Map([
  ['sync_modified_file', 'lee el archivo modificado del disco local'],
  ['sync_directory_from_disk', 'recorre una carpeta del disco local'],
  ['upload_interface_image', 'lee la imagen del disco local'],
  ['capture_interface_screenshot', 'abre un navegador instalado en la PC local'],
  ['register_repository', 'lee la carpeta del repositorio en el disco local']
]);

// Argumentos con rutas locales dentro de herramientas que sí funcionan en remoto.
export const LOCAL_PATH_ARGUMENTS = ['local_file_path', 'html_file_path', 'repo_root', 'file_path', 'directory_path'];

// Lecturas que no apuntan a un proyecto: list_projects se filtra por acceso y render_puml no toca datos.
const READS_WITHOUT_PROJECT = new Set(['list_projects', 'render_puml']);

export const WRITE_MEMBER_ROLES = new Set(['owner', 'editor', 'developer']);

// Negocio: las tareas para agentes son trabajo de desarrollo; fuera del equipo solo las toma el rol "developer".
export const AGENT_TASK_TOOLS = new Set(['list_agent_tasks', 'claim_agent_task', 'complete_agent_task', 'create_agent_task']);
export const AGENT_TASK_MEMBER_ROLES = new Set(['developer']);

// Negocio: los planes los preparan colaboradores y los aprueban administradores (SDD de agentes, decisiones);
// la tabla solo la lee el equipo, así que fuera de él no hay nada que mostrar ni preparar.
export const PLAN_TOOLS = new Set(['create_plan', 'update_plan', 'list_plans', 'get_plan', 'submit_plan_for_review', 'create_tasks_from_plan']);

// Lee tareas, planes y hechos de GitHub, que RLS solo muestra al equipo: a otra cuenta le saldría todo vacío,
// que parecería «no hay nada».
export const STAFF_ONLY_TOOLS = new Set(['get_development_status']);

function hasAgentTaskRole(actor, projectId) {
  if (projectId) return AGENT_TASK_MEMBER_ROLES.has(actor.memberships.get(projectId));
  return [...actor.memberships.values()].some((role) => AGENT_TASK_MEMBER_ROLES.has(role));
}

export function isRemoteAvailable(toolName) {
  return !REMOTE_UNAVAILABLE_TOOLS.has(toolName);
}

export function isReadTool(toolName) {
  return toolName.startsWith('list_') || toolName.startsWith('get_') || toolName === 'render_puml';
}

export function projectAccess(actor, projectId) {
  if (!projectId) return { read: false, write: false };
  if (actor.isStaff) return { read: true, write: true };
  if (actor.ownedProjectIds.has(projectId)) return { read: true, write: true };
  const memberRole = actor.memberships.get(projectId);
  if (!memberRole) return { read: false, write: false };
  return { read: true, write: WRITE_MEMBER_ROLES.has(memberRole) };
}

export function accessibleProjectIds(actor) {
  return new Set([...actor.ownedProjectIds, ...actor.memberships.keys()]);
}

export function authorizeToolCall(actor, toolName, args = {}) {
  if (!isRemoteAvailable(toolName)) {
    return { ok: false, reason: `${toolName} no está disponible en el conector remoto porque ${REMOTE_UNAVAILABLE_TOOLS.get(toolName)}. Úsala desde el MCP local.` };
  }
  const localArgs = LOCAL_PATH_ARGUMENTS.filter((name) => args[name] !== undefined && args[name] !== null && args[name] !== '');
  if (localArgs.length) {
    return { ok: false, reason: `El conector remoto no lee rutas locales (${localArgs.join(', ')}). Envía el contenido directamente o usa el MCP local.` };
  }
  if (actor.isStaff) return { ok: true };

  if (STAFF_ONLY_TOOLS.has(toolName)) {
    return { ok: false, reason: 'El estado del desarrollo es del equipo de PATHrimonio (colaboradores y administradores).' };
  }
  if (PLAN_TOOLS.has(toolName)) {
    return { ok: false, reason: 'Los planes de desarrollo son del equipo de PATHrimonio (colaboradores y administradores).' };
  }

  const projectId = typeof args.project_id === 'string' ? args.project_id.trim() : '';
  // Sin project_id (claim/complete por task_id) RLS deja ver y cambiar solo las tareas de sus proyectos.
  if (AGENT_TASK_TOOLS.has(toolName)) {
    if (hasAgentTaskRole(actor, projectId)) return { ok: true };
    return {
      ok: false,
      reason: projectId
        ? `Solo el equipo o quien es desarrollador de "${projectId}" maneja sus tareas para agentes.`
        : 'Las tareas para agentes son del equipo o de quien es desarrollador en algún proyecto.'
    };
  }
  const read = isReadTool(toolName);
  if (!projectId) {
    if (read && READS_WITHOUT_PROJECT.has(toolName)) return { ok: true };
    return { ok: false, reason: `${toolName} requiere un rol de equipo (colaborador o administrador), o un project_id de un proyecto donde seas miembro.` };
  }
  const access = projectAccess(actor, projectId);
  if (read ? access.read : access.write) return { ok: true };
  return {
    ok: false,
    reason: read
      ? `No eres miembro del proyecto "${projectId}".`
      : `Solo puedes modificar "${projectId}" si eres su propietario o editor.`
  };
}

// list_projects lee todos los proyectos (RLS los deja leer a cualquiera autenticado);
// fuera del equipo se recorta a los proyectos propios o donde se es miembro.
export function restrictToolResult(actor, toolName, result) {
  if (actor.isStaff || toolName !== 'list_projects' || result?.isError) return result;
  const allowed = accessibleProjectIds(actor);
  return {
    ...result,
    content: (result?.content || []).map((part) => {
      if (part.type !== 'text') return part;
      try {
        const payload = JSON.parse(part.text);
        if (!Array.isArray(payload.projects)) return part;
        const projects = payload.projects.filter((p) => allowed.has(p.id));
        return { ...part, text: JSON.stringify({ ...payload, projects }, null, 2) };
      } catch {
        return { type: 'text', text: JSON.stringify({ ok: false, error: 'Respuesta de list_projects no reconocida.' }) };
      }
    })
  };
}
