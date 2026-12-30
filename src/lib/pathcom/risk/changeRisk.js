import {
  SENSITIVE_ATTR_PATTERN,
  getInterfaceDataUsage,
  getProjectId,
  getTableAttrs,
  getTableName,
  isDeprecatedTable,
  jaccard,
  norm,
  splitRoleLabels,
  splitSchemaName,
  tokenize
} from '../intelligence/shared.js';
import { getActorKind } from '../../actors/actorKinds.js';
import { findFlowByRef } from '../flowRef.js';
import { planActorMerge } from '../actorMerge.js';
import { planRoleReassignment } from '../flowRoles.js';
import { analyzeDataModelPillar } from '../intelligence/dataModelPillar.js';

export const RISK_LEVELS = {
  bajo: { rank: 1, label: 'Bajo', weight: 5 },
  medio: { rank: 2, label: 'Medio', weight: 15 },
  alto: { rank: 3, label: 'Alto', weight: 30 },
  critico: { rank: 4, label: 'Crítico', weight: 50 }
};

export const RISK_CATEGORIES = {
  integridad_datos: 'Integridad de datos',
  seguridad_acceso: 'Seguridad y acceso',
  trazabilidad: 'Trazabilidad',
  continuidad: 'Continuidad del negocio',
  reversibilidad: 'Reversibilidad',
  exposicion_publica: 'Exposición pública',
  calidad_modelo: 'Calidad del modelo'
};

export const CHANGE_KINDS = {
  'actor.create': { label: 'Registrar actor o rol', reversible: true },
  'actor.delete': { label: 'Eliminar actor o rol', reversible: false },
  'actor.rename': { label: 'Renombrar actor o rol', reversible: true },
  'actor.merge': { label: 'Unificar fichas repetidas de un rol', reversible: false },
  'actor.permissions': { label: 'Cambiar permisos de un rol', reversible: true },
  'interface.bind_field': { label: 'Mostrar un dato en una interfaz', reversible: true },
  'interface.delete': { label: 'Eliminar interfaz', reversible: false },
  'data.set_foreign_key': { label: 'Agregar clave foránea', reversible: true },
  'data.set_primary_key': { label: 'Definir clave primaria', reversible: true },
  'data.deprecate_tables': { label: 'Retirar tablas redundantes', reversible: true },
  'data.drop_table': { label: 'Eliminar tabla', reversible: false },
  'data.drop_column': { label: 'Eliminar columna', reversible: false },
  'data.rename': { label: 'Renombrar tabla o columna', reversible: true },
  'data.change_type': { label: 'Cambiar tipo de columna', reversible: false },
  'flow.delete': { label: 'Eliminar proceso o flujo', reversible: false },
  'flow.reassign_role': { label: 'Cambiar el rol de un proceso', reversible: true },
  'flow.move': { label: 'Mover proceso o flujo a otro proyecto', reversible: true },
  'canvas.group_subprocesses': { label: 'Agrupar lienzos de Formalia como subprocesos', reversible: true },
  'rule.change': { label: 'Modificar regla de negocio', reversible: true },
  'rule.delete': { label: 'Eliminar regla de negocio', reversible: false },
  'story.delete': { label: 'Eliminar historia de usuario', reversible: false },
  'content.draft': { label: 'Guardar borrador de contenido', reversible: true },
  'content.publish': { label: 'Publicar contenido en el sitio', reversible: true },
  other: { label: 'Cambio del software', reversible: null }
};

export const PROPOSAL_CHANGE_TYPES = Object.keys(CHANGE_KINDS);

// Datos personales: mostrarlos en pantalla no rompe nada, pero amplía quién los ve (Ley 29733 / GDPR).
const PERSONAL_ATTR_PATTERN =
  /(email|correo|dni|documento|pasaporte|telefono|tel[eé]fono|phone|celular|direcci[oó]n|address|salari|sueldo|salary|\bruc\b|tarjeta|card|cuenta|iban|nacimiento|birth|ubicaci[oó]n|geo|lat|lng)/i;
const HIGH_PRIVILEGE_PATTERN = /(control\s+total|admin|super|full|todo)/i;

const levelRank = (level) => RISK_LEVELS[level]?.rank || 1;
const maxLevel = (a, b) => (levelRank(a) >= levelRank(b) ? a : b);
const bump = (level) => (level === 'bajo' ? 'medio' : level === 'medio' ? 'alto' : 'critico');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const IMPACT_NOUNS = [
  ['stories', 'historia', 'historias'],
  ['interfaces', 'pantalla', 'pantallas'],
  ['dataModels', 'tabla', 'tablas'],
  ['flows', 'proceso', 'procesos'],
  ['rules', 'regla', 'reglas'],
  ['actors', 'actor', 'actores']
];
const bareName = (name) => splitSchemaName(String(name || '')).bare;

// --- Contexto del proyecto -------------------------------------------------

function scopeWorkspace(workspace = {}, projectId) {
  const pid = projectId && projectId !== 'all' ? String(projectId) : null;
  const inScope = (item) => !pid || String(getProjectId(item, '')) === pid || !getProjectId(item, '');
  const pick = (key) => (Array.isArray(workspace[key]) ? workspace[key].filter(inScope) : []);
  return {
    actors: pick('actors'),
    stories: pick('stories'),
    interfaces: pick('interfaces'),
    dataModels: pick('dataModels'),
    flows: pick('businessFlows'),
    rules: pick('businessRules')
  };
}

const findActor = (ws, target = {}) =>
  ws.actors.find((a) => target.id && String(a.id) === String(target.id)) ||
  ws.actors.find((a) => target.name && norm(a.name) === norm(target.name)) ||
  null;

function findTable(ws, target = {}) {
  if (target.dataModelId) {
    const byId = ws.dataModels.find((t) => String(t.id) === String(target.dataModelId));
    if (byId) return byId;
  }
  const wanted = bareName(target.tableName);
  return wanted ? ws.dataModels.find((t) => norm(bareName(getTableName(t))) === norm(wanted)) || null : null;
}

const findInterface = (ws, target = {}) =>
  ws.interfaces.find((i) => target.interfaceId && String(i.id) === String(target.interfaceId)) ||
  ws.interfaces.find((i) => target.name && norm(i.title) === norm(target.name)) ||
  null;

function findFlow(ws, target = {}) {
  const byId = ws.flows.find((f) => target.id && String(f.id) === String(target.id));
  return byId ? { flow: byId, ambiguous: [] } : findFlowByRef(ws.flows, target.name);
}

const findRule = (ws, target = {}) =>
  ws.rules.find((r) => target.id && String(r.id) === String(target.id)) ||
  ws.rules.find((r) => target.name && (norm(r.name) === norm(target.name) || norm(r.code) === norm(target.name))) ||
  null;

const findStory = (ws, target = {}) => ws.stories.find((s) => target.id && String(s.id) === String(target.id)) || null;

