// Contrato compartido de los planes de desarrollo (docs/SDD_Desarrollo_con_Agentes_y_Claude_Duet.md, sección 5).
// La migración 20261224001000_development_plans.sql repite estas comprobaciones y estos textos en
// public.development_plan_missing_points: si cambias uno, cambia el otro (tests/developmentPlans.test.mjs lo vigila).

export const PLAN_STATUSES = {
  draft: 'Borrador',
  in_review: 'En revisión',
  approved: 'Aprobado',
  in_progress: 'En curso',
  done: 'Terminado',
  cancelled: 'Cancelado'
};

export const PLAN_STATUS_IDS = Object.keys(PLAN_STATUSES);

// in_review → draft es la devolución con nota; approved/in_progress → in_review ocurre solo al editar el contenido.
export const PLAN_TRANSITIONS = {
  draft: ['in_review', 'cancelled'],
  in_review: ['draft', 'approved', 'cancelled'],
  approved: ['in_progress', 'in_review', 'cancelled'],
  in_progress: ['done', 'in_review', 'cancelled'],
  done: [],
  cancelled: ['draft']
};

export const TASK_STARTABLE_PLAN_STATUSES = ['approved', 'in_progress'];

// Los estados que ya pasaron por revisión exigen el plan completo.
export const COMPLETE_PLAN_STATUSES = ['in_review', 'approved', 'in_progress', 'done'];

export const RISK_LEVELS = ['bajo', 'medio', 'alto', 'critico'];

export const PLAN_CONTEXT_KEYS = ['storyIds', 'interfaceIds', 'dataModelIds', 'flowIds', 'ruleIds'];

export const PLAN_POINTS = [
  {
    key: 'problem',
    label: 'Problema',
    fields: [
      ['statement', 'qué problema se resuelve'],
      ['affected', 'a quién afecta']
    ]
  },
  {
    key: 'expected_result',
    label: 'Resultado esperado',
    fields: [
      ['statement', 'qué resultado se espera'],
      ['measure', 'cómo se mide']
    ]
  },
  {
    key: 'scope',
    label: 'Alcance',
    fields: [
      ['includes', 'qué incluye'],
      ['excludes', 'qué queda fuera']
    ]
  },
  {
    key: 'context',
    label: 'Contexto',
    kind: 'context',
    missing: 'historias, pantallas, tablas, procesos o reglas que toca, o una nota de que son nuevos'
  },
  {
    key: 'acceptance_criteria',
    label: 'Criterios de aceptación',
    kind: 'list',
    missing: 'al menos un criterio verificable'
  },
  {
    key: 'technical_decision',
    label: 'Decisión técnica',
    fields: [
      ['chosen', 'la opción elegida'],
      ['discarded', 'la alternativa descartada'],
      ['reason', 'el motivo']
    ]
  },
  {
    key: 'risks',
    label: 'Riesgos',
    fields: [
      ['level', 'el nivel de riesgo evaluado'],
      ['summary', 'los riesgos y cómo se atienden']
    ]
  },
  {
    key: 'data_security',
    label: 'Datos y seguridad',
    fields: [['detail', 'migraciones, permisos y datos personales, o «no aplica» con su motivo']]
  },
  {
    key: 'tests',
    label: 'Pruebas',
    kind: 'list',
    missing: 'las pruebas que se harán'
  },
  {
    key: 'release',
    label: 'Publicación',
    fields: [
      ['deploy', 'cómo se despliega'],
      ['rollback', 'cómo se revierte']
    ]
  },
  {
    key: 'open_questions',
    label: 'Preguntas abiertas',
    kind: 'questions',
    missing: 'responder todas las preguntas abiertas'
  }
];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
// Mismo recorte que btrim(..., E' \t\r\n\f\v') en la migración, para que ambos lados cuenten igual un texto vacío.
const filled = (value) => typeof value === 'string' && value.replace(/^[ \t\r\n\f\v]+|[ \t\r\n\f\v]+$/g, '').length > 0;
const hasFilledItem = (value) => Array.isArray(value) && value.some(filled);

export function joinParts(parts) {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}

function missingFields(point, section) {
  const source = isObject(section) ? section : {};
  return point.fields
    .filter(([field]) => {
      if (point.key === 'risks' && field === 'level') return !RISK_LEVELS.includes(source.level);
      return !filled(source[field]);
    })
    .map(([, text]) => text);
}

function pointIsComplete(point, section) {
  if (point.kind === 'list') return hasFilledItem(section);
  if (point.kind === 'context') {
    if (!isObject(section)) return false;
    return filled(section.notes) || PLAN_CONTEXT_KEYS.some((key) => hasFilledItem(section[key]));
  }
  if (point.kind === 'questions') {
    if (section === undefined || section === null) return true;
    if (!Array.isArray(section)) return false;
    return section.every((item) => !isObject(item) || !filled(item.question) || filled(item.answer));
  }
  return true;
}

export function missingPlanPoints(content = {}) {
  const plan = isObject(content) ? content : {};
  return PLAN_POINTS.flatMap((point) => {
    const section = plan[point.key];
    const parts = point.fields ? missingFields(point, section) : pointIsComplete(point, section) ? [] : [point.missing];
    if (!parts.length) return [];
    const detail = joinParts(parts);
    return [{ key: point.key, label: point.label, detail, message: `${point.label} (${detail})` }];
  });
}

export const isPlanComplete = (content) => missingPlanPoints(content).length === 0;

export function planMissingMessage(planId, content) {
  const missing = missingPlanPoints(content);
  if (!missing.length) return '';
  return `El plan ${planId} no puede pasar a revisión porque le faltan estos puntos: ${missing
    .map((item) => item.message)
    .join('; ')}. Complétalos y vuelve a enviarlo.`;
}

export const canTransitionPlan = (from, to) => from === to || (PLAN_TRANSITIONS[from] || []).includes(to);

export const planAllowsTaskStart = (status) => TASK_STARTABLE_PLAN_STATUSES.includes(status);

// Mismo texto que lanza el disparador de agent_tasks: claim_agent_task lo muestra tal cual al agente.
export function taskBlockedByPlanMessage(taskId, plan = {}) {
  if (planAllowsTaskStart(plan.status)) return '';
  const label = PLAN_STATUSES[plan.status] || plan.status || 'desconocido';
  return `La tarea ${taskId} pertenece al plan ${plan.id}, que está en estado «${label}». Solo se puede tomar cuando una persona administradora aprueba el plan en el portal. No trabajes esta tarea; avisa a la persona.`;
}

export const makePlanId = (now = Date.now()) =>
  `PLAN-${now.toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`;

export function emptyPlanContent() {
  return {
    problem: { statement: '', affected: '' },
    expected_result: { statement: '', measure: '' },
    scope: { includes: '', excludes: '' },
    context: { storyIds: [], interfaceIds: [], dataModelIds: [], flowIds: [], ruleIds: [], notes: '' },
    acceptance_criteria: [],
    technical_decision: { chosen: '', discarded: '', reason: '' },
    risks: { level: '', summary: '' },
    data_security: { detail: '', not_applicable: false },
    tests: [],
    release: { deploy: '', rollback: '' },
    open_questions: []
  };
}
