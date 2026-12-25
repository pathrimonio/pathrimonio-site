import { GraphPatchOpSchema, applyGraphPatches } from './schema.js';
import { NOTE_KINDS, NOTE_KIND_PLURALS, cleanText, foldText, missingDetailPatches, uncoveredNotePatches } from './stepDetails.js';
import { readUserMessage, summarizeUserMessage } from './messageIntake.js';
import { formaliaSessionToFlow, formaliaSessionToSoftwareFlow } from '../flows/formaliaImport.js';
import { STEP_TYPES } from '../flows/flowModel.js';
import { parseFlowText } from '../flows/flowText.js';

export const PROPOSAL_STATUS = {
  PENDING: 'pending',
  APPLIED: 'applied',
  DISCARDED: 'discarded',
  SUPERSEDED: 'superseded'
};

const CHANNEL_LABELS = {
  whatsapp: 'WhatsApp',
  excel_manual: 'Excel manual',
  cuaderno_papel: 'Cuaderno / papel',
  correo: 'Correo',
  llamada: 'Llamada',
  sistema_externo: 'Sistema externo',
  presencial: 'Presencial',
  web_portal: 'Portal web',
  app_movil: 'App móvil'
};

const GRAPH_STEP_TYPES = {
  TRIGGER: 'Inicio',
  TASK: 'Tarea',
  GATEWAY_OR_APPROVAL: 'Decisión o aprobación',
  NOTIFICATION: 'Notificación',
  END: 'Fin',
  SUBPROCESS: 'Subproceso'
};

const ACTOR_TYPES = {
  EXTERNAL_CUSTOMER: 'Cliente externo',
  INTERNAL_ADMIN_ROLE: 'Rol interno',
  EXTERNAL_PARTNER: 'Aliado externo',
  AUTOMATED_SYSTEM: 'Sistema automático'
};

const CATEGORY_LABELS = { estrategico: 'Estratégico', operativo_core: 'Operativo', soporte: 'Soporte' };

// `compare` permite comparar por identidad lo que se muestra con nombres: renombrar un paso no marca como
// cambiados a todos los que apuntan a él.
const field = (key, label, value, compare = value) => ({ key, label, value, compare });
const present = (fields) =>
  fields.filter((f) => (Array.isArray(f.value) ? f.value.length > 0 : f.value !== null && f.value !== undefined && f.value !== ''));

export function processView(graph = {}) {
  const context = graph.business_context || {};
  const actors = new Map((graph.actors || []).map((a) => [a.id, a]));
  const steps = new Map((graph.steps || []).map((s) => [s.id, s]));
  const transitions = graph.transitions || [];
  const artifacts = graph.engineering_artifacts || {};

  return {
    header: present([
      field('process_name', 'Proceso', context.process_name === 'Operación por mapear' ? '' : context.process_name),
      field('company_name', 'Empresa', context.company_name),
      field('industry', 'Rubro', context.industry === 'otro_sector' ? '' : cleanText(context.industry).replace(/_/g, ' ')),
      field('macroprocess_category', 'Categoría', context.process_name === 'Operación por mapear' ? '' : CATEGORY_LABELS[context.macroprocess_category]),
      field('objective', 'Objetivo', context.objective),
      field('trigger_event', 'Lo dispara', context.trigger_event),
      field('expected_outcome', 'Resultado esperado', context.expected_outcome),
      field('entities', 'Entidades', artifacts.detected_entities || []),
      field('apis', 'Integraciones', artifacts.external_apis_needed || [])
    ]),
    roles: (graph.actors || []).map((a) => ({
      id: a.id,
      title: a.name,
      fields: present([field('type', 'Tipo', ACTOR_TYPES[a.type] || a.type), field('field', 'Trabaja en campo', a.is_field_role ? 'Sí' : '')])
    })),
    steps: (graph.steps || []).map((s) => {
      const outgoing = transitions.filter((t) => t.from === s.id && steps.has(t.to));
      return {
        id: s.id,
        title: s.label,
        type: GRAPH_STEP_TYPES[s.step_type] || 'Tarea',
        fields: present([
          field('type', 'Tipo', GRAPH_STEP_TYPES[s.step_type] || 'Tarea'),
          field('actor', 'Responsable', actors.get(s.actor_id)?.name || s.actor_id, s.actor_id),
          field('subprocess', 'Subproceso', s.subprocess),
          field('channel', 'Canal', CHANNEL_LABELS[s.channel] || s.channel),
          field('description', 'Detalle', s.description),
          field('business_rules', 'Reglas', s.business_rules || []),
          field('exceptions', 'Excepciones', s.exceptions || []),
          field('systems', 'Sistemas', s.systems || []),
          field('data_fields', 'Datos', s.data_fields || []),
          field('artifacts', 'Documentos', s.artifacts || []),
          field('duration', 'Tiempo', s.duration),
          field('bottleneck', 'Cuello de botella', s.is_manual_bottleneck ? 'Sí, trabajo manual' : ''),
          field('automation', 'Oportunidad', s.automation_opportunity),
          field('system_action', 'El software debe', s.system_action),
          field(
            'next',
            'Continúa con',
            outgoing.map((t) => `${steps.get(t.to).label}${t.condition ? ` (${t.condition})` : ''}`),
            outgoing.map((t) => [t.to, t.condition || ''])
          )
        ])
      };
    }),
    notes: (graph.notes || []).map((n) => ({ id: n.id, title: n.text, fields: [field('kind', 'Tipo', NOTE_KINDS[n.kind] || n.kind)] }))
  };
}

