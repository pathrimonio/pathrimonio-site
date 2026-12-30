import { getActorKind } from '../actors/actorKinds.js';
import { norm } from './intelligence/shared.js';

const asList = (value) => (Array.isArray(value) ? value : String(value || '').split(',')).map((v) => String(v).trim()).filter(Boolean);
const sameProject = (projectId) => (item) => String(item?.projectId) === String(projectId);

const countFlowRefs = (actorId, flows = []) =>
  flows.reduce(
    (n, f) => n + (String(f.ownerActorId) === String(actorId) ? 1 : 0) + (f.steps || []).filter((s) => String(s.actorId) === String(actorId)).length,
    0
  );

/** Entre fichas repetidas, la que más procesos usan; a igualdad, la mejor descrita. */
export function pickPrimaryActor(actors = [], flows = []) {
  const score = (a) => [countFlowRefs(a.id, flows), String(a.description || '').length];
  return [...actors].sort((a, b) => {
    const [refsA, textA] = score(a);
    const [refsB, textB] = score(b);
    return refsB - refsA || textB - textA || String(a.id).localeCompare(String(b.id));
  })[0] || null;
}

/** Un actor del negocio y un rol del software pueden llamarse igual: solo es la misma ficha si coincide el tipo. */
export const findSameActor = (actors = [], { name, kind, projectId }) => {
  const wantedKind = kind === 'software_role' ? 'software_role' : 'business';
  return actors.filter(sameProject(projectId)).filter((a) => getActorKind(a) === wantedKind && norm(a.name) === norm(name));
};

function mergedFields(keep, removed) {
  const patch = {};
  const descriptions = [keep, ...removed].map((a) => String(a.description || '').trim()).filter(Boolean);
  const description = [...new Set(descriptions)].join('\n');
  if (description !== String(keep.description || '').trim()) patch.description = description;
  if (!(keep.systemAreas || []).length) {
    const areas = [...new Set(removed.flatMap((a) => a.systemAreas || []))];
    if (areas.length) patch.systemAreas = areas;
  }
  const roleIds = [...new Set([keep, ...removed].flatMap((a) => a.softwareRoleIds || []))];
  if (roleIds.length > (keep.softwareRoleIds || []).length) patch.softwareRoleIds = roleIds;
  const staffed = removed.find((a) => a.assignedWorker);
  if (!keep.assignedWorker && staffed) {
    patch.assignedWorker = staffed.assignedWorker;
    patch.assignedWorkerName = staffed.assignedWorkerName || null;
  }
  return patch;
}

/**
 * Agrupa las fichas con el mismo nombre y tipo. Sin `names`, todas las repetidas del proyecto.
 * La usan el control de riesgo y la herramienta: así se confirma exactamente lo que se aplica.
 */
export function planActorMerge({ workspace = {}, projectId, args = {} }) {
  if (!projectId || projectId === 'all') return { groups: [], notDuplicated: [], notFound: [], error: 'Elige un proyecto en el selector para preparar este cambio.' };
  const actors = (workspace.actors || []).filter(sameProject(projectId));
  const flows = (workspace.businessFlows || workspace.flows || []).filter(sameProject(projectId));
  const names = asList(args.names);
  const keepIds = new Set(asList(args.keep_ids));

  const byKey = new Map();
  for (const a of actors) {
    const key = `${getActorKind(a)}|${norm(a.name)}`;
    byKey.set(key, [...(byKey.get(key) || []), a]);
  }
  const wanted = new Set(names.map(norm));
  const groups = [...byKey.values()]
    .filter((list) => list.length > 1 && (!wanted.size || wanted.has(norm(list[0].name))))
    .map((list) => {
      const keep = list.find((a) => keepIds.has(String(a.id))) || pickPrimaryActor(list, flows);
      const remove = list.filter((a) => a !== keep);
      return { name: keep.name, keep, remove, patch: mergedFields(keep, remove) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const grouped = new Set(groups.map((g) => norm(g.name)));
  const existing = new Set(actors.map((a) => norm(a.name)));
  const notDuplicated = names.filter((n) => !grouped.has(norm(n)) && existing.has(norm(n)));
  const notFound = names.filter((n) => !existing.has(norm(n)));

  let error = null;
  if (!groups.length) {
    if (notFound.length) error = `No hay ninguna ficha llamada ${notFound.map((n) => `«${n}»`).join(', ')} en Actores & Roles.`;
    else if (notDuplicated.length) error = `${notDuplicated.map((n) => `«${n}»`).join(', ')} tiene una sola ficha: no hay nada que unificar. Solo puedo unificar fichas con el mismo nombre y tipo.`;
    else error = 'No hay fichas repetidas (mismo nombre y tipo) en Actores & Roles.';
  }
  return { groups, notDuplicated, notFound, error };
}
