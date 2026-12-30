import {
  FLOW_KINDS,
  RULE_CATEGORIES,
  RULE_CODE_PREFIX,
  STEP_TYPES,
  createStep,
  nextCode,
  normalizeFlow,
  normalizeRule
} from '../flows/flowModel.js';
import { findFlowByRef } from './flowRef.js';
import { planRoleReassignment } from './flowRoles.js';

const TOOL = 'flows_tool';
const MAX_STEPS = 40;
const FLOWS_PAGE_SIZE = 40;

export const FLOWS_CHANGED_EVENT = 'pathrimonio:flows-changed';

const norm = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

const fail = (operation, code, error) => ({ ok: false, code, tool_name: TOOL, operation, error });

const asList = (value) => (Array.isArray(value) ? value : value ? [value] : []);

function makeResolver(items, keys) {
  const index = new Map();
  for (const item of items || []) {
    for (const key of keys) {
      const k = norm(item?.[key]);
      if (k && !index.has(k)) index.set(k, item);
    }
  }
  return (name) => index.get(norm(name)) || null;
}

const bareTableName = (value) => norm(value).split('.').pop();

// El modelo escribe «users» aunque la tabla esté registrada como «sihay.users». Si dos esquemas la comparten no se adivina.
function makeTableResolver(models) {
  const exact = makeResolver(models, ['tableName', 'name', 'id']);
  return (name) => {
    const found = exact(name);
    if (found) return found;
    const candidates = models.filter((m) => bareTableName(m.tableName) === bareTableName(name));
    return candidates.length === 1 ? candidates[0] : null;
  };
}

// El propio software no es un rol: que ejecute un paso no significa que falte una ficha.
const isTheSystem = (name) => /^(el\s+|la\s+)?(sistema|software|aplicacion|app|plataforma|backend|servidor)(\s|$)/.test(norm(name));

function buildResolvers(workspace, projectId) {
  const inProject = (item) => !item?.projectId || String(item.projectId) === String(projectId);
  return {
    actor: makeResolver((workspace.actors || []).filter(inProject), ['name', 'id']),
    iface: makeResolver((workspace.interfaces || []).filter(inProject), ['title', 'name', 'id']),
    table: makeTableResolver((workspace.dataModels || []).filter(inProject)),
    rule: makeResolver((workspace.businessRules || []).filter(inProject), ['code', 'name', 'id', 'statement']),
    flow: makeResolver((workspace.businessFlows || []).filter(inProject), ['code', 'name', 'id'])
  };
}

/**
 * Convierte la descripción que arma el agente (pasos en lenguaje natural con nombres de roles, pantallas y tablas)
 * en un flujo del portal con ids enlazados. Lo que no existe en el proyecto se informa en `unresolved`, no se inventa.
 */