export function flowView(flow) {
  if (!flow) return { header: [], roles: [], steps: [], notes: [] };
  const byId = new Map(flow.steps.map((s) => [s.id, s]));
  const describe = (text) => {
    const { plain, fields } = parseFlowText(text);
    return [
      ...(plain.length ? [field('d:text', 'Detalle', plain.join('\n'))] : []),
      ...fields.map((f) => field(`d:${f.label.replace(/s$/, '')}`, f.label, f.values.length > 1 ? f.values : f.values[0]))
    ];
  };
  return {
    header: present([
      field('name', 'Flujo', flow.name),
      ...describe(flow.objective),
      field('trigger', 'Lo dispara', flow.triggerEvent),
      field('outcome', 'Resultado esperado', flow.expectedOutcome)
    ]),
    roles: [],
    steps: flow.steps
      .filter((s) => s.type !== 'start' && s.type !== 'end')
      .map((s) => ({
        id: s.id,
        title: s.label,
        type: STEP_TYPES[s.type].label,
        fields: present([
          field('type', 'Tipo', STEP_TYPES[s.type].label),
          ...describe(s.description),
          field(
            'next',
            'Continúa con',
            s.next.map((edge) => `${byId.get(edge.to)?.label || 'Fin'}${edge.label ? ` (${edge.label})` : ''}`),
            s.next.map((edge) => [edge.to, edge.label])
          )
        ])
      })),
    notes: []
  };
}

const sameField = (a, b) => JSON.stringify(a?.compare ?? null) === JSON.stringify(b?.compare ?? null);

function diffItems(before, after) {
  const previous = new Map(before.map((item) => [item.id, item]));
  const nextIds = new Set(after.map((item) => item.id));
  const rows = after.map((item) => {
    const old = previous.get(item.id) || null;
    if (!old) return { id: item.id, status: 'added', before: null, after: item, changed: item.fields.map((f) => f.key) };
    const keys = [...new Set([...old.fields, ...item.fields].map((f) => f.key))];
    const changed = keys.filter((key) => !sameField(old.fields.find((f) => f.key === key), item.fields.find((f) => f.key === key)));
    if (old.title !== item.title) changed.unshift('title');
    return { id: item.id, status: changed.length ? 'changed' : 'same', before: old, after: item, changed };
  });

  // Lo eliminado se muestra donde estaba, no al final: así las dos columnas se leen en paralelo.
  before.forEach((item, index) => {
    if (nextIds.has(item.id)) return;
    const anchorIndex = before
      .slice(0, index)
      .map((prev) => rows.findIndex((row) => row.id === prev.id))
      .filter((i) => i >= 0)
      .pop();
    rows.splice(anchorIndex === undefined ? 0 : anchorIndex + 1, 0, {
      id: item.id,
      status: 'removed',
      before: item,
      after: null,
      changed: item.fields.map((f) => f.key)
    });
  });
  return rows;
}