const interfaceRoles = (iface) => (Array.isArray(iface.roles) ? iface.roles : splitRoleLabels(iface.role)).map((r) => String(r).trim());

const storiesForRole = (ws, name) => ws.stories.filter((s) => splitRoleLabels(s.role).some((r) => norm(r) === norm(name)));
const interfacesForRole = (ws, name) => ws.interfaces.filter((i) => interfaceRoles(i).some((r) => norm(r) === norm(name)));

const interfacesUsingTable = (ws, table) =>
  ws.interfaces.filter((i) =>
    getInterfaceDataUsage(i).some(
      (u) => (u.tableId && String(u.tableId) === String(table.id)) || norm(bareName(u.tableName)) === norm(bareName(getTableName(table)))
    )
  );

const interfacesUsingField = (ws, table, attribute) =>
  ws.interfaces.filter((i) =>
    getInterfaceDataUsage(i).some(
      (u) =>
        ((u.tableId && String(u.tableId) === String(table.id)) || norm(bareName(u.tableName)) === norm(bareName(getTableName(table)))) &&
        norm(u.attribute) === norm(attribute)
    )
  );

function inboundForeignKeys(ws, table, attribute = null) {
  const target = norm(bareName(getTableName(table)));
  const refs = [];
  for (const other of ws.dataModels) {
    if (String(other.id) === String(table.id)) continue;
    for (const attr of getTableAttrs(other)) {
      const match = String(attr.foreignKey || '').match(/^\s*([\w.]+)\s*\(\s*(\w+)\s*\)/);
      if (!match || norm(bareName(match[1])) !== target) continue;
      if (attribute && norm(match[2]) !== norm(attribute)) continue;
      refs.push({ tableName: getTableName(other), attribute: attr.name });
    }
  }
  return refs;
}

const flowsWithSteps = (ws, predicate) =>
  ws.flows
    .map((f) => ({ flow: f, steps: (f.steps || []).filter(predicate) }))
    .filter((entry) => entry.steps.length > 0);

const brief = {
  actor: (a) => ({ id: a.id, name: a.name }),
  story: (s) => ({ id: s.id, label: [s.role, s.action].filter(Boolean).join(': ').slice(0, 90) || s.id }),
  iface: (i) => ({ id: i.id, title: i.title || i.id }),
  table: (t) => ({ id: t.id, tableName: getTableName(t) }),
  flow: (f) => ({ id: f.id, name: f.name || f.code || f.id }),
  rule: (r) => ({ id: r.id, code: r.code, name: r.name || r.code || r.id })
};

// --- Evaluadores por tipo de cambio ----------------------------------------

function createCollector() {
  const risks = [];
  const impact = { actors: new Map(), stories: new Map(), interfaces: new Map(), dataModels: new Map(), flows: new Map(), rules: new Map() };
  return {
    risks,
    impact,
    add(severity, category, title, detail, mitigation) {
      risks.push({ id: `R${risks.length + 1}`, severity, category, title, detail, mitigation });
    },
    touch(key, items, map) {
      for (const item of items) impact[key].set(String(item.id), map(item));
    }
  };
}

function assessActorCreate(ws, change, c) {
  const name = String(change.target?.name || '').trim();
  const kind = change.target?.actorKind === 'software_role' ? 'software_role' : 'business';
  const sameKind = ws.actors.filter((a) => getActorKind(a) === kind);
  const exact = sameKind.find((a) => norm(a.name) === norm(name));
  if (exact) {
    c.add('medio', 'calidad_modelo', `Ya existe «${exact.name}»`, 'Registrarlo otra vez crea una ficha duplicada que divide historias y pantallas.', 'Edita la ficha existente en lugar de crear otra.');
    return { found: exact };
  }
  const similar = sameKind.filter((a) => jaccard(new Set(tokenize(a.name)), new Set(tokenize(name))) >= 0.65);
  if (similar.length) {
    c.add('medio', 'calidad_modelo', 'Posible duplicado', `Se parece a ${similar.map((a) => `«${a.name}»`).join(', ')}.`, 'Confirma que es un rol distinto o consolídalo con el existente.');
  }
  const screens = interfacesForRole(ws, name);
  const stories = storiesForRole(ws, name);
  c.touch('interfaces', screens, brief.iface);
  c.touch('stories', stories, brief.story);
  if (kind === 'software_role' && (!change.details?.permissionLevel || !(change.details?.systemAreas || []).length)) {
    c.add('medio', 'seguridad_acceso', 'Rol sin permisos acotados', 'Sin nivel de permiso o áreas, el rol queda con el acceso por defecto y nadie revisó qué debe ver.', 'Define nivel de permiso y áreas mínimas (menor privilegio) antes de asignarlo.');
  }
  if (kind === 'business' && screens.length) {
    c.add('bajo', 'calidad_modelo', 'Lo usan pantallas', `${plural(screens.length, 'pantalla lo asigna', 'pantallas lo asignan')}: quien inicia sesión es un rol del software.`, 'Regístralo como rol de usuario del software o vincúlalo a uno.');
  }
  return { found: null };
}

function assessActorDelete(ws, change, c) {
  const actor = findActor(ws, change.target);
  if (!actor) return { found: null };
  const isRole = getActorKind(actor) === 'software_role';
  const stories = storiesForRole(ws, actor.name);
  const screens = interfacesForRole(ws, actor.name);
  const steps = flowsWithSteps(ws, (s) => String(s.actorId) === String(actor.id));
  const mappedActors = isRole ? ws.actors.filter((a) => (a.softwareRoleIds || []).includes(actor.id)) : [];
  c.touch('actors', [actor, ...mappedActors], brief.actor);
  c.touch('stories', stories, brief.story);
  c.touch('interfaces', screens, brief.iface);
  c.touch('flows', steps.map((e) => e.flow), brief.flow);

  if (stories.length) {
    c.add('alto', 'trazabilidad', `${plural(stories.length, 'historia queda', 'historias quedan')} sin actor`, 'Las historias se narran desde este actor; sin ficha pierden su origen y prioridad.', 'Reasigna las historias a otro actor antes de eliminarlo.');
  }
  if (screens.length) {
    c.add(isRole ? 'alto' : 'medio', 'seguridad_acceso', `${plural(screens.length, 'pantalla pierde', 'pantallas pierden')} su rol de acceso`, 'Las pantallas quedan sin perfil autorizado: o nadie las ve o el guard de rutas queda abierto.', 'Asigna las pantallas a otro rol del software primero.');
  }
  if (isRole && mappedActors.length && screens.length) {
    c.add('critico', 'continuidad', `${plural(mappedActors.length, 'actor del negocio se queda', 'actores del negocio se quedan')} sin acceso`, `${mappedActors.map((a) => a.name).join(', ')} ${mappedActors.length === 1 ? 'inicia' : 'inician'} sesión con este rol.`, 'Crea o asigna el rol sustituto y migra a los usuarios antes de retirarlo.');
  }
  if (steps.length) {
    const count = steps.reduce((n, e) => n + e.steps.length, 0);
    c.add('alto', 'continuidad', `${plural(count, 'paso', 'pasos')} de proceso sin responsable`, `Afecta: ${steps.map((e) => e.flow.name).join(', ')}.`, 'Reasigna los pasos a otro actor en Procesos & Flujos.');
  }
  if (actor.assignedWorker) {
    c.add('medio', 'continuidad', 'Tiene una persona asignada', `${actor.assignedWorkerName || actor.assignedWorker} pierde su rol en el proyecto.`, 'Avísale y reasígnala a otro rol.');
  }
  c.add('alto', 'reversibilidad', 'No se puede deshacer desde Pathcom', 'Se pierde la ficha completa: permisos, áreas, responsable y vínculos.', 'Márcalo como Inactivo en vez de eliminarlo si aún hay dudas.');
  return { found: actor };
}

