// Reglas de presentación de la vista Planes. Las reglas que deciden (quién aprueba, qué falta, versiones)
// viven en la base (20261224001000_development_plans.sql) y en planModel.js; aquí solo se ordena y se explica.
import {
  PLAN_POINTS,
  PLAN_STATUSES,
  emptyPlanContent,
  missingPlanPoints,
  planAllowsTaskStart
} from './planModel.js';

export const PLAN_FILTERS = [
  { id: 'open', label: 'Abiertos' },
  { id: 'draft', label: 'Borradores' },
  { id: 'in_review', label: 'En revisión' },
  { id: 'approved', label: 'Aprobados y en curso' },
  { id: 'done', label: 'Terminados' },
  { id: 'cancelled', label: 'Cancelados' },
  { id: 'all', label: 'Todos' }
];

const OPEN_STATUSES = ['draft', 'in_review', 'approved', 'in_progress'];

export function matchesPlanFilter(plan, filter) {
  if (filter === 'all') return true;
  if (filter === 'open') return OPEN_STATUSES.includes(plan.status);
  if (filter === 'approved') return planAllowsTaskStart(plan.status);
  return plan.status === filter;
}

// Lo que espera a una persona va primero: revisión, después lo que aún se escribe.
const STATUS_ORDER = ['in_review', 'draft', 'approved', 'in_progress', 'done', 'cancelled'];

export function sortPlans(plans = []) {
  const rank = (status) => {
    const index = STATUS_ORDER.indexOf(status);
    return index === -1 ? STATUS_ORDER.length : index;
  };
  return [...plans].sort(
    (a, b) => rank(a.status) - rank(b.status) || String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
  );
}

export function summarizePlans(plans = []) {
  const counts = Object.fromEntries(Object.keys(PLAN_STATUSES).map((id) => [id, 0]));
  for (const plan of plans) if (plan.status in counts) counts[plan.status] += 1;
  return { ...counts, total: plans.length };
}

/** Completa el contenido guardado con los campos vacíos que falten, para que el editor siempre tenga dónde escribir. */
export function normalizePlanContent(content) {
  const base = emptyPlanContent();
  const source = content && typeof content === 'object' && !Array.isArray(content) ? content : {};
  const result = {};
  for (const point of PLAN_POINTS) {
    const fallback = base[point.key];
    const value = source[point.key];
    if (Array.isArray(fallback)) {
      result[point.key] = Array.isArray(value) ? value : [];
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      result[point.key] = { ...fallback, ...value };
    } else {
      result[point.key] = { ...fallback };
    }
  }
  return result;
}

/** Quita líneas vacías y preguntas en blanco antes de guardar; lo demás se guarda tal cual se escribió. */
export function cleanPlanContent(content) {
  const plan = normalizePlanContent(content);
  const lines = (list) => list.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
  return {
    ...plan,
    acceptance_criteria: lines(plan.acceptance_criteria),
    tests: lines(plan.tests),
    open_questions: plan.open_questions
      .filter((item) => item && (String(item.question || '').trim() || String(item.answer || '').trim()))
      .map((item) => ({ question: String(item.question || '').trim(), answer: String(item.answer || '').trim() }))
  };
}

export function planMissingSummary(plan) {
  const missing = missingPlanPoints(plan?.content);
  if (!missing.length) return 'Completo';
  if (missing.length === 1) return `Falta: ${missing[0].label}`;
  return `Faltan ${missing.length} puntos: ${missing.map((item) => item.label).join(', ')}`;
}

/** Aviso antes de guardar cambios en un plan que ya tiene aprobación (o está en revisión). */
export function editWarning(plan) {
  if (!plan) return '';
  if (plan.status === 'approved' || plan.status === 'in_progress') {
    return `Este plan está «${PLAN_STATUSES[plan.status]}». Si guardas cambios, se crea la versión ${
      (plan.version || 1) + 1
    }, vuelve a revisión y una persona administradora tiene que aprobarlo otra vez. Sus tareas no se pueden tomar mientras tanto.`;
  }
  if (plan.status === 'in_review') {
    return 'Este plan está en revisión. Si guardas cambios, quien revisa verá la versión nueva.';
  }
  if (plan.status === 'done' || plan.status === 'cancelled') {
    return `Este plan está «${PLAN_STATUSES[plan.status]}» y ya no se edita.`;
  }
  return '';
}

export const planIsEditable = (plan) => !plan || !['done', 'cancelled'].includes(plan.status);

export const RETURN_NOTE_MIN = 10;

export function validateReturnNote(note) {
  const clean = String(note || '').trim();
  if (!clean) return 'Escribe qué hay que cambiar: la nota es obligatoria al devolver un plan.';
  if (clean.length < RETURN_NOTE_MIN) return 'Explica un poco más qué hay que cambiar, para que quien lo prepara sepa qué hacer.';
  return '';
}

/**
 * Qué acciones ve cada persona. Ocultar no protege: la base rechaza igual a quien no puede,
 * pero así nadie ve un botón que le va a fallar.
 */
