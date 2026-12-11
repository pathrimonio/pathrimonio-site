import { clampScore, getProjectId, isInactiveStatus, jaccard, norm, normEmail, splitRoleLabels, tokenize } from './shared.js';
import { analyzeActorRoleMapping, getActorKind } from '../../actors/actorKinds.js';

export function analyzeRolesPillar({ actors, stories, interfaces, teamMembers = [] }) {
  const actorMap = new Map();
  const actorsByProject = new Map();

  for (const a of actors) {
    const pid = getProjectId(a);
    const key = `${pid}::${norm(a.name)}`;
    const normalizedActor = {
      id: a.id,
      projectId: pid,
      name: a.name,
      kind: getActorKind(a),
      usesSystem: (a.usesSystem ?? a.uses_system) !== false,
      softwareRoleIds: a.softwareRoleIds ?? a.software_role_ids ?? [],
      roleKey: a.roleKey ?? a.role_key ?? null,
      category: a.category || 'Operativo',
      permissionLevel: a.permissionLevel ?? a.permission_level ?? '',
      systemAreas: Array.isArray(a.systemAreas ?? a.system_areas) ? (a.systemAreas ?? a.system_areas) : [],
      assignedWorker: a.assignedWorker ?? a.assigned_worker ?? '',
      assignedWorkerName: a.assignedWorkerName ?? a.assigned_worker_name ?? '',
      status: a.status || 'Activo',
      description: a.description || '',
      storyIds: [],
      interfaceIds: []
    };
    actorMap.set(key, normalizedActor);
    if (!actorsByProject.has(pid)) actorsByProject.set(pid, []);
    actorsByProject.get(pid).push(normalizedActor);
  }

  const ghostMap = new Map();
  const registerUsage = (pid, roleName, kind, sourceItem) => {
    const trimmed = String(roleName || '').trim();
    if (!trimmed) return;
    const k = `${pid}::${norm(trimmed)}`;
    const matched = actorMap.get(k);
    if (matched) {
      if (kind === 'story' && !matched.storyIds.includes(sourceItem.id)) matched.storyIds.push(sourceItem.id);
      if (kind === 'interface' && !matched.interfaceIds.includes(sourceItem.id)) matched.interfaceIds.push(sourceItem.id);
      return;
    }

    if (!ghostMap.has(k)) {
      ghostMap.set(k, {
        key: k,
        projectId: pid,
        roleName: trimmed,
        usedInInterfaces: [],
        usedInStories: [],
        suggestedActor: {
          projectId: pid,
          // Quien ve una pantalla inicia sesión: es un rol del software; en historias suele ser un actor del negocio.
          kind: kind === 'interface' ? 'software_role' : 'business',
          name: trimmed,
          category: 'Operativo',
          permissionLevel: 'Operación Estándar',
          systemAreas: [],
          description: `Rol detectado automáticamente en ${kind === 'interface' ? 'interfaces UI' : 'historias de usuario'}.`,
          status: 'Activo'
        }
      });
    }
    const ghost = ghostMap.get(k);
    if (kind === 'interface') {
      ghost.suggestedActor.kind = 'software_role';
      ghost.usedInInterfaces.push({ id: sourceItem.id, title: sourceItem.title, module: sourceItem.module || null });
      if (sourceItem.module && !ghost.suggestedActor.systemAreas.includes(sourceItem.module)) {
        ghost.suggestedActor.systemAreas.push(sourceItem.module);
      }
    } else {
      ghost.usedInStories.push({ id: sourceItem.id, module: sourceItem.module || null, action: sourceItem.action || '' });
      if (sourceItem.module && !ghost.suggestedActor.systemAreas.includes(sourceItem.module)) {
        ghost.suggestedActor.systemAreas.push(sourceItem.module);
      }
    }
  };

  for (const st of stories) {
    const pid = getProjectId(st);
    for (const r of splitRoleLabels(st.role)) {
      registerUsage(pid, r, 'story', st);
    }
  }
  for (const iface of interfaces) {
    const pid = getProjectId(iface);
    const roles = Array.isArray(iface.roles) ? iface.roles : splitRoleLabels(iface.role);
    for (const r of roles) {
      registerUsage(pid, r, 'interface', iface);
    }
  }

  const normalizedActors = Array.from(actorMap.values()).map((a) => ({
    ...a,
    storyCount: a.storyIds.length,
    interfaceCount: a.interfaceIds.length
  }));

  const ghostRoles = Array.from(ghostMap.values());
  const orphanActors = normalizedActors.filter((a) => a.storyCount === 0 && a.interfaceCount === 0);
  // El nivel de permiso y las áreas solo aplican a roles del software; un actor del negocio puede no usar el sistema.
  const incompleteActors = normalizedActors.filter((a) =>
    a.kind === 'software_role' ? !a.permissionLevel || !a.systemAreas.length || !a.description : !a.description
  );

  const overlappingRoles = [];
  for (const [pid, list] of actorsByProject.entries()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        // Un actor y el rol con el que inicia sesión suelen llamarse igual: no es duplicado.
        if (a.kind !== b.kind) continue;
        const nameSim = jaccard(new Set(tokenize(a.name)), new Set(tokenize(b.name)));
        const areasA = new Set(a.systemAreas.map(norm));
        const areasB = new Set(b.systemAreas.map(norm));
        const areaSim = areasA.size && areasB.size ? jaccard(areasA, areasB) : 0;
        if (nameSim >= 0.65 || (areaSim >= 0.85 && norm(a.permissionLevel) === norm(b.permissionLevel) && areasA.size >= 2)) {
          overlappingRoles.push({
            projectId: pid,
            actorA: { id: a.id, name: a.name, permissionLevel: a.permissionLevel },
            actorB: { id: b.id, name: b.name, permissionLevel: b.permissionLevel },
            reason:
              nameSim >= 0.65
                ? 'Nombres altamente similares (posible rol duplicado)'
                : 'Mismas áreas del sistema y nivel de permiso (candidatos a consolidación)'
          });
        }
      }
    }
  }

  const totalRolesCount = normalizedActors.length + ghostRoles.length;
  const formalCoverageRatio = totalRolesCount > 0 ? normalizedActors.length / totalRolesCount : 1;
  const activeActorRatio =
    normalizedActors.length > 0
      ? (normalizedActors.length - orphanActors.length) / normalizedActors.length
      : (ghostRoles.length > 0 ? 0 : 1);
  const qualityIssuesRatio =
    normalizedActors.length > 0
      ? Math.min(1, (overlappingRoles.length + incompleteActors.length * 0.5) / normalizedActors.length)
      : 0;
  const score =
    totalRolesCount === 0
      ? 100
      : clampScore(formalCoverageRatio * 45 + activeActorRatio * 35 + (1 - qualityIssuesRatio) * 20);

  return {
    totalActors: normalizedActors.length,
    actors: normalizedActors,
    ghostRoles,
    orphanActors,
    incompleteActors,
    overlappingRoles,
    rolesHealthScore: score,
    actorRoleMapping: summarizeActorRoleMapping({ actors: normalizedActors, stories, interfaces }),
    teamStaffing: analyzeTeamStaffing({ actors: normalizedActors, teamMembers })
  };
}