function assessActorRename(ws, change, c) {
  const actor = findActor(ws, change.target);
  if (!actor) return { found: null };
  const stories = storiesForRole(ws, actor.name);
  const screens = interfacesForRole(ws, actor.name);
  c.touch('actors', [actor], brief.actor);
  c.touch('stories', stories, brief.story);
  c.touch('interfaces', screens, brief.iface);
  if (stories.length + screens.length) {
    c.add('alto', 'trazabilidad', 'Referencias por nombre', `${plural(stories.length, 'historia', 'historias')} y ${plural(screens.length, 'pantalla', 'pantallas')} citan «${actor.name}» por texto y quedarían desvinculadas.`, 'Renombra también en historias e interfaces en el mismo cambio.');
  }
  if (getActorKind(actor) === 'software_role' && actor.roleKey) {
    c.add('medio', 'seguridad_acceso', 'Clave RBAC en uso', `Si cambia la clave «${actor.roleKey}», tokens, tablas de roles y guards deben actualizarse.`, 'Cambia solo el nombre visible y conserva la clave.');
  }
  return { found: actor };
}

function assessActorMerge(ws, change, c) {
  const { groups, notDuplicated, notFound, error } = planActorMerge({ workspace: ws, projectId: change.projectId, args: change.details?.args });
  if (error) return { found: null, blocked: error };
  for (const { name, keep, remove } of groups) {
    const ids = new Set([keep, ...remove].map((a) => String(a.id)));
    c.touch('actors', [keep, ...remove], brief.actor);
    c.touch('stories', storiesForRole(ws, name), brief.story);
    c.touch('interfaces', interfacesForRole(ws, name), brief.iface);
    c.touch('flows', ws.flows.filter((f) => ids.has(String(f.ownerActorId)) || (f.steps || []).some((s) => ids.has(String(s.actorId)))), brief.flow);
    c.add('medio', 'reversibilidad', `«${name}»: de ${remove.length + 1} fichas a 1`, `Queda ${keep.id} y se eliminan ${remove.map((a) => a.id).join(', ')}; la eliminación no se puede deshacer.`, 'Sus procesos y pantallas pasan a la ficha que queda y se conservan todas las descripciones.');
    const levels = [...new Set([keep, ...remove].map((a) => a.permissionLevel).filter(Boolean))];
    if (levels.length > 1) {
      c.add('medio', 'seguridad_acceso', `«${name}» tiene permisos distintos`, `Queda «${keep.permissionLevel || 'sin nivel'}» y se descarta ${levels.filter((l) => l !== keep.permissionLevel).map((l) => `«${l}»`).join(', ')}.`, 'Si no es el correcto, cámbialo después en Actores & Roles.');
    }
    const workers = new Set([keep, ...remove].map((a) => a.assignedWorker).filter(Boolean));
    if (workers.size > 1) {
      c.add('alto', 'continuidad', `«${name}» tiene más de una persona asignada`, 'Una ficha solo guarda un responsable: queda el de la ficha que se conserva.', 'Revisa el responsable en Actores & Roles después de unificar.');
    }
  }
  const skipped = [...notDuplicated, ...notFound];
  if (skipped.length) c.add('bajo', 'calidad_modelo', 'Sin fichas repetidas', `${skipped.map((n) => `«${n}»`).join(', ')} no se toca.`, 'Ninguna.');
  return { found: { id: groups[0].keep.id, name: groups.map((g) => g.name).join(', ') } };
}

function assessFlowReassignRole(ws, change, c) {
  const plan = planRoleReassignment({ workspace: ws, projectId: change.projectId, args: change.details?.args });
  if (plan.ambiguous) return { found: null, ambiguous: plan.ambiguous };
  if (plan.error) return { found: null, blocked: plan.error };
  c.touch('flows', [plan.flow], brief.flow);
  c.touch('actors', [plan.to], brief.actor);
  const steps = plan.changedSteps.map((s) => `${s.number}. ${s.label}`).join('; ');
  c.add('bajo', 'trazabilidad', `${plural(plan.changedSteps.length, 'paso cambia', 'pasos cambian')} a «${plan.to.name}»`, `${steps || 'Solo cambia el responsable del proceso'}.`, 'Puedes volver a cambiarlo desde Procesos & Flujos.');
  return { found: plan.flow };
}

function assessActorPermissions(ws, change, c) {
  const actor = findActor(ws, change.target);
  if (!actor) return { found: null };
  const mapped = ws.actors.filter((a) => (a.softwareRoleIds || []).includes(actor.id));
  const screens = interfacesForRole(ws, actor.name);
  c.touch('actors', [actor, ...mapped], brief.actor);
  c.touch('interfaces', screens, brief.iface);
  const proposed = String(change.details?.newValue || change.details?.description || '');
  if (HIGH_PRIVILEGE_PATTERN.test(proposed)) {
    c.add('alto', 'seguridad_acceso', 'Escalamiento de privilegios', 'El rol pasaría a un nivel de control amplio.', 'Aplica menor privilegio: concede solo las áreas necesarias y registra quién lo aprobó.');
  }
  c.add(mapped.length > 1 ? 'alto' : 'medio', 'seguridad_acceso', `Afecta a ${plural(mapped.length, 'actor', 'actores')} y ${plural(screens.length, 'pantalla', 'pantallas')}`, 'Todos los usuarios con este rol ganan o pierden acceso a la vez.', 'Prueba el cambio con un usuario de cada actor antes de publicarlo.');
  return { found: actor };
}

