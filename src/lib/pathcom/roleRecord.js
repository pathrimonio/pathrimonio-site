import { findSameActor, pickPrimaryActor } from './actorMerge.js';

const TOOL = 'sdd_intelligence_tool';
const OPERATION = 'register_missing_actor';
const DEFAULT_PERMISSION = 'Operación Estándar';
const PLACEHOLDER_DESCRIPTION = /^Rol formalizado desde auditoría Pathcom \([^)]*\)\.?$/;

const fail = (code, error, extra = {}) => ({ ok: false, code, tool_name: TOOL, operation: OPERATION, error, ...extra });
const done = (summary, data) => ({ ok: true, tool_name: TOOL, operation: OPERATION, summary, data });
const cleanList = (value) => (Array.isArray(value) ? value : value ? [value] : []).map((v) => String(v).trim()).filter(Boolean);

function missingFields(existing, args) {
  const description = String(args.description || '').trim();
  const areas = cleanList(args.system_areas);
  const permission = String(args.permission_level || '').trim();
  const current = String(existing.description || '').trim();
  const patch = {};
  if (description && (!current || PLACEHOLDER_DESCRIPTION.test(current))) patch.description = description;
  if (areas.length && !(existing.systemAreas || []).length) patch.systemAreas = areas;
  if (permission && permission !== DEFAULT_PERMISSION && [undefined, null, '', DEFAULT_PERMISSION].includes(existing.permissionLevel)) patch.permissionLevel = permission;
  return patch;
}

// La ficha se guarda con upsert: un id repetido no falla, reemplaza el rol de otro.
const makeActorId = () => `ACT-${new Date().getUTCFullYear()}-${globalThis.crypto.randomUUID().slice(0, 13).toUpperCase()}`;

const FIELD_LABELS = { description: 'descripción', systemAreas: 'áreas', permissionLevel: 'nivel de permiso' };

/** Registra la ficha de un rol. Si ya existe no crea otra: solo completa lo que tenía vacío. */
export async function handleRegisterRole({ actor, args = {}, repo }) {
  const name = String(args.name || args.role_name || '').trim();
  const projectId = String(args.project_id || '').trim();
  if (!name || !projectId) return fail('VALIDATION_ERROR', 'Se requieren project_id y name para registrar la ficha formal del rol.');
  if (!repo.upsertActorRecord) return fail('UNSUPPORTED_REPO', 'El repositorio actual no soporta escritura directa de actores.');

  const save = async (record) => {
    let saved;
    try {
      saved = await repo.upsertActorRecord(record, actor);
    } catch (err) {
      return { failure: fail('SAVE_FAILED', `No registré el rol «${name}». ${err?.message || ''}`.trim()) };
    }
    if (saved?.rbac_denied) {
      return { failure: fail('RBAC_FORBIDDEN', saved.error || 'No tienes permiso para modificar actores en este proyecto.', { rbac_denied: true }) };
    }
    return { saved };
  };

  const snapshot = !args.id && repo.listPortalWorkspaceSnapshot ? await repo.listPortalWorkspaceSnapshot({ projectId, actor }) : null;
  const same = findSameActor(snapshot?.actors, { name, kind: args.kind, projectId });
  if (same.length) {
    const existing = pickPrimaryActor(same, snapshot.businessFlows);
    const repeated = same.length > 1 ? ' Está repetido: puedo unificar sus fichas.' : '';
    const duplicateIds = same.length > 1 ? same.map((a) => a.id) : [];
    const patch = missingFields(existing, args);
    if (!Object.keys(patch).length) {
      return done(`El rol «${existing.name}» ya tenía ficha (${same.map((a) => a.id).join(', ')}): no creé otra.${repeated}`, {
        actor: existing,
        already_applied: true,
        duplicate_ids: duplicateIds
      });
    }
    const { saved, failure } = await save({ ...existing, ...patch });
    if (failure) return failure;
    const filled = Object.keys(patch).map((key) => FIELD_LABELS[key]).join(', ');
    return done(`Completé la ficha del rol «${existing.name}» (${existing.id}): ${filled}.${repeated}`, {
      actor: { ...existing, ...patch, ...saved },
      duplicate_ids: duplicateIds
    });
  }

  const { saved, failure } = await save({
    id: args.id || makeActorId(),
    projectId,
    name,
    kind: args.kind === 'software_role' ? 'software_role' : 'business',
    category: args.category || 'Operativo',
    permissionLevel: args.permission_level || DEFAULT_PERMISSION,
    systemAreas: cleanList(args.system_areas),
    description: args.description || `Rol formalizado desde auditoría Pathcom (${name}).`,
    status: 'Activo'
  });
  if (failure) return failure;
  return done(`Rol "${saved.name}" registrado formalmente en Actores & Roles (${saved.projectId || projectId}).`, { actor: saved });
}