function summarizeActorRoleMapping({ actors, stories, interfaces }) {
  const projectIds = [...new Set(actors.map(getProjectId))];
  const pick = (list, pid) => list.filter((item) => getProjectId(item) === pid);
  const brief = (pid) => (a) => ({ id: a.id, projectId: pid, name: a.name });
  const summary = {
    businessActors: 0,
    softwareRoles: 0,
    actorsOutsideSystem: 0,
    actorsWithoutRole: [],
    rolesWithoutActor: [],
    rolesWithoutScreens: [],
    screensWithBusinessActor: [],
    brokenLinks: [],
    mappedPct: 100,
    hasIssues: false
  };
  let systemActors = 0;
  let mappedActors = 0;
  for (const pid of projectIds) {
    const result = analyzeActorRoleMapping({
      actors: pick(actors, pid),
      interfaces: pick(interfaces, pid),
      stories: pick(stories, pid)
    });
    summary.businessActors += result.counts.businessActors;
    summary.softwareRoles += result.counts.softwareRoles;
    summary.actorsOutsideSystem += result.counts.actorsOutsideSystem;
    summary.actorsWithoutRole.push(...result.actorsWithoutRole.map(brief(pid)));
    summary.rolesWithoutActor.push(...result.rolesWithoutActor.map(brief(pid)));
    summary.rolesWithoutScreens.push(...result.rolesWithoutScreens.map(brief(pid)));
    summary.screensWithBusinessActor.push(...result.screensWithBusinessActor.map((s) => ({ ...s, projectId: pid })));
    summary.brokenLinks.push(...result.brokenLinks.map((l) => ({ ...l, projectId: pid })));
    const inSystem = result.counts.businessActors - result.counts.actorsOutsideSystem;
    systemActors += inSystem;
    mappedActors += inSystem - result.actorsWithoutRole.length;
    summary.hasIssues = summary.hasIssues || result.hasIssues;
  }
  summary.mappedPct = systemActors > 0 ? Math.round((mappedActors / systemActors) * 100) : 100;
  return summary;
}