function assessBindField(ws, change, c) {
  const { interfaceId, tableName, attribute } = change.target || {};
  const iface = findInterface(ws, { interfaceId });
  const table = findTable(ws, { tableName, dataModelId: change.target?.dataModelId });
  if (iface) c.touch('interfaces', [iface], brief.iface);
  if (table) c.touch('dataModels', [table], brief.table);
  const roles = iface ? interfaceRoles(iface) : [];
  if (SENSITIVE_ATTR_PATTERN.test(attribute || '')) {
    c.add('critico', 'seguridad_acceso', 'Expone un secreto en pantalla', `«${tableName}.${attribute}» parece una credencial; nunca debe mostrarse.`, 'No lo vincules; muestra como mucho un indicador (p. ej. «contraseña definida»).');
  } else if (PERSONAL_ATTR_PATTERN.test(attribute || '')) {
    c.add(roles.length >= 3 ? 'alto' : 'medio', 'seguridad_acceso', 'Dato personal visible', `«${attribute}» lo verán ${roles.length ? roles.join(', ') : 'todos los roles de la pantalla'}.`, 'Enmascáralo o limítalo a los roles que lo necesitan (protección de datos personales).');
  }
  if (!iface) c.add('medio', 'calidad_modelo', 'Interfaz no encontrada', `No hay interfaz ${interfaceId || ''} en el proyecto.`, 'Verifica el id de la interfaz.');
  if (table && !getTableAttrs(table).some((a) => norm(a.name) === norm(attribute))) {
    c.add('medio', 'calidad_modelo', 'Columna fuera del modelo', `«${attribute}» no está en el modelado de ${getTableName(table)}.`, 'Agrégala primero al modelado de datos.');
  }
  if (table && isDeprecatedTable(table)) {
    c.add('medio', 'calidad_modelo', 'Tabla obsoleta', `${getTableName(table)} está marcada como obsoleta.`, 'Lee el dato desde la tabla canónica.');
  }
  return { found: iface };
}

function assessForeignKey(ws, change, c) {
  const table = findTable(ws, change.target);
  if (!table) return { found: null };
  c.touch('dataModels', [table], brief.table);
  const fk = String(change.target?.foreignKey || '');
  const match = fk.match(/^\s*([\w.]+)\s*\(\s*(\w+)\s*\)/);
  const refTable = match ? findTable(ws, { tableName: match[1] }) : null;
  c.add('medio', 'integridad_datos', 'Filas huérfanas', 'Si hay registros que no apuntan a una fila válida, la migración fallará o habrá que limpiarlos.', 'Valida huérfanos con un LEFT JOIN y define ON DELETE explícito antes de aplicar.');
  if (!match) {
    c.add('alto', 'calidad_modelo', 'Referencia inválida', `«${fk || 'sin referencia'}» no tiene el formato tabla(columna).`, 'Indica la referencia como tabla(columna).');
  } else if (!refTable) {
    c.add('alto', 'integridad_datos', 'Tabla referenciada inexistente', `${match[1]} no está en el modelado.`, 'Modela la tabla destino antes de la FK.');
  } else {
    c.touch('dataModels', [refTable], brief.table);
    const refAttr = getTableAttrs(refTable).find((a) => norm(a.name) === norm(match[2]));
    if (!refAttr || (!refAttr.isPrimary && !refAttr.isUnique)) {
      c.add('alto', 'integridad_datos', 'Destino sin clave única', `${match[1]}.${match[2]} no es PK ni UNIQUE: Postgres rechazará la FK.`, 'Apunta a la PK de la tabla destino.');
    }
    if (isDeprecatedTable(refTable)) {
      c.add('medio', 'calidad_modelo', 'Apunta a tabla obsoleta', `${getTableName(refTable)} está marcada como obsoleta.`, 'Apunta a la tabla canónica.');
    }
  }
  return { found: table };
}

function assessPrimaryKey(ws, change, c) {
  const table = findTable(ws, change.target);
  if (!table) return { found: null };
  c.touch('dataModels', [table], brief.table);
  const attrs = getTableAttrs(table);
  const current = attrs.find((a) => a.isPrimary);
  const attribute = change.target?.attribute;
  const inbound = inboundForeignKeys(ws, table);
  if (current && norm(current.name) !== norm(attribute)) {
    c.add(inbound.length ? 'critico' : 'alto', 'integridad_datos', `Ya tiene PK «${current.name}»`, `Cambiarla rompe ${plural(inbound.length, 'FK entrante', 'FKs entrantes')}${inbound.length ? `: ${inbound.map((r) => `${r.tableName}.${r.attribute}`).join(', ')}` : ''}.`, 'Agrega una restricción UNIQUE en vez de reemplazar la PK.');
  }
  const target = attrs.find((a) => norm(a.name) === norm(attribute));
  if (target?.isNullable || !target) {
    c.add('medio', 'integridad_datos', 'Nulos o duplicados', 'Si la columna tiene nulos o valores repetidos, la restricción fallará.', 'Revisa nulos y duplicados antes de migrar.');
  }
  return { found: table };
}

// Sin ids, la limpieza retira todas las redundantes retirables: se evalúan las mismas que tocará la herramienta.
function deprecableRedundantIds(ws) {
  const { redundantTables = [] } = analyzeDataModelPillar({ dataModels: ws.dataModels, interfaces: ws.interfaces });
  return redundantTables.filter((f) => f.safeToDeprecate || f.autoMigratable).map((f) => String(f.redundant.id));
}

function assessTableRemoval(ws, change, c, { drop }) {
  let ids = change.target?.dataModelIds?.length ? change.target.dataModelIds : [change.target?.dataModelId].filter(Boolean);
  const allRedundant = !drop && !ids.length && change.target?.scope === 'all_redundant';
  if (allRedundant) ids = deprecableRedundantIds(ws);
  const tables = ids.length
    ? ids.map((id) => findTable(ws, { dataModelId: id })).filter(Boolean)
    : allRedundant
      ? []
      : [findTable(ws, change.target)].filter(Boolean);
  if (!tables.length) {
    if (!allRedundant) return { found: null };
    c.add('bajo', 'calidad_modelo', 'Nada que retirar', 'No hay tablas redundantes que se puedan retirar sin migración manual.', 'Ninguna adicional.');
    return { found: { name: 'tablas redundantes' } };
  }
  let usedSomewhere = false;
  for (const table of tables) {
    const screens = interfacesUsingTable(ws, table);
    const inbound = inboundForeignKeys(ws, table);
    const steps = flowsWithSteps(ws, (s) => (s.dataModelIds || []).map(String).includes(String(table.id)));
    const rules = ws.rules.filter((r) => (r.linkedDataModelIds || []).map(String).includes(String(table.id)));
    c.touch('dataModels', [table], brief.table);
    c.touch('interfaces', screens, brief.iface);
    c.touch('flows', steps.map((e) => e.flow), brief.flow);
    c.touch('rules', rules, brief.rule);
    const name = getTableName(table);
    if (screens.length) {
      usedSomewhere = true;
      c.add(drop ? 'critico' : 'alto', 'continuidad', `${name}: ${plural(screens.length, 'pantalla la lee', 'pantallas la leen')}`, screens.map((s) => s.title).join(', '), 'Cambia esas interfaces a la tabla canónica antes de retirarla.');
    }
    if (inbound.length) {
      usedSomewhere = true;
      c.add(drop ? 'critico' : 'alto', 'integridad_datos', `${name}: ${plural(inbound.length, 'FK entrante', 'FKs entrantes')}`, inbound.map((r) => `${r.tableName}.${r.attribute}`).join(', '), 'Repunta las FKs a la tabla canónica primero.');
    }
    if (steps.length || rules.length) {
      usedSomewhere = true;
      c.add('medio', 'trazabilidad', `${name}: procesos y reglas la citan`, `${plural(steps.length, 'proceso', 'procesos')} y ${plural(rules.length, 'regla', 'reglas')} quedarían apuntando a una tabla retirada.`, 'Actualiza los pasos y reglas vinculados.');
    }
  }
  if (drop) {
    c.add(usedSomewhere ? 'critico' : 'alto', 'reversibilidad', 'Pérdida de datos', 'Eliminar la tabla borra sus filas; solo se recupera desde un respaldo.', 'Respáldala y márcala como obsoleta durante un ciclo antes de borrarla.');
  } else if (!usedSomewhere) {
    c.add('bajo', 'reversibilidad', 'Reversible', 'Solo cambia su estado a Obsoleto; los datos no se borran.', 'Puedes reactivarla desde Modelado de Datos.');
  }
  return { found: allRedundant ? { name: tables.map(getTableName).join(', ') } : tables[0] };
}