export function planActions(plan, { isStaff = false, isAdmin = false, dirty = false } = {}) {
  const none = { submit: false, approve: false, returnPlan: false, start: false, finish: false, cancel: false, reopen: false };
  if (!plan || !isStaff) return none;
  const complete = missingPlanPoints(plan.content).length === 0;
  return {
    submit: plan.status === 'draft',
    submitBlocked: plan.status === 'draft' && (!complete || dirty),
    approve: isAdmin && plan.status === 'in_review',
    approveBlocked: dirty,
    returnPlan: isAdmin && plan.status === 'in_review',
    start: plan.status === 'approved',
    finish: plan.status === 'in_progress',
    cancel: ['draft', 'in_review', 'approved', 'in_progress'].includes(plan.status),
    reopen: plan.status === 'cancelled'
  };
}

export const VERSION_EVENTS = {
  submitted: 'Enviado a revisión',
  changed: 'Editado: vuelve a revisión',
  reopened: 'Vuelve a revisión',
  returned: 'Devuelto con nota',
  approved: 'Aprobado'
};

export function planTaskProgress(tasks = []) {
  const count = (pred) => tasks.filter(pred).length;
  const done = count((t) => t.status === 'done');
  const total = tasks.length;
  return {
    total,
    queued: count((t) => t.status === 'queued'),
    in_progress: count((t) => t.status === 'in_progress'),
    done,
    failed: count((t) => t.status === 'failed'),
    cancelled: count((t) => t.status === 'cancelled'),
    percent: total ? Math.round((done / total) * 100) : 0
  };
}

/**
 * Explica en la cola por qué una tarea de un plan no se puede tomar. Devuelve null si la tarea no tiene plan
 * o si su plan permite tomarla.
 */
export function taskPlanNotice(task, plans = []) {
  if (!task?.plan_id) return null;
  const plan = plans.find((p) => p.id === task.plan_id);
  if (!plan) {
    return { planId: task.plan_id, title: '', status: null, blocked: false, message: '' };
  }
  const blocked = !planAllowsTaskStart(plan.status);
  const label = PLAN_STATUSES[plan.status] || plan.status;
  return {
    planId: plan.id,
    title: plan.title,
    status: plan.status,
    blocked,
    message: blocked
      ? `No se puede tomar: su plan está «${label}». Una persona administradora tiene que aprobarlo en Planes antes de que un agente empiece.`
      : ''
  };
}

const phaseNumber = (task) => {
  const match = /\bfase\s+(\d+)/i.exec(task.title || '');
  return match ? Number(match[1]) : null;
};

// Entre tareas sin número de fase se respeta el orden de la cola con el que llegan.
const byPhase = (a, b) => {
  const [first, second] = [phaseNumber(a), phaseNumber(b)];
  if (first === null || second === null) return (first === null) - (second === null);
  return first - second;
};

/**
 * Agrupa las tareas visibles por su plan. Los grupos siguen el orden de la cola y las tareas sin plan van al final.
 * El avance cuenta todas las tareas del plan, también las que oculta el filtro; las canceladas no suman.
 */
export function groupTasksByPlan(visible = [], tasks = visible, plans = []) {
  const planIds = [...new Set(visible.map((task) => task.plan_id || null))].sort((a, b) => (a === null) - (b === null));
  return planIds.map((planId) => {
    const own = visible.filter((task) => (task.plan_id || null) === planId);
    if (!planId) return { planId: null, title: 'Sin plan', tasks: own, statusLabel: '', notice: null, done: 0, total: 0 };
    const notice = taskPlanNotice(own[0], plans);
    const progress = planTaskProgress(tasks.filter((task) => task.plan_id === planId));
    return {
      planId,
      title: notice.title || planId,
      tasks: [...own].sort(byPhase),
      statusLabel: PLAN_STATUSES[notice.status] || '',
      notice,
      done: progress.done,
      total: progress.total - progress.cancelled
    };
  });
}

const DRAFT_PREFIX = 'pathrimonio_plan_draft_v1:';
const draftKey = (planId) => `${DRAFT_PREFIX}${planId || 'new'}`;
const defaultStorage = () => (typeof localStorage === 'undefined' ? null : localStorage);

// Lo escrito se guarda en el navegador mientras se edita: si la base rechaza el cambio, no se pierde.
export function readPlanDraft(planId, storage = defaultStorage()) {
  try {
    const parsed = JSON.parse(storage?.getItem(draftKey(planId)) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function writePlanDraft(planId, draft, storage = defaultStorage()) {
  try {
    storage?.setItem(draftKey(planId), JSON.stringify({ ...draft, savedAt: new Date().toISOString() }));
  } catch {
    // Sin almacenamiento el borrador vive solo en la pantalla abierta.
  }
}

export function clearPlanDraft(planId, storage = defaultStorage()) {
  try {
    storage?.removeItem(draftKey(planId));
  } catch {
    // Nada que limpiar.
  }
}