function diffHeader(before, after) {
  const keys = [...new Set([...before, ...after].map((f) => f.key))];
  return keys.map((key) => {
    const old = before.find((f) => f.key === key) || null;
    const next = after.find((f) => f.key === key) || null;
    return { key, label: (next || old).label, before: old?.value ?? null, after: next?.value ?? null, status: sameField(old, next) ? 'same' : !old ? 'added' : !next ? 'removed' : 'changed' };
  });
}

export function diffViews(before, after) {
  const steps = diffItems(before.steps, after.steps);
  const shared = new Set(after.steps.map((s) => s.id));
  const orderOf = (items, ids) => items.map((s) => s.id).filter((id) => ids.has(id)).join('|');
  const beforeIds = new Set(before.steps.map((s) => s.id));
  const diff = {
    header: diffHeader(before.header, after.header),
    roles: diffItems(before.roles, after.roles),
    steps,
    notes: diffItems(before.notes, after.notes),
    reordered: orderOf(before.steps, shared) !== orderOf(after.steps, beforeIds)
  };
  const count = (status) => steps.filter((row) => row.status === status).length;
  diff.counts = { added: count('added'), changed: count('changed'), removed: count('removed'), same: count('same') };
  diff.hasChanges =
    diff.reordered || [...diff.header, ...diff.roles, ...diff.steps, ...diff.notes].some((row) => row.status !== 'same');
  return diff;
}

export const diffGraphs = (before, after) => diffViews(processView(before), processView(after));

const softwareFlowOf = (graph, session) =>
  formaliaSessionToSoftwareFlow({ ...session, versions: [], process_graph: graph }, { projectId: session?.project_id || null });

const processFlowOf = (graph, session) =>
  formaliaSessionToFlow({ ...session, versions: [], process_graph: graph }, { projectId: session?.project_id || null });

/** Todo lo que necesita la vista de contraste: proceso de negocio y flujo de software, antes y después. */
export function buildContrast(session, patches = []) {
  const beforeGraph = session?.process_graph || {};
  const afterGraph = applyGraphPatches(beforeGraph, patches);
  const flows = {
    process: { before: processFlowOf(beforeGraph, session), after: processFlowOf(afterGraph, session) },
    software: { before: softwareFlowOf(beforeGraph, session), after: softwareFlowOf(afterGraph, session) }
  };
  return {
    process: diffGraphs(beforeGraph, afterGraph),
    software: diffViews(flowView(flows.software.before), flowView(flows.software.after)),
    flows
  };
}