export function buildFlowFromSpec({ spec = {}, projectId, workspace = {}, author = null }) {
  const kind = spec.kind === 'software' ? 'software' : 'business';
  const name = String(spec.name || '').trim();
  if (!name) throw Object.assign(new Error('Indica el nombre del proceso o flujo.'), { code: 'VALIDATION_ERROR' });
  const rawSteps = asList(spec.steps)
    .filter((s) => s && String(s.label || s.name || '').trim())
    .slice(0, MAX_STEPS);
  if (!rawSteps.length) {
    throw Object.assign(new Error('Describe al menos un paso del flujo.'), { code: 'VALIDATION_ERROR' });
  }

  const resolve = buildResolvers(workspace, projectId);
  const unresolved = { actors: new Set(), interfaces: new Set(), tables: new Set(), rules: new Set() };
  const lookup = (resolver, bucket, value) => {
    if (!value) return null;
    const found = resolver(value);
    if (!found && !(bucket === unresolved.actors && isTheSystem(value))) bucket.add(String(value).trim());
    return found?.id ? String(found.id) : null;
  };

  const defaultType = kind === 'software' ? 'system' : 'task';
  const steps = rawSteps.map((raw) =>
    createStep(STEP_TYPES[raw.type] ? raw.type : defaultType, {
      label: String(raw.label || raw.name).trim().slice(0, 140),
      description: String(raw.description || '').slice(0, 600),
      actorId: lookup(resolve.actor, unresolved.actors, raw.actor),
      interfaceId: lookup(resolve.iface, unresolved.interfaces, raw.interface),
      dataModelIds: asList(raw.tables).map((t) => lookup(resolve.table, unresolved.tables, t)).filter(Boolean),
      ruleIds: asList(raw.rules).map((r) => lookup(resolve.rule, unresolved.rules, r)).filter(Boolean)
    })
  );

  rawSteps.forEach((raw, i) => {
    if (steps[i].type === 'end') return;
    const explicit = asList(raw.next)
      .map((edge) => ({ to: steps[Number(edge?.step) - 1]?.id, label: String(edge?.label || '') }))
      .filter((edge) => edge.to && edge.to !== steps[i].id);
    steps[i].next = explicit.length ? explicit : steps[i + 1] ? [{ to: steps[i + 1].id, label: '' }] : [];
  });

  if (steps[0].type !== 'start') {
    const start = createStep('start', { label: String(spec.trigger_event || 'Inicio').slice(0, 140) });
    start.next = [{ to: steps[0].id, label: '' }];
    steps.unshift(start);
  }
  if (!steps.some((s) => s.type === 'end')) {
    const end = createStep('end', { label: String(spec.expected_outcome || 'Fin').slice(0, 140) });
    steps.filter((s) => s.next.length === 0).forEach((s) => {
      s.next = [{ to: end.id, label: '' }];
    });
    steps.push(end);
  }

  const sameKindInProject = (workspace.businessFlows || []).filter(
    (f) => String(f.projectId) === String(projectId) && f.kind === kind
  );
  // Pedirlo de nuevo con el mismo nombre refina el flujo existente en vez de duplicarlo.
  const existing = sameKindInProject.find((f) => norm(f.name) === norm(name)) || null;
  const businessInProject = (workspace.businessFlows || []).filter(
    (f) => String(f.projectId) === String(projectId) && f.kind === 'business'
  );
  const implementsFlow = kind === 'software' && spec.implements ? findFlowByRef(businessInProject, spec.implements).flow : null;

  const flow = normalizeFlow({
    ...(existing || {}),
    id: existing?.id,
    projectId,
    kind,
    code: existing?.code || nextCode(FLOW_KINDS[kind].codePrefix, sameKindInProject),
    name,
    objective: spec.objective ?? existing?.objective ?? '',
    module: spec.module || existing?.module || 'General',
    triggerEvent: spec.trigger_event ?? existing?.triggerEvent ?? '',
    expectedOutcome: spec.expected_outcome ?? existing?.expectedOutcome ?? '',
    ownerActorId: lookup(resolve.actor, unresolved.actors, spec.owner) || existing?.ownerActorId || null,
    status: existing?.status || 'draft',
    implementsFlowId: implementsFlow?.kind === 'business' ? implementsFlow.id : existing?.implementsFlowId || null,
    author: existing?.author || author,
    steps
  });

  return {
    flow,
    updated: Boolean(existing),
    implementsLabel: implementsFlow?.kind === 'business' ? `${implementsFlow.code} «${implementsFlow.name}»` : null,
    implementsMissing: kind === 'software' && spec.implements && implementsFlow?.kind !== 'business' ? String(spec.implements) : null,
    unresolved: Object.fromEntries(Object.entries(unresolved).map(([k, v]) => [k, [...v]]))
  };
}

export function buildRuleFromSpec({ spec = {}, projectId, workspace = {}, author = null }) {
  // Los modelos a veces mandan el enunciado como description o usan el código como nombre.
  const statement = String(spec.statement || spec.description || spec.content || '').trim();
  const givenName = String(spec.name || '').trim();
  const name = !givenName || /^RN-\d+$/i.test(givenName) ? statement.split(/[.:;]/)[0].slice(0, 80).trim() : givenName;
  if (!name || !statement) {
    throw Object.assign(new Error('Una regla necesita un enunciado (statement) y, de preferencia, un nombre corto.'), { code: 'VALIDATION_ERROR' });
  }
  const rules = (workspace.businessRules || []).filter((r) => String(r.projectId) === String(projectId));
  const existing = rules.find((r) => norm(r.name) === norm(name)) || null;
  return {
    rule: normalizeRule({
      ...(existing || {}),
      projectId,
      code: existing?.code || nextCode(RULE_CODE_PREFIX, rules),
      name,
      statement,
      category: RULE_CATEGORIES[spec.category] ? spec.category : existing?.category || 'validation',
      status: existing?.status || 'active',
      source: spec.source || existing?.source || 'Pathcom',
      author: existing?.author || author
    }),
    updated: Boolean(existing)
  };
}

