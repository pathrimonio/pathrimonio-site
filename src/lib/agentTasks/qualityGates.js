export const QUALITY_GATES = {
  criterios: {
    label: 'Criterios de aceptación',
    icon: 'checklist',
    ask: 'Para cada criterio, cómo se comprobó y qué resultado dio.'
  },
  pruebas: {
    label: 'Pruebas',
    icon: 'task_alt',
    ask: 'Comando ejecutado y resultado. Si corrige un error, la prueba que lo reproduce.'
  },
  decision: {
    label: 'Decisión técnica',
    icon: 'account_tree',
    ask: 'Por qué esta solución, qué alternativa se descartó y qué patrón o módulo existente se reutilizó.'
  },
  datos: {
    label: 'Base de datos',
    icon: 'database',
    ask: 'Migración, relaciones y permisos (RLS) revisados, y cómo se revierte.'
  },
  seguridad: {
    label: 'Seguridad y privacidad',
    icon: 'shield',
    ask: 'Quién puede ver o cambiar los datos, entradas validadas y ningún secreto en el código.'
  },
  integracion: {
    label: 'Integraciones',
    icon: 'link',
    ask: 'Contrato del servicio externo y qué hace el sistema si falla, tarda o responde otra cosa.'
  },
  evals: {
    label: 'Evaluación de IA (EVALs)',
    icon: 'psychology',
    ask: 'Casos con respuesta esperada, resultado obtenido y qué pasa cuando la IA se equivoca.'
  },
  operacion: {
    label: 'Operación en producción',
    icon: 'rocket_launch',
    ask: 'Cómo se despliega, cómo se nota si falla y cómo se vuelve atrás.'
  },
  usuario: {
    label: 'Validación con un usuario real',
    icon: 'groups',
    owner: 'person',
    ask: 'Quién lo probó, con qué caso real y qué dijo.'
  }
};

export const QUALITY_GATE_IDS = Object.keys(QUALITY_GATES);
export const BASE_GATES = ['criterios', 'pruebas', 'decision'];
export const AGENT_GATE_IDS = QUALITY_GATE_IDS.filter((id) => QUALITY_GATES[id].owner !== 'person');

export const EVIDENCE_STATUSES = {
  passed: 'Cumple',
  not_applicable: 'No aplica',
  pending: 'Pendiente',
  failed: 'No cumple'
};

export const MIN_EVIDENCE_LENGTH = 10;

const plain = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const TEXT_SIGNALS = {
  datos: /\b(migraci(on|ones)|tablas?|columnas?|base de datos|sql|rls|supabase)\b/,
  seguridad: /\b(permisos?|contrasenas?|login|inicio de sesion|autenticacion|tokens?|datos personales|dni|privacidad|rls)\b/,
  integracion: /\b(apis?|webhooks?|integracion(es)?|erp|crm|pasarela|sunat|whatsapp)\b/,
  evals: /\b(ia|rag|evals?|prompts?|pathcom|chatbot|llm|agentes? de ia|inteligencia artificial)\b/,
  operacion: /\b(produccion|desplegar|despliegues?|deploy|release)\b/,
  usuario: /\b(pantallas?|interfaz|interfaces|vistas?|formularios?|botones|boton)\b/
};

const hasRefs = (contextRefs, key) => (contextRefs?.[key] || []).length > 0;

export function suggestQualityGates({ title = '', instructions = '', contextRefs = {}, assessment = null } = {}) {
  const text = plain(`${title}. ${instructions}`);
  const kind = assessment?.change?.kind || '';
  const suggested = new Set(BASE_GATES);
  for (const [gate, signal] of Object.entries(TEXT_SIGNALS)) if (signal.test(text)) suggested.add(gate);
  if (kind.startsWith('data.') || hasRefs(contextRefs, 'dataModelIds')) suggested.add('datos');
  if (kind === 'actor.permissions') suggested.add('seguridad');
  if (['alto', 'critico'].includes(assessment?.level)) suggested.add('operacion');
  if (hasRefs(contextRefs, 'interfaceIds')) suggested.add('usuario');
  return QUALITY_GATE_IDS.filter((id) => suggested.has(id));
}

/** `choices` guarda solo lo que la persona cambió a mano; lo demás sigue la sugerencia mientras edita. */
export function resolveQualityGates(suggested = [], choices = {}) {
  return QUALITY_GATE_IDS.filter((id) => BASE_GATES.includes(id) || (choices[id] ?? suggested.includes(id)));
}

/** Las tareas anteriores a las puertas de calidad no las tienen guardadas y se cierran como antes. */
export const taskQualityGates = (task) => (task?.context_refs?.qualityGates || []).filter((id) => QUALITY_GATES[id]);

export const agentGates = (gates = []) => gates.filter((id) => QUALITY_GATES[id]?.owner !== 'person');
export const personGates = (gates = []) => gates.filter((id) => QUALITY_GATES[id]?.owner === 'person');

export const describeGates = (gates = []) => gates.map((id) => ({ gate: id, label: QUALITY_GATES[id].label, ask: QUALITY_GATES[id].ask }));

