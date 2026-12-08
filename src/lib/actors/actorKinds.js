export const ACTOR_KINDS = {
  business: {
    id: 'business',
    label: 'Actor del negocio',
    plural: 'Actores del negocio',
    icon: 'groups',
    hint: 'Persona, área o entidad que participa en el proceso del negocio. Puede no usar el sistema (p. ej. un proveedor que solo recibe un correo).'
  },
  software_role: {
    id: 'software_role',
    label: 'Rol de usuario del software',
    plural: 'Roles de usuario del software',
    icon: 'admin_panel_settings',
    hint: 'Perfil de acceso dentro del software del proyecto: qué módulos y pantallas ve y qué puede hacer quien inicia sesión con él.'
  }
};

export const ACTOR_KIND_IDS = Object.keys(ACTOR_KINDS);

export const getActorKind = (actor) => (actor?.kind === 'software_role' ? 'software_role' : 'business');
export const isSoftwareRole = (actor) => getActorKind(actor) === 'software_role';
export const isBusinessActor = (actor) => getActorKind(actor) === 'business';

const norm = (value) => String(value || '').trim().toLowerCase();

// Clave estable para el RBAC del software ("Jefe de Caja" → "jefe_caja"); se puede sobrescribir a mano.
export function suggestRoleKey(name) {
  const stop = new Set(['de', 'del', 'al', 'la', 'el', 'los', 'las', 'y']);
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !stop.has(w))
    .join('_')
    .slice(0, 40);
}

export function normalizeActorKindFields(actor = {}) {
  const kind = getActorKind(actor);
  const usesSystem = kind === 'software_role' ? true : actor.usesSystem !== false;
  return {
    ...actor,
    kind,
    usesSystem,
    softwareRoleIds:
      kind === 'business' && usesSystem
        ? [...new Set((actor.softwareRoleIds || []).map(String).filter(Boolean))]
        : [],
    roleKey: kind === 'software_role' ? actor.roleKey || suggestRoleKey(actor.name) || null : null
  };
}

export function splitActorsByKind(actors = []) {
  const business = [];
  const softwareRoles = [];
  for (const actor of actors) (isSoftwareRole(actor) ? softwareRoles : business).push(actor);
  return { business, softwareRoles };
}

export function actorsUsingRole(roleId, actors = []) {
  return actors.filter((a) => isBusinessActor(a) && (a.softwareRoleIds || []).includes(roleId));
}

export function toggleRoleForActor(actor, roleId) {
  const current = actor.softwareRoleIds || [];
  const softwareRoleIds = current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId];
  return { ...actor, usesSystem: true, softwareRoleIds };
}

// Un actor previo a la distinción guardaba permisos de acceso: se propone su rol del software equivalente.
export function deriveSoftwareRoleFromActor(actor, { id, createdAt } = {}) {
  return normalizeActorKindFields({
    id,
    projectId: actor.projectId,
    kind: 'software_role',
    name: actor.name,
    category: actor.category,
    avatarIcon: 'admin_panel_settings',
    color: actor.color,
    description: `Acceso al software para ${actor.name}: ${actor.description || 'responsabilidades del actor del negocio.'}`,
    permissionLevel: actor.permissionLevel,
    systemAreas: [...(actor.systemAreas || [])],
    status: 'Activo',
    isPrimaryRole: false,
    createdAt
  });
}

const interfaceRoleNames = (item) =>
  (Array.isArray(item.roles) ? item.roles : item.role ? [item.role] : []).map((r) => String(r || '').trim()).filter(Boolean);

export function analyzeActorRoleMapping({ actors = [], interfaces = [], stories = [] } = {}) {
  const { business, softwareRoles } = splitActorsByKind(actors);
  const roleIds = new Set(softwareRoles.map((r) => r.id));
  const roleNames = new Set(softwareRoles.map((r) => norm(r.name)));
  const businessNames = new Set(business.map((a) => norm(a.name)));

  const actorsWithoutRole = business.filter((a) => a.usesSystem !== false && !(a.softwareRoleIds || []).length);
  const actorsOutsideSystem = business.filter((a) => a.usesSystem === false);
  const brokenLinks = business.flatMap((a) =>
    (a.softwareRoleIds || []).filter((id) => !roleIds.has(id)).map((roleId) => ({ actorId: a.id, actorName: a.name, roleId }))
  );
  const rolesWithoutActor = softwareRoles.filter((r) => actorsUsingRole(r.id, business).length === 0);

  const usedOnScreens = new Set(interfaces.flatMap((item) => interfaceRoleNames(item).map(norm)));
  const rolesWithoutScreens = softwareRoles.filter((r) => !usedOnScreens.has(norm(r.name)));
  // Una pantalla la ve quien inicia sesión: si la asigna a un actor sin rol del software, falta modelar el acceso.
  const screensWithBusinessActor = interfaces.flatMap((item) =>
    interfaceRoleNames(item)
      .filter((name) => businessNames.has(norm(name)) && !roleNames.has(norm(name)))
      .map((name) => ({ interfaceId: item.id, title: item.title, roleName: name }))
  );
  // Las historias se narran desde quien obtiene el valor: un actor del negocio, o un rol si es tarea técnica.
  const storyRoles = new Set(stories.map((s) => norm(s.role)).filter(Boolean));

  const legacyActorsWithAccess = actorsWithoutRole.filter((a) => a.permissionLevel && (a.systemAreas || []).length);

  const systemActors = business.length - actorsOutsideSystem.length;
  const mappedPct = systemActors > 0 ? Math.round(((systemActors - actorsWithoutRole.length) / systemActors) * 100) : 100;

  return {
    counts: {
      businessActors: business.length,
      softwareRoles: softwareRoles.length,
      actorsOutsideSystem: actorsOutsideSystem.length,
      storyRolesUsed: storyRoles.size
    },
    mappedPct,
    actorsWithoutRole,
    actorsOutsideSystem,
    rolesWithoutActor,
    rolesWithoutScreens,
    screensWithBusinessActor,
    brokenLinks,
    legacyActorsWithAccess,
    hasIssues:
      actorsWithoutRole.length + rolesWithoutActor.length + brokenLinks.length + screensWithBusinessActor.length > 0
  };
}
