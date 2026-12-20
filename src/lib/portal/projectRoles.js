export const PROJECT_ROLE_OPTIONS = [
  { value: 'owner', label: 'Dueño', hint: 'Gestiona el proyecto y a sus miembros' },
  { value: 'developer', label: 'Desarrollador', hint: 'Edita, ve arquitectura, datos y archivos, y toma tareas para agentes' },
  { value: 'editor', label: 'Editor', hint: 'Edita la especificación del proyecto' },
  { value: 'viewer', label: 'Consulta', hint: 'Solo lectura' }
];

export const PROJECT_ROLES = PROJECT_ROLE_OPTIONS.map((option) => option.value);

// Negocio: el desarrollador externo trabaja las vistas técnicas solo del proyecto donde es miembro;
// los roles de equipo (Colaborador, Desarrollador global) ya las tienen en todos los proyectos.
export const PROJECT_ROLE_EXTRA_TABS = {
  developer: ['agentTasks', 'architecture', 'dataModel', 'files']
};

export function projectRoleLabel(role) {
  return PROJECT_ROLE_OPTIONS.find((option) => option.value === role)?.label || role || '';
}

export function withProjectRoleTabs(baseTabs = [], projectRole = null) {
  const extra = PROJECT_ROLE_EXTRA_TABS[projectRole] || [];
  if (extra.length === 0) return baseTabs;
  return [...new Set([...baseTabs, ...extra])];
}

export function findProjectRole({ projectMembers = [], projectId, portalUserId, authUserId }) {
  if (!projectId || projectId === 'all') return null;
  const ids = new Set([portalUserId, authUserId].filter(Boolean));
  if (ids.size === 0) return null;
  return projectMembers.find((member) => member.projectId === projectId && ids.has(member.userId))?.role || null;
}

export function isProjectOwner({ project, email, projectRole }) {
  if (projectRole === 'owner') return true;
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !project) return false;
  return String(project.owner_email || project.ownerEmail || '').trim().toLowerCase() === cleanEmail;
}
