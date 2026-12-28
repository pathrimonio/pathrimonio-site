import { buildNarration, capitalize, firstSentence, joinNames } from '../narration/script.js';
import { CONTEXT_KINDS, describeEntity } from '../agentTasks/agentTaskModel.js';
import { PLAN_CONTEXT_KEYS, PLAN_POINTS, PLAN_STATUSES, missingPlanPoints } from './planModel.js';
import { normalizePlanContent } from './planView.js';

const RISK_LEVEL_WORDS = { bajo: 'bajo', medio: 'medio', alto: 'alto', critico: 'crítico' };
const CONTEXT_BY_KEY = Object.fromEntries(CONTEXT_KINDS.map((kind) => [kind.key, kind]));

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

function contextLines(section, workspace) {
  const groups = PLAN_CONTEXT_KEYS.flatMap((key) => {
    const { label, source } = CONTEXT_BY_KEY[key];
    const names = (Array.isArray(section[key]) ? section[key] : []).map((id) => {
      const item = (workspace[source] || []).find((candidate) => String(candidate.id) === String(id));
      return item ? describeEntity(source, item) : String(id);
    });
    return names.length ? [`${label}: ${names.join('; ')}`] : [];
  });
  return [...groups, clean(section.notes)];
}

function pointLines(point, section, workspace) {
  if (point.kind === 'list') return section.map(clean);
  if (point.kind === 'context') return contextLines(section, workspace);
  if (point.kind === 'questions') {
    const questions = section.filter((item) => clean(item?.question));
    if (!questions.length) return ['Sin preguntas abiertas'];
    return questions.flatMap((item) => [
      `Pregunta: ${clean(item.question)}`,
      clean(item.answer) ? `Respuesta: ${clean(item.answer)}` : 'Sin respuesta todavía'
    ]);
  }
  if (point.key === 'data_security') return [section.not_applicable ? 'No aplica' : '', clean(section.detail)];
  if (point.key === 'risks') {
    const level = RISK_LEVEL_WORDS[section.level];
    return [level ? `Nivel de riesgo: ${level}` : '', clean(section.summary)];
  }
  return point.fields.map(([field, label]) => (clean(section[field]) ? `${capitalize(label)}: ${clean(section[field])}` : ''));
}

/** Guion del plan para leerlo en voz alta: estado, los once puntos en orden y lo que falta en cada uno. */
export function planNarrationText(plan, { workspace = {}, projectLabel = '', verification = null } = {}) {
  if (!plan) return '';
  const content = normalizePlanContent(plan.content);
  const missing = missingPlanPoints(plan.content);
  const missingByKey = new Map(missing.map((item) => [item.key, item.detail]));

  const intro = [
    `Plan: ${clean(plan.title) || 'sin título'}`,
    projectLabel && `Proyecto: ${projectLabel}`,
    `Estado: ${PLAN_STATUSES[plan.status] || plan.status}, versión ${plan.version || 1}`,
    verification && `Comprobado en GitHub: ${verification.label}. ${verification.summary ? `${verification.summary}. ` : ''}${verification.reason}`,
    plan.status === 'draft' && clean(plan.review_note) && `Devuelto con esta nota: ${clean(plan.review_note)}`,
    missing.length > 0 &&
      `${missing.length === 1 ? 'Falta completar un punto' : `Falta completar ${missing.length} puntos`}: ${missing.map((item) => item.label).join(', ')}`
  ];

  const points = PLAN_POINTS.flatMap((point, index) => [
    `Punto ${index + 1}, ${point.label}`,
    ...pointLines(point, content[point.key], workspace),
    missingByKey.has(point.key) && `Falta: ${missingByKey.get(point.key)}`
  ]);

  return [...intro, ...points, 'Fin del plan'].filter(Boolean).join('\n');
}

export function planNarration(plan, options = {}) {
  const content = normalizePlanContent(plan.content);
  const missing = missingPlanPoints(plan.content).map((item) => item.label);
  const unanswered = content.open_questions.filter((item) => clean(item?.question) && !clean(item.answer)).length;
  const level = RISK_LEVEL_WORDS[content.risks.level];
  const { lines, briefText } = buildNarration({
    heading: `Plan: ${clean(plan.title) || 'sin título'}, ${(PLAN_STATUSES[plan.status] || plan.status).toLowerCase()}`,
    brief: [
      {
        id: 'verified',
        label: 'En GitHub',
        text: options.verification ? [options.verification.label, options.verification.summary].filter(Boolean).join('. ') : ''
      },
      { id: 'problem', label: 'Problema', text: firstSentence(content.problem.statement) },
      { id: 'result', label: 'Resultado', text: firstSentence(content.expected_result.statement) },
      { id: 'decision', label: 'Decisión', text: firstSentence(content.technical_decision.chosen) },
      { id: 'risk', label: 'Riesgo', text: [level && capitalize(level), firstSentence(content.risks.summary)].filter(Boolean).join('. ') },
      { id: 'missing', label: 'Falta', text: missing.length ? joinNames(missing, 4) : 'Nada: los once puntos están completos' },
      unanswered > 0 && { id: 'questions', label: 'Preguntas', text: `${unanswered} sin responder` }
    ],
    full: []
  });
  return { lines, briefText, fullText: planNarrationText(plan, options) };
}