const quote = (text) => `«${text}»`;
const MAX_VALUE = 90;
const shorten = (text) => (text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE - 1).replace(/\s+\S*$/, '')}…` : text);
const asItems = (value) => (Array.isArray(value) ? value : value ? [value] : []);

/** Dice el valor nuevo, no solo qué campo cambió: «Responsable: Caja → Ventas». */
function describeValue(label, before, after) {
  if (Array.isArray(before) || Array.isArray(after)) {
    const old = asItems(before);
    const next = asItems(after);
    const added = next.filter((item) => !old.includes(item));
    const removed = old.filter((item) => !next.includes(item));
    const parts = [added.length ? `agrega ${added.join(', ')}` : '', removed.length ? `quita ${removed.join(', ')}` : ''].filter(Boolean);
    return `${label}: ${shorten(parts.join('; ') || 'cambia el orden')}`;
  }
  if (!before) return `${label}: ${shorten(String(after))}`;
  if (!after) return `${label}: se quita`;
  return `${label}: ${shorten(String(before))} → ${shorten(String(after))}`;
}

const changesOf = (row) =>
  row.changed
    .map((key) => {
      if (key === 'title') return `nuevo nombre ${quote(row.after.title)}`;
      const old = row.before.fields.find((f) => f.key === key);
      const next = row.after.fields.find((f) => f.key === key);
      return describeValue((next || old).label, old?.value, next?.value);
    })
    .join(' · ');

/** Lista legible de cada cambio, para que la sugerencia se entienda sin abrir el contraste. */
const MAX_LOOSE_NOTES = 2;

/** Agrupa notas por tipo: [{ label, items }], con el nombre en plural si hay varias. noteOf saca la nota de una fila del contraste. */
export function groupByNoteKind(items, noteOf = (item) => item) {
  const groups = new Map();
  for (const item of items) {
    const kind = noteOf(item).fields.find((f) => f.key === 'kind')?.value || 'Nota';
    groups.set(kind, [...(groups.get(kind) || []), item]);
  }
  return [...groups].map(([kind, list]) => {
    const id = Object.keys(NOTE_KINDS).find((key) => NOTE_KINDS[key] === kind);
    return { kind, label: list.length > 1 && id ? NOTE_KIND_PLURALS[id] : kind, items: list };
  });
}

/** groupNotes: una línea por tipo cuando hay muchas notas, para donde ya se listan al lado. */
export function describeDiff(diff, { groupNotes = false } = {}) {
  const lines = [];
  const push = (status, text) => lines.push({ status, text });
  for (const row of diff.steps) {
    if (row.status === 'added') {
      const actor = row.after.fields.find((f) => f.key === 'actor')?.value;
      push('added', `Nuevo paso ${quote(row.after.title)}${actor ? `, a cargo de ${actor}` : ''}`);
    }
    if (row.status === 'removed') push('removed', `Quita el paso ${quote(row.before.title)}`);
    if (row.status === 'changed') push('changed', `${quote(row.before.title)} — ${changesOf(row)}`);
  }
  if (diff.reordered) push('changed', 'Cambia el orden de los pasos');
  for (const row of diff.roles) {
    if (row.status === 'added') push('added', `Nuevo rol ${quote(row.after.title)}`);
    if (row.status === 'removed') push('removed', `Quita el rol ${quote(row.before.title)}`);
    if (row.status === 'changed') push('changed', `Rol ${quote(row.before.title)} — ${changesOf(row)}`);
  }
  for (const row of diff.header) {
    if (row.status === 'same') continue;
    push(row.status, describeValue(row.label, row.before, row.after));
  }
  for (const status of ['added', 'removed']) {
    const removed = status === 'removed';
    const rows = diff.notes.filter((row) => row.status === status);
    for (const { kind, label, items } of groupByNoteKind(rows, (row) => row.after || row.before)) {
      if (groupNotes && items.length > MAX_LOOSE_NOTES) push(status, `${removed ? 'Quita ' : ''}${items.length} ${label.toLowerCase()}`);
      else items.forEach((row) => push(status, removed ? `Quita ${kind.toLowerCase()}: ${row.before.title}` : `${kind}: ${row.after.title}`));
    }
  }
  return lines;
}

const onlyChanges = (rows) => rows.filter((row) => row.status !== 'same');

/** Lo aplicado se guarda sin las filas iguales: el historial explica qué cambió sin duplicar el lienzo entero. */
export const compactDiff = (diff) => ({
  ...diff,
  header: onlyChanges(diff.header),
  roles: onlyChanges(diff.roles),
  steps: onlyChanges(diff.steps),
  notes: onlyChanges(diff.notes)
});

export const sanitizePatches = (patches) =>
  (Array.isArray(patches) ? patches : []).map((p) => GraphPatchOpSchema.safeParse(p)).filter((r) => r.success).map((r) => r.data);

export const pendingProposalMessage = (messages = []) =>
  [...messages].reverse().find((m) => m?.proposal?.status === PROPOSAL_STATUS.PENDING) || null;

export const setProposalStatus = (messages = [], messageId, changes) =>
  messages.map((m) => (m.id === messageId && m.proposal ? { ...m, proposal: { ...m.proposal, ...changes } } : m));

export const supersedePending = (messages = []) =>
  messages.map((m) =>
    m?.proposal?.status === PROPOSAL_STATUS.PENDING ? { ...m, proposal: { ...m.proposal, status: PROPOSAL_STATUS.SUPERSEDED } } : m
  );

const STEP_ID_OPS = new Set(['update_step', 'remove_step']);

/**
 * El modelo numera los pasos y puede repetir el id de uno que la misma sugerencia quita. Sin un id propio, el paso
 * nuevo se leería como una edición del eliminado y heredaría sus enlaces en Procesos y Flujos.
 */
export function separateReusedStepIds(patches, baseGraph, workingGraph) {
  const baseLabels = new Map((baseGraph.steps || []).map((s) => [s.id, foldText(s.label)]));
  const working = new Set((workingGraph.steps || []).map((s) => s.id));
  const taken = new Set([...baseLabels.keys(), ...working, ...patches.filter((p) => p.op === 'add_step').map((p) => p.step.id)]);
  const removed = new Set([...baseLabels.keys()].filter((id) => !working.has(id)));
  const renamed = new Map();
  const current = (id) => renamed.get(id) || id;

  return patches.map((patch) => {
    const next = { ...patch };
    if (patch.op === 'add_step') {
      const { id, label } = patch.step;
      if (removed.has(id) && foldText(label) !== baseLabels.get(id)) {
        let suffix = 2;
        while (taken.has(`${id}_${suffix}`)) suffix += 1;
        renamed.set(id, `${id}_${suffix}`);
        taken.add(renamed.get(id));
      }
      next.step = { ...patch.step, id: current(id) };
    }
    if (STEP_ID_OPS.has(patch.op)) next.id = current(patch.id);
    for (const key of ['from', 'to', 'step_id', 'insert_after', 'insert_before']) if (patch[key]) next[key] = current(patch[key]);
    if (patch.step_ids) next.step_ids = patch.step_ids.map(current);
    if (patch.note?.step_id) next.note = { ...patch.note, step_id: current(patch.note.step_id) };
    if (patch.op === 'remove_step' && baseLabels.has(next.id)) removed.add(next.id);
    return next;
  });
}

/**
 * Convierte la respuesta del modelo en una sugerencia pendiente. Se acumula sobre la anterior sin aplicar, para
 * que «cámbiale el nombre al último paso» no pierda lo que ya se había propuesto.
 */
export function buildChangeProposal({ baseGraph, pendingPatches = [], extraction, userMessage = '' }) {
  const workingGraph = applyGraphPatches(baseGraph, pendingPatches);
  const extracted = separateReusedStepIds(extraction.graph_patch || [], baseGraph, workingGraph);
  const withExtraction = applyGraphPatches(workingGraph, extracted);
  const { narrative, requests } = readUserMessage(userMessage);
  const turnPatches = [
    ...extracted,
    ...missingDetailPatches(narrative, withExtraction),
    ...uncoveredNotePatches('requisito', requests, withExtraction)
  ];
  const proposedGraph = applyGraphPatches(workingGraph, turnPatches);

  const turnChanges = diffGraphs(workingGraph, proposedGraph).hasChanges;
  if (!turnChanges) return { changed: false, proposal: null };
  if (!diffGraphs(baseGraph, proposedGraph).hasChanges) return { changed: true, proposal: null };
  return {
    changed: true,
    proposal: {
      id: `prop_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      status: PROPOSAL_STATUS.PENDING,
      patches: [...pendingPatches, ...turnPatches],
      completeness_score: extraction.completeness_score,
      ...(extraction.phase ? { phase: extraction.phase } : {}),
      requests: userMessage ? [summarizeUserMessage(userMessage)] : [],
      created_at: new Date().toISOString()
    }
  };
}