function describeUnresolved(unresolved) {
  const labels = { actors: 'roles sin ficha', interfaces: 'pantallas no registradas', tables: 'tablas no modeladas', rules: 'reglas no catalogadas' };
  const parts = Object.entries(unresolved)
    .filter(([, list]) => list.length)
    .map(([key, list]) => `${labels[key]}: ${list.slice(0, 6).join(', ')}`);
  return parts.length ? ` Sin enlazar (${parts.join('; ')}).` : '';
}

function summarizeCatalog(workspace, projectId) {
  const inProject = (item) => String(item?.projectId) === String(projectId);
  const pick = (list, key, limit = 60) => (list || []).filter(inProject).map((x) => x[key]).filter(Boolean).slice(0, limit);
  return {
    actors: pick(workspace.actors, 'name'),
    interfaces: pick(workspace.interfaces, 'title'),
    tables: pick(workspace.dataModels, 'tableName', 250),
    rules: (workspace.businessRules || []).filter(inProject).map((r) => `${r.code} ${r.name}`).slice(0, 60)
  };
}

async function loadWorkspace(repo, actor, projectId) {
  if (!repo?.listPortalWorkspaceSnapshot) return {};
  try {
    return (await repo.listPortalWorkspaceSnapshot({ projectId, actor })) || {};
  } catch {
    return {};
  }
}

/**
 * Procesos de negocio (PN), flujos de software (FS) y reglas (RN) del proyecto, creados o refinados desde el chat.
 */