function assessColumnChange(ws, change, c, mode) {
  const table = findTable(ws, change.target);
  if (!table) return { found: null };
  const attribute = change.target?.attribute;
  const attr = getTableAttrs(table).find((a) => norm(a.name) === norm(attribute));
  c.touch('dataModels', [table], brief.table);
  if (!attribute) {
    const screens = interfacesUsingTable(ws, table);
    const inbound = inboundForeignKeys(ws, table);
    c.touch('interfaces', screens, brief.iface);
    if (screens.length || inbound.length) {
      c.add('alto', 'continuidad', 'Consultas por nombre', `${plural(screens.length, 'pantalla', 'pantallas')} y ${plural(inbound.length, 'FK', 'FKs')} usan «${getTableName(table)}».`, 'Haz el cambio en dos fases: crea una vista con el nombre anterior y migra los consumidores.');
    }
    return { found: table };
  }
  const screens = interfacesUsingField(ws, table, attribute);
  const inbound = inboundForeignKeys(ws, table, attribute);
  c.touch('interfaces', screens, brief.iface);
  const field = `${getTableName(table)}.${attribute}`;
  if (!attr) c.add('medio', 'calidad_modelo', 'Columna no modelada', `«${field}» no figura en el modelado.`, 'Verifica el nombre de la columna.');
  if (mode === 'drop') {
    if (attr?.isPrimary) c.add('critico', 'integridad_datos', 'Es la clave primaria', `Eliminar ${field} deja la tabla sin identidad.`, 'No la elimines; define otra PK primero si de verdad sobra.');
    if (inbound.length) c.add('critico', 'integridad_datos', `${plural(inbound.length, 'FK depende', 'FKs dependen')} de la columna`, inbound.map((r) => `${r.tableName}.${r.attribute}`).join(', '), 'Elimina o repunta esas FKs primero.');
    if (screens.length) c.add('alto', 'continuidad', `${plural(screens.length, 'pantalla la muestra', 'pantallas la muestran')}`, screens.map((s) => s.title).join(', '), 'Quita el campo de esas interfaces antes.');
    c.add('alto', 'reversibilidad', 'Pérdida de datos', 'Los valores de la columna se pierden al eliminarla.', 'Respalda la columna o renómbrala como obsoleta durante un ciclo.');
  } else if (mode === 'rename') {
    if (screens.length || inbound.length) {
      c.add('alto', 'continuidad', 'Consumidores por nombre', `${plural(screens.length, 'pantalla', 'pantallas')} y ${plural(inbound.length, 'FK', 'FKs')} usan «${field}».`, 'Migra en dos fases (columna nueva + copia + retiro) o actualiza todo en el mismo despliegue.');
    }
  } else if (mode === 'type') {
    c.add('alto', 'integridad_datos', 'Conversión con pérdida', `Cambiar el tipo de ${field} puede truncar o rechazar valores existentes.`, 'Prueba el CAST sobre una copia de los datos antes de migrar.');
    if (inbound.length || attr?.foreignKey) c.add('alto', 'integridad_datos', 'Participa en FKs', 'Ambos extremos de una FK deben tener el mismo tipo.', 'Cambia el tipo en ambos lados en la misma migración.');
    if (screens.length) c.add('medio', 'continuidad', 'Pantallas que lo muestran', screens.map((s) => s.title).join(', '), 'Revisa formatos y validaciones de esas pantallas.');
  }
  return { found: table };
}

function assessInterfaceDelete(ws, change, c) {
  const iface = findInterface(ws, change.target);
  if (!iface) return { found: null };
  c.touch('interfaces', [iface], brief.iface);
  for (const role of interfaceRoles(iface)) {
    const remaining = interfacesForRole(ws, role).filter((i) => String(i.id) !== String(iface.id));
    if (!remaining.length) {
      c.add('alto', 'continuidad', `«${role}» se queda sin pantallas`, 'Es la única interfaz de ese rol.', 'Reubica sus funciones en otra pantalla antes de eliminarla.');
    }
  }
  const steps = flowsWithSteps(ws, (s) => String(s.interfaceId) === String(iface.id));
  const rules = ws.rules.filter((r) => (r.linkedInterfaceIds || []).map(String).includes(String(iface.id)));
  c.touch('flows', steps.map((e) => e.flow), brief.flow);
  c.touch('rules', rules, brief.rule);
  if (steps.length) c.add('alto', 'continuidad', 'Pasos de proceso apuntan aquí', steps.map((e) => e.flow.name).join(', '), 'Asigna otra interfaz a esos pasos.');
  if (rules.length) c.add('medio', 'trazabilidad', `${plural(rules.length, 'regla', 'reglas')} se aplican en esta pantalla`, rules.map((r) => r.code || r.name).join(', '), 'Define dónde se aplicarán esas reglas.');
  const fields = getInterfaceDataUsage(iface);
  const onlyHere = fields.filter((u) => !ws.interfaces.some((o) => String(o.id) !== String(iface.id) && getInterfaceDataUsage(o).some((x) => norm(x.tableName) === norm(u.tableName) && norm(x.attribute) === norm(u.attribute))));
  if (onlyHere.length) c.add('medio', 'continuidad', `${plural(onlyHere.length, 'dato deja', 'datos dejan')} de mostrarse`, onlyHere.slice(0, 6).map((u) => `${u.tableName}.${u.attribute}`).join(', '), 'Muéstralos en otra interfaz si siguen siendo necesarios.');
  c.add('medio', 'reversibilidad', 'Se pierde la especificación', 'Capturas, hotspots y contenido de la ficha no se recuperan.', 'Exporta o archiva la ficha antes.');
  return { found: iface };
}