function analyzeTeamStaffing({ actors, teamMembers }) {
  const activeActors = actors.filter((a) => !isInactiveStatus(a.status));
  const hasTeamData = teamMembers.length > 0;
  const teamEmailsByProject = new Map();
  for (const m of teamMembers) {
    const pid = String(m.projectId || '*');
    if (!teamEmailsByProject.has(pid)) teamEmailsByProject.set(pid, new Set());
    teamEmailsByProject.get(pid).add(normEmail(m.email));
  }
  const isTeamEmail = (pid, email) =>
    teamEmailsByProject.get(String(pid))?.has(email) || teamEmailsByProject.get('*')?.has(email) || false;

  const unstaffedActors = [];
  const staleAssignments = [];
  const assignedEmails = new Set();

  for (const a of activeActors) {
    const email = normEmail(a.assignedWorker);
    if (!email) {
      const candidate = teamMembers.find(
        (m) =>
          (!m.projectId || String(m.projectId) === String(a.projectId)) &&
          norm(m.projectRole) &&
          norm(m.projectRole) === norm(a.name)
      );
      unstaffedActors.push({
        id: a.id,
        projectId: a.projectId,
        name: a.name,
        interfaceCount: a.interfaceCount,
        storyCount: a.storyCount,
        suggestedMember: candidate ? { id: candidate.id, name: candidate.name || candidate.email, email: candidate.email } : null
      });
      continue;
    }
    assignedEmails.add(`${a.projectId}::${email}`);
    assignedEmails.add(`*::${email}`);
    if (hasTeamData && !isTeamEmail(a.projectId, email)) {
      staleAssignments.push({
        id: a.id,
        projectId: a.projectId,
        name: a.name,
        assignedWorker: a.assignedWorker,
        assignedWorkerName: a.assignedWorkerName || ''
      });
    }
  }

  const membersWithoutRole = teamMembers
    .filter((m) => {
      const email = normEmail(m.email);
      return email && !assignedEmails.has(`${m.projectId || '*'}::${email}`) && !assignedEmails.has(`*::${email}`);
    })
    .map((m) => ({
      id: m.id,
      projectId: m.projectId || null,
      name: m.name || m.email,
      email: m.email,
      projectRole: m.projectRole || ''
    }));

  const staffedCount = activeActors.length - unstaffedActors.length;
  return {
    hasTeamData,
    teamSize: teamMembers.length,
    activeRolesCount: activeActors.length,
    staffedRolesCount: staffedCount,
    staffedRolesPct: activeActors.length ? Math.round((staffedCount / activeActors.length) * 100) : 100,
    unstaffedActors: unstaffedActors.sort(
      (a, b) => b.interfaceCount + b.storyCount - (a.interfaceCount + a.storyCount)
    ),
    staleAssignments,
    membersWithoutRole
  };
}