export async function handleFlowsTool({ actor, operation, args = {}, repo }) {
  const projectId = args.project_id && args.project_id !== 'all' ? String(args.project_id) : null;
  if (!projectId) return fail(operation, 'PROJECT_REQUIRED', 'Elige un proyecto en el portal (o indícalo) para trabajar sus procesos y flujos.');
  const workspace = await loadWorkspace(repo, actor, projectId);
  const author = actor?.userName || actor?.userEmail || 'Pathcom';

  if (operation === 'list_flows') {
    const start = Math.max(0, Math.floor(Number(args.offset) || 0));
    const flows = (workspace.businessFlows || []).filter((f) => String(f.projectId) === projectId);
    const rules = (workspace.businessRules || []).filter((r) => String(r.projectId) === projectId);
    const byId = new Map(flows.map((f) => [f.id, f]));
    const describe = (f) => {
      const impl = f.implementsFlowId && byId.get(f.implementsFlowId);
      return `${f.code} «${f.name}» (${(f.steps || []).length} pasos${impl ? `, implementa ${impl.code}` : ''})`;
    };
    const business = flows.filter((f) => f.kind === 'business');
    const software = flows.filter((f) => f.kind === 'software');
    const roleNames = new Map((workspace.actors || []).map((a) => [String(a.id), a.name]));
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      summary:
        `Procesos de negocio: ${business.length ? business.map(describe).join('; ') : 'ninguno'}. ` +
        `Flujos de software: ${software.length ? software.map(describe).join('; ') : 'ninguno'}. ` +
        `Reglas: ${rules.length ? rules.map((r) => `${r.code} ${r.name}`).join('; ') : 'ninguna'}.`,
      data: {
        project_id: projectId,
        total: flows.length,
        next_offset: start + FLOWS_PAGE_SIZE < flows.length ? start + FLOWS_PAGE_SIZE : null,
        flows: flows.slice(start, start + FLOWS_PAGE_SIZE).map((f) => ({
          code: f.code,
          kind: f.kind,
          name: f.name,
          status: f.status,
          implements: f.implementsFlowId ? byId.get(f.implementsFlowId)?.code || null : null,
          steps: (f.steps || []).map((s) => `${STEP_TYPES[s.type]?.label || s.type}: ${s.label}${roleNames.has(String(s.actorId)) ? ` (rol: ${roleNames.get(String(s.actorId))})` : ''}`)
        })),
        rules: rules.map((r) => ({ code: r.code, name: r.name, statement: r.statement, category: r.category })),
        catalog: summarizeCatalog(workspace, projectId)
      }
    };
  }

  try {
    if (operation === 'create_flow') {
      if (!repo?.upsertBusinessFlow) return fail(operation, 'UNSUPPORTED_REPO', 'Este entorno no puede guardar procesos ni flujos.');
      const built = buildFlowFromSpec({ spec: args, projectId, workspace, author });
      const saved = await repo.upsertBusinessFlow(built.flow, actor);
      if (saved?.rbac_denied) return { ...fail(operation, 'RBAC_FORBIDDEN', saved.error), rbac_denied: true };
      const kindLabel = FLOW_KINDS[built.flow.kind].label.toLowerCase();
      const impl = built.implementsLabel
        ? ` Implementa ${built.implementsLabel}.`
        : built.implementsMissing
          ? ` No encontré el proceso de negocio «${built.implementsMissing}» para enlazarlo.`
          : '';
      return {
        ok: true,
        tool_name: TOOL,
        operation,
        summary: `${built.updated ? 'Actualicé' : 'Creé'} el ${kindLabel} ${built.flow.code} «${built.flow.name}» con ${built.flow.steps.length} pasos.${impl}${describeUnresolved(built.unresolved)} Está en Procesos & Flujos como borrador.`,
        data: {
          project_id: projectId,
          flow: { id: built.flow.id, code: built.flow.code, kind: built.flow.kind, name: built.flow.name, steps: built.flow.steps.map((s) => s.label) },
          updated: built.updated,
          unresolved: built.unresolved
        }
      };
    }

    if (operation === 'create_rule') {
      if (!repo?.upsertBusinessRule) return fail(operation, 'UNSUPPORTED_REPO', 'Este entorno no puede guardar reglas de negocio.');
      const built = buildRuleFromSpec({ spec: args, projectId, workspace, author });
      const saved = await repo.upsertBusinessRule(built.rule, actor);
      if (saved?.rbac_denied) return { ...fail(operation, 'RBAC_FORBIDDEN', saved.error), rbac_denied: true };
      return {
        ok: true,
        tool_name: TOOL,
        operation,
        summary: `${built.updated ? 'Actualicé' : 'Registré'} la regla ${built.rule.code} «${built.rule.name}» (${RULE_CATEGORIES[built.rule.category]}).`,
        data: { project_id: projectId, rule: { id: built.rule.id, code: built.rule.code, name: built.rule.name } }
      };
    }
    if (operation === 'reassign_role') {
      if (!repo?.upsertBusinessFlow) return fail(operation, 'UNSUPPORTED_REPO', 'Este entorno no puede guardar procesos ni flujos.');
      const plan = planRoleReassignment({ workspace, projectId, args });
      if (!plan.updated) return fail(operation, 'CHANGE_NOT_POSSIBLE', plan.error || 'Hay varios procesos con ese nombre: indica el código.');
      const saved = await repo.upsertBusinessFlow(normalizeFlow(plan.updated), actor);
      if (saved?.rbac_denied) return { ...fail(operation, 'RBAC_FORBIDDEN', saved.error), rbac_denied: true };
      const steps = plan.changedSteps.map((s) => `${s.number}. ${s.label}`);
      return {
        ok: true,
        tool_name: TOOL,
        operation,
        summary: `En ${flowLabel(plan.flow)} puse a «${plan.to.name}»${plan.fromName ? ` en lugar de «${plan.fromName}»` : ''}${steps.length ? ` en ${steps.length} paso(s): ${steps.join('; ')}` : ' como responsable del proceso'}.`,
        data: { project_id: projectId, flow: { id: plan.flow.id, code: plan.flow.code, name: plan.flow.name }, role: plan.to.name, changed_steps: plan.changedSteps }
      };
    }
    if (operation === 'delete_flow' || operation === 'move_flow') {
      return await removeOrMoveFlow({ actor, operation, args, repo, projectId, workspace, author });
    }
  } catch (err) {
    return fail(operation, err?.code || 'FLOWS_ERROR', err?.message || 'No se pudo guardar.');
  }

  return fail(operation, 'UNKNOWN_OPERATION', 'Operación no soportada.');
}

const flowLabel = (flow) => `${flow.code} «${flow.name}»`;

// El usuario nombra el proyecto destino como lo ve («SiHay»); se valida contra los proyectos a los que tiene acceso
// para no dejar un proceso colgado de un id inexistente.
async function resolveProject(repo, actor, ref) {
  const projects = (await loadWorkspace(repo, actor, 'all')).projects || [];
  const wanted = norm(ref);
  const project =
    projects.find((p) => norm(p.id) === wanted) ||
    projects.find((p) => [p.name, p.shortName, p.short_name].some((n) => n && norm(n) === wanted)) ||
    projects.find((p) => [p.name, p.shortName, p.short_name].some((n) => n && norm(n).includes(wanted))) ||
    null;
  return { project, available: projects.map((p) => p.shortName || p.short_name || p.name || p.id).slice(0, 12) };
}

