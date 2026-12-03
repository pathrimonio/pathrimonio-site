import { getInterfaceDataUsage, isCompletedStatus, norm, normEmail, splitRoleLabels } from './shared.js';

export function buildViewerWorkspace({ viewer, rolesGovernance, stories, interfaces, dataVisibility }) {
  const email = normEmail(viewer?.email);
  if (!email && !viewer?.projectRole) return null;

  const projectRoleKey = norm(viewer.projectRole);
  const myActors = rolesGovernance.actors.filter(
    (a) => (email && normEmail(a.assignedWorker) === email) || (projectRoleKey && norm(a.name) === projectRoleKey)
  );
  const myRoleKeys = new Set(myActors.map((a) => norm(a.name)));
  if (projectRoleKey) myRoleKeys.add(projectRoleKey);

  const myInterfaces = interfaces.filter((iface) => {
    const roles = Array.isArray(iface.roles) ? iface.roles : splitRoleLabels(iface.role);
    return roles.some((r) => myRoleKeys.has(norm(r)));
  });
  const myStories = stories.filter((st) => splitRoleLabels(st.role).some((r) => myRoleKeys.has(norm(r))));
  const pendingStories = myStories.filter((st) => !isCompletedStatus(st.status));

  const myFields = new Set(
    myInterfaces.flatMap((iface) => getInterfaceDataUsage(iface).map((u) => `${norm(u.tableName)}.${norm(u.attribute)}`))
  );
  const myAreas = new Set(myActors.flatMap((a) => a.systemAreas.map(norm)));
  const hiddenRelevantFields = dataVisibility.unexposedImportantFields.filter(
    (f) => myAreas.has(norm(f.module)) || (f.suggestedInterface && myInterfaces.some((i) => String(i.id) === String(f.suggestedInterface.id)))
  );

  return {
    name: viewer.name || viewer.email || 'Usuario',
    email: viewer.email || null,
    projectRole: viewer.projectRole || null,
    globalRole: viewer.globalRole || null,
    assignedActors: myActors.map((a) => ({
      id: a.id,
      name: a.name,
      permissionLevel: a.permissionLevel,
      systemAreas: a.systemAreas
    })),
    interfaces: myInterfaces.map((i) => ({ id: i.id, title: i.title, module: i.module || 'General', status: i.status || '' })),
    storiesTotal: myStories.length,
    pendingStories: pendingStories.slice(0, 8).map((st) => ({
      id: st.id,
      module: st.module || null,
      action: st.action || '',
      status: st.status || '',
      priority: st.priority || ''
    })),
    pendingStoriesCount: pendingStories.length,
    visibleFieldsCount: myFields.size,
    hiddenRelevantFields: hiddenRelevantFields.slice(0, 8)
  };
}
