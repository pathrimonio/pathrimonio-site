import { assessAgentTaskRisk, buildAgentTaskRecord } from '../agentTasks/agentTaskModel.js';
import { PLAN_CONTEXT_KEYS, planAllowsTaskStart } from './planModel.js';
import { normalizePlanContent } from './planView.js';

const PHASE_START = /(?:^|[.;:\n])\s*(?:[-*•]\s*)?((?:Fase|Etapa) \d+)\s*(?=[,:.(–—-])/g;
const MAX_TITLE_CHARS = 90;

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
const lines = (list) => list.map(clean).filter(Boolean);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function shorten(text) {
  if (text.length <= MAX_TITLE_CHARS) return text;
  const cut = text.slice(0, MAX_TITLE_CHARS);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}…`;
}

function phaseTitle(name, body) {
  const named = /^,\s*(\S[^:.]{1,80}):/.exec(body)?.[1];
  const firstSentence = body.replace(/^[\s,:.–—-]+/, '').split(/\.(?:\s|$)/)[0];
  return shorten(`${name}: ${named || firstSentence}`);
}

/** Separa el alcance en las fases que nombra («Fase 1, …: …»). Con menos de dos, el plan es una sola tarea. */
export function planPhases(includes) {
  const text = clean(includes);
  const starts = [...text.matchAll(PHASE_START)].map((match) => ({ name: match[1], at: match.index + match[0].indexOf(match[1]) }));
  const names = new Set(starts.map((start) => start.name));
  if (starts.length < 2 || names.size !== starts.length) return [];
  return starts.map((start, index) => {
    const chunk = text.slice(start.at, starts[index + 1]?.at).trim();
    return { name: start.name, title: phaseTitle(start.name, chunk.slice(start.name.length)), text: chunk };
  });
}

const block = (title, items) => (items.length ? [`${title}:`, ...items.map((item) => `- ${item}`)].join('\n') : '');

function taskDrafts(plan) {
  const content = normalizePlanContent(plan.content);
  const criteria = lines(content.acceptance_criteria);
  const phases = planPhases(content.scope.includes);
  const parts = phases.length ? phases : [{ title: shorten(clean(plan.title)), text: clean(content.scope.includes) }];

  return parts.map((part, index) => {
    const isLast = index === parts.length - 1;
    const intro = phases.length ? `Esta tarea cubre solo la ${part.name} del plan; las demás fases tienen su propia tarea.` : '';
    return {
      title: part.title,
      work: part.text,
      instructions: [
        `Plan ${plan.id} · ${plan.title} (aprobado, versión ${plan.approved_version || plan.version}).`,
        intro,
        part.text,
        clean(content.technical_decision.chosen) && `Decisión técnica: ${clean(content.technical_decision.chosen)}`,
        clean(content.scope.excludes) && `Fuera del alcance: ${clean(content.scope.excludes)}`,
        clean(content.data_security.detail) && `Datos y seguridad: ${clean(content.data_security.detail)}`,
        !isLast && block('Criterios del plan completo; cumple los que correspondan a esta fase', criteria),
        block(phases.length ? 'Pruebas del plan; haz las que correspondan a esta fase' : 'Pruebas', lines(content.tests))
      ]
        .filter(Boolean)
        .join('\n\n'),
      // Los criterios se escriben para el plan entero: solo la última fase puede comprobarlos todos.
      acceptanceCriteria: [...(phases.length ? [`Lo descrito en la ${part.name} queda hecho y comprobado`] : []), ...(isLast ? criteria : [])]
    };
  });
}

/** Tareas que nacen al aprobar el plan, con el mismo prompt, riesgo y puertas de calidad que las escritas a mano. */
export function buildPlanTaskRecords(plan, { project, workspace = {}, actor = {}, now = new Date() } = {}) {
  const content = normalizePlanContent(plan.content);
  const contextRefs = Object.fromEntries(
    PLAN_CONTEXT_KEYS.filter((key) => Array.isArray(content.context[key]) && content.context[key].length).map((key) => [key, content.context[key]])
  );
  return taskDrafts(plan).map(({ work, ...task }, index) => {
    // El riesgo se mide sobre lo que la tarea cambia: lo excluido o las pruebas nombran cosas que no se tocan.
    const assessment = assessAgentTaskRisk({ title: task.title, instructions: work, projectId: plan.project_id, workspace });
    const record = buildAgentTaskRecord({
      draft: { ...task, problem: clean(content.problem.statement), contextRefs, priority: 'normal', targetAgent: 'any' },
      project: project || { id: plan.project_id },
      workspace,
      actor,
      assessment,
      riskConfirmed: Boolean(assessment?.requiresConfirmation),
      // La cola ordena por fecha de creación: un milisegundo por fase conserva su orden.
      now: new Date(now.getTime() + index)
    });
    return { ...record, plan_id: plan.id };
  });
}

/** Resumen para quien aprueba, que con ese clic confirma también el riesgo de cada tarea. */
export const previewPlanTasks = (plan, options) =>
  buildPlanTaskRecords(plan, options).map((record) => ({ title: capitalize(record.title), risk: record.risk_level, needsConfirmation: record.risk_confirmed }));

export const activePlanTasks = (tasks = []) => tasks.filter((task) => task.status !== 'cancelled');

export const canCreatePlanTasks = (plan, tasks = []) => planAllowsTaskStart(plan?.status) && activePlanTasks(tasks).length === 0;