// Los flujos de software que implementaban el proceso quedan sin enlace en vez de apuntar a un id que ya no existe.
async function unlinkImplementers({ repo, actor, flows, flowId }) {
  const implementers = flows.filter((f) => f.implementsFlowId === flowId);
  for (const f of implementers) await repo.upsertBusinessFlow(normalizeFlow({ ...f, implementsFlowId: null }), actor);
  return implementers;
}

async function removeOrMoveFlow({ actor, operation, args, repo, projectId, workspace, author }) {
  if (!repo?.deleteBusinessFlow || !repo?.upsertBusinessFlow) return fail(operation, 'UNSUPPORTED_REPO', 'Este entorno no puede borrar ni mover procesos.');
  const flows = (workspace.businessFlows || []).filter((f) => String(f.projectId) === projectId);
  const { flow, ambiguous } = findFlowByRef(flows, args.flow || args.code || args.name);
  if (!flow) {
    return ambiguous.length
      ? fail(operation, 'AMBIGUOUS_FLOW', `Hay ${ambiguous.length} procesos con ese nombre (${ambiguous.map(flowLabel).join(', ')}). Indica el código.`)
      : fail(operation, 'FLOW_NOT_FOUND', `No encontré «${args.flow || args.code || args.name || ''}» en el proyecto ${projectId}.`);
  }

  if (operation === 'delete_flow') {
    const deleted = await repo.deleteBusinessFlow(flow, actor);
    if (deleted?.rbac_denied) return { ...fail(operation, 'RBAC_FORBIDDEN', deleted.error), rbac_denied: true };
    const unlinked = await unlinkImplementers({ repo, actor, flows, flowId: flow.id });
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      summary: `Eliminé ${flowLabel(flow)} del proyecto ${projectId}.${unlinked.length ? ` ${unlinked.map(flowLabel).join(', ')} ${unlinked.length > 1 ? 'quedaron' : 'quedó'} sin proceso de negocio enlazado.` : ''}`,
      data: { project_id: projectId, deleted: { id: flow.id, code: flow.code, name: flow.name }, unlinked: unlinked.map((f) => f.code) }
    };
  }

  const targetRef = String(args.target_project_id || '').trim();
  if (!targetRef || targetRef === 'all') return fail(operation, 'TARGET_REQUIRED', 'Indica a qué proyecto mover el proceso.');
  const { project: targetProject, available } = await resolveProject(repo, actor, targetRef);
  if (!targetProject) {
    return fail(operation, 'PROJECT_NOT_FOUND', `No encontré el proyecto «${targetRef}». Proyectos disponibles: ${available.join(', ') || 'ninguno'}.`);
  }
  const targetProjectId = String(targetProject.id);
  if (targetProjectId === projectId) return fail(operation, 'SAME_PROJECT', `${flowLabel(flow)} ya está en ${projectId}.`);
  const targetWorkspace = await loadWorkspace(repo, actor, targetProjectId);
  const targetFlows = (targetWorkspace.businessFlows || []).filter((f) => String(f.projectId) === targetProjectId);
  const moved = normalizeFlow({
    ...flow,
    id: undefined,
    projectId: targetProjectId,
    code: nextCode(FLOW_KINDS[flow.kind].codePrefix, targetFlows.filter((f) => f.kind === flow.kind)),
    implementsFlowId: null,
    author: flow.author || author
  });
  const saved = await repo.upsertBusinessFlow(moved, actor);
  if (saved?.rbac_denied) return { ...fail(operation, 'RBAC_FORBIDDEN', saved.error), rbac_denied: true };
  const deleted = await repo.deleteBusinessFlow(flow, actor);
  if (deleted?.rbac_denied) {
    await repo.deleteBusinessFlow(moved, actor);
    return { ...fail(operation, 'RBAC_FORBIDDEN', deleted.error), rbac_denied: true };
  }
  const unlinked = await unlinkImplementers({ repo, actor, flows, flowId: flow.id });
  return {
    ok: true,
    tool_name: TOOL,
    operation,
    summary: `Moví ${flowLabel(flow)} de ${projectId} a ${targetProjectId}, donde quedó como ${moved.code}.${unlinked.length ? ` En ${projectId}, ${unlinked.map(flowLabel).join(', ')} ${unlinked.length > 1 ? 'quedaron' : 'quedó'} sin proceso de negocio enlazado.` : ''}`,
    data: {
      project_id: projectId,
      target_project_id: targetProjectId,
      moved: { from: flow.code, to: moved.code, id: moved.id, name: flow.name },
      unlinked: unlinked.map((f) => f.code)
    }
  };
}