export function buildQualityPromptLines(gates = []) {
  const forAgent = agentGates(gates);
  if (!forAgent.length) return [];
  const forPerson = personGates(gates);
  return [
    '',
    '## Puertas de calidad',
    'Al cerrar envía en `evidence` un elemento por puerta: `gate`, `status` (passed, not_applicable, pending o failed) y `detail` con lo que comprobaste de verdad.',
    ...forAgent.map((id) => `- \`${id}\` · ${QUALITY_GATES[id].label}: ${QUALITY_GATES[id].ask}`),
    'Si no pudiste comprobar algo, márcalo `pending` y di por qué: una persona lo revisa antes de aprobar.',
    ...forPerson.map((id) => `Lo confirma una persona en la revisión, no tú: ${QUALITY_GATES[id].label}.`)
  ];
}

export function normalizeEvidence(evidence = []) {
  const byGate = new Map();
  for (const item of evidence || []) {
    if (!AGENT_GATE_IDS.includes(item?.gate) || !EVIDENCE_STATUSES[item.status]) continue;
    byGate.set(item.gate, { gate: item.gate, status: item.status, detail: String(item.detail || '').trim() });
  }
  return [...byGate.values()];
}

export function checkClosingEvidence(task, evidence = [], outcome = 'done') {
  const rows = normalizeEvidence(evidence);
  if (outcome !== 'done') return { ok: true, rows, problems: [] };
  const byGate = new Map(rows.map((row) => [row.gate, row]));
  const problems = [];
  for (const id of agentGates(taskQualityGates(task))) {
    const row = byGate.get(id);
    const { label, ask } = QUALITY_GATES[id];
    if (!row) problems.push(`Falta \`${id}\` (${label}): ${ask}`);
    else if (row.detail.length < MIN_EVIDENCE_LENGTH) problems.push(`\`${id}\` (${label}) necesita un detalle concreto: ${ask}`);
  }
  for (const row of rows) {
    if (row.status === 'failed') problems.push(`\`${row.gate}\` (${QUALITY_GATES[row.gate].label}) no cumple: corrígelo o cierra la tarea con outcome "failed".`);
  }
  return { ok: problems.length === 0, rows, problems };
}

/** La revisión es de una persona: lo que el agente mande con esos nombres se descarta. */
export function buildResultDetails(task, { details = {}, rows = [], reportedBy = null, now = new Date() }) {
  const { review: _review, review_history: _history, quality: _quality, ...own } = details || {};
  const history = task?.result_details?.review_history || [];
  return {
    ...own,
    ...(rows.length ? { quality: { evidence: rows, reported_by: reportedBy, reported_at: now.toISOString() } } : {}),
    ...(history.length ? { review_history: history } : {})
  };
}

export const taskEvidence = (task) => task?.result_details?.quality?.evidence || [];

export function taskReviewState(task) {
  if (task?.status !== 'done') return null;
  return task.result_details?.review?.verdict === 'approved' ? 'approved' : 'pending';
}

export const countPendingReview = (tasks = []) => tasks.filter((task) => taskReviewState(task) === 'pending').length;

/** Puertas que nadie ha comprobado todavía: las pendientes del agente y las que dependen de una persona. */
export function openGates(task) {
  const byGate = new Map(taskEvidence(task).map((row) => [row.gate, row]));
  return taskQualityGates(task).filter((id) => !['passed', 'not_applicable'].includes(byGate.get(id)?.status));
}

const reviewEntry = (verdict, { note, reviewer, now }) => ({
  verdict,
  note: note || null,
  by: reviewer?.name || reviewer?.email || 'Equipo',
  at: now.toISOString()
});

function assertReviewable(task) {
  if (taskReviewState(task) !== 'pending') throw new Error('Solo se revisa una tarea completada que aún no se aprobó.');
}

export function buildApprovalPatch(task, { note = '', reviewer = {}, now = new Date() } = {}) {
  assertReviewable(task);
  const cleanNote = String(note).trim();
  const open = openGates(task);
  if (open.length && cleanNote.length < MIN_EVIDENCE_LENGTH) {
    throw new Error(`Escribe en la nota cómo se comprobó: ${open.map((id) => QUALITY_GATES[id].label).join(', ')}.`);
  }
  const entry = { ...reviewEntry('approved', { note: cleanNote, reviewer, now }), ...(open.length ? { confirmed_gates: open } : {}) };
  const details = task.result_details || {};
  return { result_details: { ...details, review: entry, review_history: [...(details.review_history || []), entry] } };
}

export function buildChangeRequestPatch(task, { note = '', reviewer = {}, now = new Date() } = {}) {
  assertReviewable(task);
  const cleanNote = String(note).trim();
  if (cleanNote.length < MIN_EVIDENCE_LENGTH) throw new Error('Explica en la nota qué debe corregir el agente.');
  const history = task.result_details?.review_history || [];
  const round = history.filter((entry) => entry.verdict === 'changes_requested').length + 1;
  const entry = {
    ...reviewEntry('changes_requested', { note: cleanNote, reviewer, now }),
    result_summary: task.result_summary || null,
    result_files: task.result_files || [],
    evidence: taskEvidence(task),
    audit_log_id: task.audit_log_id || null
  };
  return {
    status: 'queued',
    claimed_by: null,
    claimed_at: null,
    completed_at: null,
    result_summary: null,
    result_files: [],
    audit_log_id: null,
    result_details: { review_history: [...history, entry] },
    prompt: [
      task.prompt,
      '',
      `## Cambios pedidos en la revisión ${round}`,
      `Entrega anterior: ${task.result_summary || 'sin resumen'}`,
      `${entry.by} pide: ${cleanNote}`
    ].join('\n')
  };
}
