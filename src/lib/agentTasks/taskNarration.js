import { buildNarration, capitalize, clean, firstSentence, joinNames, plural } from '../narration/script.js';
import { AGENT_TASK_PRIORITIES, AGENT_TASK_STATUSES } from './agentTaskModel.js';
import { EVIDENCE_STATUSES, QUALITY_GATES, countPendingReview, openGates, taskEvidence, taskQualityGates, taskReviewState } from './qualityGates.js';

const RISK_WORDS = { bajo: 'bajo', medio: 'medio', alto: 'alto', critico: 'crítico' };
const REVIEW_WORDS = { pending: 'por revisar', approved: 'aprobada' };

const list = (value) => (Array.isArray(value) ? value.map(clean).filter(Boolean) : []);
const statusOf = (task) => {
  const review = REVIEW_WORDS[taskReviewState(task)];
  return `${AGENT_TASK_STATUSES[task.status] || task.status}${review ? `, ${review}` : ''}`;
};

export function taskNarration(task, verification = null) {
  const evidence = new Map(taskEvidence(task).map((row) => [row.gate, row]));
  const confirmed = new Set(task.result_details?.review?.confirmed_gates || []);
  const criteria = list(task.acceptance_criteria);
  const gates = taskQualityGates(task);
  const isDone = task.status === 'done';
  const pending = openGates(task).filter((id) => !confirmed.has(id));
  const proven = gates.filter((id) => evidence.get(id)?.status === 'passed' || confirmed.has(id));
  const history = task.result_details?.review_history || [];
  const gateNames = (ids) => joinNames(ids.map((id) => QUALITY_GATES[id].label));

  return buildNarration({
    heading: `Tarea: ${clean(task.title)}`,
    brief: [
      { id: 'status', label: 'Estado', text: statusOf(task) },
      { id: 'github', label: 'En GitHub', text: verification?.label || '' },
      { id: 'ask', label: 'Se pidió', text: firstSentence(task.problem) || firstSentence(task.instructions) },
      { id: 'result', label: 'Se hizo', text: firstSentence(task.result_summary) },
      { id: 'proven', label: 'Comprobado', text: gateNames(proven) },
      isDone && gates.length > 0 && { id: 'pending', label: 'Falta comprobar', text: pending.length ? gateNames(pending) : 'Nada' },
      { id: 'risk', label: 'Riesgo', text: capitalize(RISK_WORDS[task.risk_level] || '') }
    ],
    full: [
      `Estado: ${statusOf(task)}, prioridad ${(AGENT_TASK_PRIORITIES[task.priority] || clean(task.priority)).toLowerCase()}`,
      verification && `Comprobado en GitHub: ${verification.label}. ${verification.reason}`,
      clean(task.claimed_by) && `La tomó ${clean(task.claimed_by)}`,
      clean(task.problem) && `Problema: ${clean(task.problem)}`,
      clean(task.instructions) && 'Lo que se pidió',
      clean(task.instructions),
      criteria.length > 0 && 'Criterios de aceptación',
      ...criteria,
      clean(task.risk_summary) && `Riesgo: ${clean(task.risk_summary)}`,
      clean(task.result_summary) && `Resultado: ${clean(task.result_summary)}`,
      list(task.result_files).length > 0 && `Tocó ${plural(list(task.result_files).length, 'archivo', 'archivos')}`,
      ...(isDone && gates.length ? ['Calidad'] : []),
      ...(isDone
        ? gates.map((id) => {
            const row = evidence.get(id);
            const status = confirmed.has(id) ? 'confirmada en la revisión' : row ? EVIDENCE_STATUSES[row.status].toLowerCase() : 'sin evidencia';
            return `${QUALITY_GATES[id].label}, ${status}${clean(row?.detail) ? `: ${clean(row.detail)}` : ''}`;
          })
        : []),
      ...history.map((entry) => `${entry.verdict === 'approved' ? 'Aprobada' : 'Cambios pedidos'} por ${entry.by}${clean(entry.note) ? `: ${clean(entry.note)}` : ''}`)
    ]
  });
}

/**
 * `visible` son las tareas que deja ver el filtro, en el orden de la cola; el resumen cuenta todas.
 * `groups` las trae agrupadas por plan, en el orden en que se ven.
 */
export function taskQueueNarration(
  tasks,
  visible,
  projectLabel = (id) => id,
  groups = [{ planId: null, tasks: visible }],
  verificationOf = () => null
) {
  const withStatus = (status) => tasks.filter((task) => task.status === status);
  const count = (status, one, many) => withStatus(status).length > 0 && plural(withStatus(status).length, one, many);
  const next = visible.find((task) => task.status === 'queued');
  const review = tasks.filter((task) => taskReviewState(task) === 'pending');
  const totals = [
    count('queued', 'en cola', 'en cola'),
    count('in_progress', 'en curso', 'en curso'),
    count('done', 'completada', 'completadas'),
    count('failed', 'fallida', 'fallidas')
  ].filter(Boolean);
  return buildNarration({
    heading: 'Tareas para agentes',
    brief: [
      { id: 'totals', label: 'La cola', text: joinNames(totals) || 'Sin tareas activas' },
      { id: 'doing', label: 'En curso', text: joinNames(withStatus('in_progress').map((t) => clean(t.title)), 3) },
      { id: 'next', label: 'Sigue', text: next && clean(next.title) },
      { id: 'review', label: 'Esperan revisión', text: countPendingReview(tasks) ? joinNames(review.map((t) => clean(t.title)), 3) : 'Ninguna' }
    ],
    full: [
      plural(visible.length, 'tarea en pantalla', 'tareas en pantalla'),
      ...groups.flatMap((group) => [
        group.planId ? `Plan: ${clean(group.title)}, ${group.done} de ${group.total} completadas` : groups.length > 1 && 'Tareas sin plan',
        ...group.tasks.flatMap((task) => [
          `${clean(task.title)}, de ${projectLabel(task.project_id)}`,
          statusOf(task),
          verificationOf(task) && `En GitHub: ${verificationOf(task).label}`,
          firstSentence(task.result_summary) && `Resultado: ${firstSentence(task.result_summary)}`
        ])
      ])
    ]
  });
}