function assessFlowDelete(ws, change, c) {
  const { flow, ambiguous } = findFlow(ws, change.target);
  if (!flow) return { found: null, ambiguous };
  c.touch('flows', [flow], brief.flow);
  const implementers = ws.flows.filter((f) => String(f.implementsFlowId) === String(flow.id));
  c.touch('flows', implementers, brief.flow);
  if (implementers.length) c.add('alto', 'trazabilidad', 'Flujos de software lo implementan', implementers.map((f) => f.name).join(', '), 'Reasigna esos flujos a otro proceso de negocio.');
  if (flow.status === 'implemented') c.add('alto', 'continuidad', 'Proceso implementado', 'El software ya ejecuta este proceso; sin modelo, sus cambios futuros no tienen referencia.', 'Márcalo como Obsoleto en vez de eliminarlo.');
  c.add('medio', 'reversibilidad', 'Se pierde el diagrama', `${plural((flow.steps || []).length, 'paso', 'pasos')} y sus vínculos no se recuperan.`, 'Márcalo como Obsoleto para conservar el historial.');
  return { found: flow };
}

function assessFlowMove(ws, change, c) {
  const { flow, ambiguous } = findFlow(ws, change.target);
  if (!flow) return { found: null, ambiguous };
  c.touch('flows', [flow], brief.flow);
  const implementers = ws.flows.filter((f) => String(f.implementsFlowId) === String(flow.id));
  c.touch('flows', implementers, brief.flow);
  if (implementers.length) c.add('alto', 'trazabilidad', 'Flujos de software lo implementan', implementers.map((f) => f.name).join(', '), 'Muévelos también o enlázalos a otro proceso del proyecto.');
  if (flow.implementsFlowId) c.add('medio', 'trazabilidad', 'Pierde el proceso que implementa', 'En el proyecto destino queda sin proceso de negocio enlazado.', 'Enlázalo a un proceso del proyecto destino.');
  c.add('medio', 'trazabilidad', 'Cambia su código', `En el proyecto destino recibe un código nuevo; ${flow.code} deja de existir en el origen.`, 'Actualiza las referencias en documentos o tareas.');
  return { found: flow };
}

function assessCanvasGrouping(ws, change, c) {
  const { parents = 0, links = 0 } = change.details || {};
  c.add('bajo', 'reversibilidad', 'Cambia la jerarquía de lienzos', `${links} lienzo(s) pasan a ser subprocesos de ${parents} lienzo(s) principal(es). No se borra ningún lienzo.`, 'Se deshace desvinculando el subproceso desde el lienzo principal.');
  if (links > 20) c.add('medio', 'trazabilidad', 'Reorganización masiva', 'Muchos lienzos cambian de ubicación a la vez en el explorador de Formalia.', 'Revisa la lista de vínculos antes de confirmar.');
  return { found: null };
}

function assessRuleChange(ws, change, c, { remove }) {
  const rule = findRule(ws, change.target);
  if (!rule) return { found: null };
  c.touch('rules', [rule], brief.rule);
  const steps = flowsWithSteps(ws, (s) => (s.ruleIds || []).map(String).includes(String(rule.id)));
  const stories = ws.stories.filter((s) => (rule.linkedStoryIds || []).map(String).includes(String(s.id)));
  const screens = ws.interfaces.filter((i) => (rule.linkedInterfaceIds || []).map(String).includes(String(i.id)));
  c.touch('flows', steps.map((e) => e.flow), brief.flow);
  c.touch('stories', stories, brief.story);
  c.touch('interfaces', screens, brief.iface);
  const critical = ['permission', 'policy', 'constraint'].includes(rule.category);
  if (steps.length) c.add(remove ? 'alto' : 'medio', 'continuidad', 'Procesos la aplican', steps.map((e) => e.flow.name).join(', '), 'Revisa cada paso que la usa.');
  if (stories.length + screens.length) c.add('medio', 'trazabilidad', 'Historias y pantallas vinculadas', `${plural(stories.length, 'historia', 'historias')} y ${plural(screens.length, 'pantalla', 'pantallas')} implementan la regla.`, 'Actualiza sus criterios de aceptación.');
  if (critical) c.add('alto', 'seguridad_acceso', `Regla de tipo ${rule.category}`, 'Controla permisos, políticas o restricciones: cambiarla altera qué está permitido.', 'Valídala con el dueño del proceso y deja constancia de la decisión.');
  if (remove) c.add('medio', 'reversibilidad', 'Se pierde la regla', 'El enunciado y sus vínculos no se recuperan.', 'Márcala como Derogada en vez de eliminarla.');
  return { found: rule };
}

function assessStoryDelete(ws, change, c) {
  const story = findStory(ws, change.target);
  if (!story) return { found: null };
  c.touch('stories', [story], brief.story);
  const rules = ws.rules.filter((r) => (r.linkedStoryIds || []).map(String).includes(String(story.id)));
  const flows = ws.flows.filter((f) => (f.linkedStoryIds || []).map(String).includes(String(story.id)));
  c.touch('rules', rules, brief.rule);
  c.touch('flows', flows, brief.flow);
  if (rules.length || flows.length) c.add('medio', 'trazabilidad', 'Vinculada a reglas y procesos', `${plural(rules.length, 'regla', 'reglas')} y ${plural(flows.length, 'proceso', 'procesos')}.`, 'Mueve esos vínculos a otra historia.');
  if (/hecho|done|complet|implement/i.test(String(story.status || ''))) c.add('medio', 'trazabilidad', 'Historia ya implementada', 'El código existe pero pierde su especificación.', 'Archívala en vez de eliminarla.');
  return { found: story };
}

function assessContent(change, c) {
  if (change.kind === 'content.publish') {
    c.add('medio', 'exposicion_publica', 'Visible en pathrimonio.site', 'Tras aprobarse, el texto queda público e indexable.', 'Revisa datos de clientes, precios y promesas antes de aprobar.');
  } else {
    c.add('bajo', 'exposicion_publica', 'Solo borrador', 'La portada pública no cambia hasta aprobarse.', 'Revísalo antes de pedir publicación.');
  }
  return { found: null };
}

// Cambios descritos en lenguaje libre: se buscan menciones de entidades para estimar el impacto.
function assessGeneric(ws, change, c) {
  const text = norm(`${change.target?.name || ''} ${change.details?.description || ''}`);
  const mentioned = (label) => {
    const l = norm(label);
    return l.length > 2 && text.includes(l);
  };
  const actors = ws.actors.filter((a) => mentioned(a.name));
  const tables = ws.dataModels.filter((t) => mentioned(bareName(getTableName(t))));
  const screens = ws.interfaces.filter((i) => mentioned(i.title));
  c.touch('actors', actors, brief.actor);
  c.touch('dataModels', tables, brief.table);
  c.touch('interfaces', screens, brief.iface);
  c.add('medio', 'calidad_modelo', 'Cambio no tipificado', 'No pude asociarlo a una operación conocida; la evaluación se basa en las entidades mencionadas.', 'Describe el cambio indicando la entidad exacta (rol, tabla.columna, interfaz, regla o proceso).');
  if (/elimin|borr|quit|drop|delete/.test(text)) c.add('alto', 'reversibilidad', 'Implica eliminar algo', 'Las eliminaciones no se pueden deshacer desde Pathcom.', 'Prefiere marcar como obsoleto o inactivo.');
  return { found: null };
}

