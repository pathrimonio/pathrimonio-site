import { FLOW_KINDS, FLOW_STATUSES, STEP_TYPES, validateFlow } from './flowModel.js';

const EMPTY = new Map();
const SEVERITY_ORDER = ['alta', 'media', 'baja'];
const MAX_PURPOSE_CHARS = 220;

// La importación desde Formalia escribe esta frase cuando el lienzo no dice para qué sirve el proceso.
const IMPORT_FILLER = /mapeado en Formalia\.$/;

const clean = (value) => String(value || '').trim();
const nameOf = (step) => clean(step.label) || STEP_TYPES[step.type].label;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function joinNames(names, max = names.length) {
  const shown = names.slice(0, max);
  const parts = names.length > max ? [...shown, `${names.length - max} más`] : shown;
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts.join('');
}

const objectiveLines = (flow) =>
  clean(flow.objective)
    .split('\n')
    .map(clean)
    .filter((line) => line && !IMPORT_FILLER.test(line));

function shortPurpose(flow) {
  const [first = ''] = objectiveLines(flow);
  const sentence = /^.+?[.!?](?=\s|$)/.exec(first)?.[0] || first;
  if (sentence.length <= MAX_PURPOSE_CHARS) return sentence;
  const cut = sentence.slice(0, MAX_PURPOSE_CHARS);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}…`;
}

function participants(flow, actors) {
  const names = flow.steps.map((step) => actors.get(step.actorId)?.name).filter(Boolean);
  const automatic = flow.steps.some((step) => step.type === 'system' && !actors.has(step.actorId));
  return [...new Set([...names, ...(automatic ? ['el sistema'] : [])])];
}

function appliedRules(flow, rules) {
  const ids = [...new Set(flow.steps.flatMap((step) => step.ruleIds))];
  return ids.map((id) => rules.get(id)).filter(Boolean);
}

function reviewText(flow) {
  const issues = validateFlow(flow).sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  if (!issues.length) return 'Nada pendiente';
  return issues.length === 1 ? issues[0].message : `${issues.length} puntos. El más importante: ${issues[0].message}`;
}

/** Lo esencial del proceso en pocas líneas, armado solo con lo registrado. */
export function flowBrief(flow, { actors = EMPTY, rules = EMPTY } = {}) {
  const people = participants(flow, actors);
  const decisions = flow.steps.filter((step) => step.type === 'decision').map(nameOf);
  const ruleNames = appliedRules(flow, rules).map((rule) => rule.name || rule.code);
  const automatic = flow.steps.filter((step) => step.type === 'system').length;
  const manual = flow.steps.filter((step) => step.type === 'task').length;
  const mix = [
    manual && `${manual} de personas`,
    automatic && plural(automatic, 'automático', 'automáticos'),
    decisions.length && plural(decisions.length, 'decisión', 'decisiones')
  ].filter(Boolean);
  return [
    { id: 'path', label: 'Recorrido', text: `${plural(flow.steps.length, 'paso', 'pasos')}${mix.length ? `: ${joinNames(mix)}` : ''}` },
    people.length > 0 && { id: 'people', label: 'Participan', text: joinNames(people, 4) },
    decisions.length > 0 && { id: 'decisions', label: 'Se decide', text: joinNames(decisions, 3) },
    ruleNames.length > 0 && { id: 'rules', label: 'Reglas', text: joinNames(ruleNames, 3) },
    { id: 'review', label: 'Por revisar', text: reviewText(flow) }
  ].filter(Boolean);
}

const boundaryLines = (flow) => [
  clean(flow.triggerEvent) && `Empieza cuando: ${clean(flow.triggerEvent)}`,
  clean(flow.expectedOutcome) && `Termina con: ${clean(flow.expectedOutcome)}`
];

const heading = (flow) => `${FLOW_KINDS[flow.kind].label}: ${clean(flow.name) || 'sin nombre'}`;
const toScript = (lines) => lines.filter(Boolean).join('\n');

export function flowBriefText(flow, maps = {}) {
  const purpose = shortPurpose(flow);
  return toScript([
    heading(flow),
    purpose && `Para qué: ${purpose}`,
    ...boundaryLines(flow),
    ...flowBrief(flow, maps).map((line) => `${line.label}: ${line.text}`)
  ]);
}

function nextLines(flow, step, index) {
  const targetOf = (edge) => {
    const position = flow.steps.findIndex((candidate) => candidate.id === edge.to);
    return position === -1 ? 'un paso que ya no existe' : `el paso ${position + 1}, ${nameOf(flow.steps[position])}`;
  };
  if (step.type === 'decision' || step.next.length > 1) {
    return step.next.map((edge) => `${clean(edge.label) ? `Si es «${clean(edge.label)}»` : 'Otra salida, sin nombre'}: sigue ${targetOf(edge)}`);
  }
  const [edge] = step.next;
  if (!edge) return [step.type !== 'end' && 'Este paso no continúa hacia ninguna parte'];
  return [edge.to !== flow.steps[index + 1]?.id && `Después sigue ${targetOf(edge)}`];
}

/** Guion completo: cada paso con su responsable, su pantalla, sus reglas y hacia dónde continúa. */
export function flowNarrationText(flow, { actors = EMPTY, rules = EMPTY, interfaces = EMPTY } = {}) {
  const steps = flow.steps.flatMap((step, index) => {
    const isBoundary = step.type === 'start' || step.type === 'end';
    const actor = actors.get(step.actorId)?.name;
    const screen = interfaces.get(step.interfaceId)?.title;
    return [
      `Paso ${index + 1}, ${STEP_TYPES[step.type].label}: ${nameOf(step)}`,
      !isBoundary && actor && `Responsable: ${actor}`,
      clean(step.description),
      screen && `Pantalla: ${screen}`,
      ...step.ruleIds
        .map((id) => rules.get(id))
        .filter(Boolean)
        .map((rule) => `Regla: ${[clean(rule.name), clean(rule.statement)].filter(Boolean).join(': ')}`),
      ...nextLines(flow, step, index)
    ];
  });
  const owner = actors.get(flow.ownerActorId)?.name;
  const issues = validateFlow(flow);
  return toScript([
    heading(flow),
    `Estado: ${FLOW_STATUSES[flow.status]}, versión ${flow.version}`,
    ...objectiveLines(flow),
    ...boundaryLines(flow),
    owner && `Dueño del proceso: ${owner}`,
    ...steps,
    ...(issues.length ? [`Por revisar, ${plural(issues.length, 'punto', 'puntos')}`, ...issues.map((issue) => issue.message)] : []),
    'Fin del proceso'
  ]);
}