const ASSESSORS = {
  'actor.create': assessActorCreate,
  'actor.delete': assessActorDelete,
  'actor.rename': assessActorRename,
  'actor.merge': assessActorMerge,
  'actor.permissions': assessActorPermissions,
  'interface.bind_field': assessBindField,
  'interface.delete': assessInterfaceDelete,
  'data.set_foreign_key': assessForeignKey,
  'data.set_primary_key': assessPrimaryKey,
  'data.deprecate_tables': (ws, ch, c) => assessTableRemoval(ws, ch, c, { drop: false }),
  'data.drop_table': (ws, ch, c) => assessTableRemoval(ws, ch, c, { drop: true }),
  'data.drop_column': (ws, ch, c) => assessColumnChange(ws, ch, c, 'drop'),
  'data.rename': (ws, ch, c) => assessColumnChange(ws, ch, c, 'rename'),
  'data.change_type': (ws, ch, c) => assessColumnChange(ws, ch, c, 'type'),
  'flow.delete': assessFlowDelete,
  'flow.move': assessFlowMove,
  'flow.reassign_role': assessFlowReassignRole,
  'canvas.group_subprocesses': assessCanvasGrouping,
  'rule.change': (ws, ch, c) => assessRuleChange(ws, ch, c, { remove: false }),
  'rule.delete': (ws, ch, c) => assessRuleChange(ws, ch, c, { remove: true }),
  'story.delete': assessStoryDelete,
  'content.draft': (ws, ch, c) => assessContent(ch, c),
  'content.publish': (ws, ch, c) => assessContent(ch, c),
  other: assessGeneric
};

// Borrar o mover cambia lo que el usuario ve en otro lado: se pide confirmación aunque el riesgo sea bajo.
const ALWAYS_CONFIRM_KINDS = new Set(['flow.delete', 'flow.move', 'flow.reassign_role', 'actor.merge', 'canvas.group_subprocesses']);

// Las altas no tienen objetivo previo; el resto necesita encontrar la entidad para medir impacto.
const KINDS_WITHOUT_TARGET = new Set(['actor.create', 'interface.bind_field', 'content.draft', 'content.publish', 'canvas.group_subprocesses', 'other']);

function describeTarget(change, found) {
  const t = change.target || {};
  if (found) return found.name || found.title || getTableName(found) || found.code || found.id;
  if (t.tableName && t.attribute) return `${t.tableName}.${t.attribute}`;
  return t.name || t.tableName || t.interfaceId || (t.dataModelIds || []).join(', ') || t.id || '';
}

export function assessChangeRisk({ change, workspace = {} } = {}) {
  const kind = CHANGE_KINDS[change?.kind] ? change.kind : 'other';
  const normalized = { ...change, kind };
  const ws = scopeWorkspace(workspace, normalized.projectId);
  const collector = createCollector();
  const { found, ambiguous = [], blocked = null } = ASSESSORS[kind](ws, normalized, collector) || {};

  const targetFound = KINDS_WITHOUT_TARGET.has(kind) || Boolean(found);
  const candidates = ambiguous.map((item) => `${item.code || item.id} «${item.name}»`).join(', ');
  if (ambiguous.length) {
    collector.add('medio', 'calidad_modelo', 'Nombre repetido', `Hay ${ambiguous.length} con ese nombre (${candidates}); no evalué ninguno.`, 'Indica el código para evaluar el correcto.');
  } else if (blocked) {
    collector.add('medio', 'calidad_modelo', 'No se puede preparar', blocked, 'Corrige los datos del cambio y vuelve a pedirlo.');
  } else if (!targetFound) {
    collector.add('medio', 'calidad_modelo', 'Entidad no encontrada', `No encontré «${describeTarget(normalized, null) || 'el objetivo'}» en el proyecto; el impacto real puede ser mayor.`, 'Revisa el nombre o el id antes de aplicar el cambio.');
  }
  if (!collector.risks.length) {
    collector.add('bajo', 'calidad_modelo', 'Sin impactos detectados', 'No hay historias, pantallas, procesos ni datos que dependan de este cambio.', 'Ninguna adicional.');
  }

  const risks = collector.risks
    .map((r) => ({ ...r, categoryLabel: RISK_CATEGORIES[r.category] || r.category, severityLabel: RISK_LEVELS[r.severity].label }))
    .sort((a, b) => levelRank(b.severity) - levelRank(a.severity));
  let level = risks.reduce((acc, r) => maxLevel(acc, r.severity), 'bajo');
  // Varios riesgos altos a la vez suman exposición: se escala un nivel.
  if (level === 'alto' && risks.filter((r) => r.severity === 'alto').length >= 3) level = bump(level);
  const score = Math.min(100, risks.reduce((sum, r) => sum + RISK_LEVELS[r.severity].weight, 0));

  const impact = Object.fromEntries(Object.entries(collector.impact).map(([k, map]) => [k, [...map.values()]]));
  const impactCount = Object.values(impact).reduce((n, list) => n + list.length, 0);
  const targetLabel = describeTarget(normalized, found);
  const label = CHANGE_KINDS[kind].label;
  const impactParts = IMPACT_NOUNS.map(([key, one, many]) => [impact[key].length, one, many])
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => plural(n, one, many));

  let impactText = 'sin dependencias detectadas';
  if (impactParts.length) impactText = `impacta ${impactParts.join(', ')}`;
  else if (ambiguous.length) impactText = `impacto sin evaluar: hay ${ambiguous.length} con ese nombre (${candidates}), indica el código`;
  else if (!targetFound) impactText = 'impacto sin evaluar: no lo encontré en el proyecto';

  return {
    change: {
      kind,
      label,
      targetLabel,
      projectId: normalized.projectId || (found ? getProjectId(found, '') || null : null),
      description: normalized.details?.description || ''
    },
    level,
    levelLabel: RISK_LEVELS[level].label,
    score,
    reversible: CHANGE_KINDS[kind].reversible,
    requiresConfirmation: levelRank(level) >= RISK_LEVELS.alto.rank || ALWAYS_CONFIRM_KINDS.has(kind),
    targetFound,
    // Pedir «confirmo» sobre algo que no existe deja a la persona confirmando nada.
    blockedReason: blocked || (!targetFound && !ambiguous.length && ALWAYS_CONFIRM_KINDS.has(kind) ? `No encontré «${targetLabel || 'el objetivo'}» en el proyecto.` : null),
    ambiguousTargets: ambiguous.map((item) => ({ id: item.id, code: item.code || null, name: item.name })),
    impact,
    impactCount,
    risks,
    summary: `${label}${targetLabel ? ` «${targetLabel}»` : ''}: riesgo ${RISK_LEVELS[level].label.toLowerCase()} (${score}/100) · ${impactText}.`
  };
}

// --- Operaciones de Pathcom que cambian el software ------------------------

export function changeFromToolCall(toolName, operation, args = {}) {
  const projectId = args.project_id ? String(args.project_id) : null;
  if (toolName === 'sdd_intelligence_tool') {
    if (operation === 'register_missing_actor') {
      return {
        kind: 'actor.create',
        projectId,
        target: { name: args.name || args.role_name, actorKind: args.kind },
        details: { permissionLevel: args.permission_level, systemAreas: args.system_areas || [] }
      };
    }
    if (operation === 'merge_duplicate_actors') {
      return { kind: 'actor.merge', projectId, target: { name: [args.names || []].flat().join(', ') }, details: { args } };
    }
    if (operation === 'bind_data_to_interface') {
      return {
        kind: 'interface.bind_field',
        projectId,
        target: { interfaceId: args.interface_id, tableName: args.table_name, attribute: args.attribute, dataModelId: args.data_model_id }
      };
    }
    if (operation === 'apply_data_model_fix') {
      return {
        kind: args.fix_type === 'set_primary_key' ? 'data.set_primary_key' : 'data.set_foreign_key',
        projectId,
        target: { dataModelId: args.data_model_id, attribute: args.attribute, foreignKey: args.foreign_key }
      };
    }
    if (operation === 'cleanup_redundant_tables' && (args.apply === true || args.apply === 'true')) {
      const ids = Array.isArray(args.data_model_ids)
        ? args.data_model_ids
        : String(args.data_model_ids || '').split(',').map((v) => v.trim()).filter(Boolean);
      return { kind: 'data.deprecate_tables', projectId, target: ids.length ? { dataModelIds: ids } : { dataModelIds: [], scope: 'all_redundant' } };
    }
    return null;
  }
  if (toolName === 'flows_tool' && (operation === 'delete_flow' || operation === 'move_flow')) {
    return {
      kind: operation === 'delete_flow' ? 'flow.delete' : 'flow.move',
      projectId,
      target: { name: args.flow || args.code || args.name || null },
      details: operation === 'move_flow' ? { newValue: args.target_project_id || null, description: `Mover a ${args.target_project_id || '¿?'}` } : {}
    };
  }
  if (toolName === 'flows_tool' && operation === 'reassign_role') {
    return { kind: 'flow.reassign_role', projectId, target: { name: args.flow || args.code || null }, details: { args } };
  }
  if (toolName === 'formalia_canvas_tool' && operation === 'group_subprocesses') {
    const groups = Array.isArray(args.groups) && args.groups.length ? args.groups : [args];
    const links = groups.reduce((n, g) => n + (Array.isArray(g?.child_session_ids) ? g.child_session_ids.length : String(g?.child_session_ids || '').split(',').filter((v) => v.trim()).length), 0);
    return {
      kind: 'canvas.group_subprocesses',
      projectId,
      target: { name: groups.map((g) => g?.parent_session_id || g?.parent_query).filter(Boolean).join(', ') },
      details: { parents: groups.length, links, description: `Vincular ${links} lienzo(s) como subprocesos de ${groups.length} lienzo(s) principal(es)` }
    };
  }
  if (toolName === 'projects_ops_tool' && operation === 'update_project_draft') {
    return { kind: 'content.draft', projectId: args.project_id || args.id || null, target: { name: args.name || args.draft_name } };
  }
  if (toolName === 'site_cms_tool' && operation === 'create_section_draft') {
    return { kind: 'content.draft', projectId: args.project_id || args.id || null, target: { name: args.draft_name || args.name } };
  }
  if (toolName === 'site_cms_tool' && operation === 'request_publish') {
    return { kind: 'content.publish', projectId: args.project_id || args.id || null, target: { name: args.draft_name || args.name } };
  }
  return null;
}

// Cambio propuesto en lenguaje natural (assess_change): el LLM o el router lo tipifican con estos campos.
export function changeFromProposal(args = {}) {
  const kind = CHANGE_KINDS[args.change_type] ? args.change_type : 'other';
  const [tableFromDot, attrFromDot] = String(args.target || '').includes('.') ? String(args.target).split('.') : [];
  return {
    kind,
    projectId: args.project_id && args.project_id !== 'all' ? String(args.project_id) : null,
    target: {
      id: args.target_id || null,
      name: args.target || args.target_name || null,
      tableName: args.table_name || tableFromDot || (kind.startsWith('data.') ? args.target : null),
      attribute: args.attribute || attrFromDot || null,
      interfaceId: args.interface_id || args.target_id || null,
      dataModelId: args.data_model_id || null,
      foreignKey: args.foreign_key || null
    },
    details: { newValue: args.new_value || null, description: args.description || '' }
  };
}

export function formatRiskForChat(assessment, { maxRisks = 4 } = {}) {
  if (!assessment) return '';
  const lines = [`Riesgo ${assessment.levelLabel.toUpperCase()} (${assessment.score}/100) · ${assessment.reversible === false ? 'no reversible' : assessment.reversible ? 'reversible' : 'reversibilidad por confirmar'}`];
  for (const r of assessment.risks.slice(0, maxRisks)) {
    lines.push(`• [${r.severityLabel}] ${r.title}: ${r.detail} → ${r.mitigation}`);
  }
  if (assessment.risks.length > maxRisks) lines.push(`• +${assessment.risks.length - maxRisks} riesgo(s) más en Inteligencia → Riesgos & Decisiones.`);
  return lines.join('\n');
}

export const DECISION_STATUSES = {
  assessed: 'Evaluado (propuesta)',
  pending_confirmation: 'Esperando confirmación',
  executed: 'Ejecutado',
  confirmed_executed: 'Confirmado y ejecutado',
  cancelled: 'Cancelado',
  failed: 'Falló'
};

export function buildDecisionRecord({
  id,
  actor,
  assessment,
  toolName = null,
  operation = null,
  args = null,
  status,
  source = 'chat',
  resultSummary = null,
  now = new Date()
}) {
  const iso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  return {
    id,
    user_id: actor?.userId || null,
    user_name: actor?.userName || null,
    project_id: assessment.change.projectId || (args?.project_id && args.project_id !== 'all' ? String(args.project_id) : null),
    source,
    tool_name: toolName,
    operation,
    args,
    change_kind: assessment.change.kind,
    change_label: assessment.change.label,
    target_label: assessment.change.targetLabel || null,
    description: assessment.change.description || null,
    risk_level: assessment.level,
    risk_score: assessment.score,
    reversible: assessment.reversible,
    risks: assessment.risks,
    impact: assessment.impact,
    status,
    result_summary: resultSummary,
    created_at: iso,
    decided_at: status === 'assessed' || status === 'pending_confirmation' ? null : iso
  };
}
