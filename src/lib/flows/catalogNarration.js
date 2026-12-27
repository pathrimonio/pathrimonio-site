import { FINDING_KINDS, FINDING_PRIORITIES, FINDING_SEVERITIES, sortFindings, summarizeFindings } from '../analysis/projectAnalysis.js';
import { buildNarration, capitalize, clean, firstSentence, joinNames, plural } from '../narration/script.js';
import { FLOW_KINDS, RULE_CATEGORIES, RULE_STATUSES } from './flowModel.js';
import { VERSION_STATUSES, describeDiff, diffFlows, formatFieldValue, versionToFlow } from './flowVersions.js';

const countBy = (items, labels, pick) =>
  Object.entries(labels)
    .map(([key, label]) => [items.filter((item) => pick(item) === key).length, label])
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${count} de ${label.toLowerCase()}`);

/** `usage` es el mapa del catálogo: id de la regla → pasos donde se aplica. */
export function rulesNarration(rules, usage = new Map()) {
  const unused = rules.filter((rule) => rule.status !== 'deprecated' && !usage.get(rule.id)?.length);
  const drafts = rules.filter((rule) => rule.status === 'draft');
  return buildNarration({
    heading: 'Reglas de negocio',
    brief: [
      { id: 'total', label: 'En pantalla', text: `${plural(rules.length, 'regla', 'reglas')}: ${joinNames(countBy(rules, RULE_CATEGORIES, (r) => r.category))}` },
      drafts.length > 0 && { id: 'drafts', label: 'En borrador', text: joinNames(drafts.map((r) => r.name || r.code), 3) },
      { id: 'unused', label: 'Sin aplicar', text: unused.length ? joinNames(unused.map((r) => r.name || r.code), 3) : 'Ninguna: todas se usan en algún paso' }
    ],
    full: rules.flatMap((rule) => {
      const steps = usage.get(rule.id) || [];
      return [
        `${rule.code}, ${clean(rule.name)}`,
        `${RULE_CATEGORIES[rule.category]}, ${RULE_STATUSES[rule.status].toLowerCase()}`,
        clean(rule.statement),
        clean(rule.source) && `Fuente: ${clean(rule.source)}`,
        steps.length ? `Se aplica en: ${joinNames(steps, 3)}` : 'No se aplica en ningún paso'
      ];
    })
  });
}

export function traceabilityNarration(analysis, labels) {
  const { coverage, trace } = analysis;
  // Una cobertura nula significa que no había nada que medir: leerla sería «null %».
  const measured = [
    [coverage.businessImplementedPct, 'procesos implementados'],
    [coverage.storiesCoveragePct, 'historias cubiertas'],
    [coverage.rulesUsagePct, 'reglas aplicadas'],
    [coverage.structuralPct, 'flujos consistentes']
  ].filter(([value]) => value !== null);
  const missing = trace.filter((row) => !row.implementations.length).map((row) => row.flow.name || row.flow.code);
  const nameOf = (item) => [item.code, item.name].filter(Boolean).join(', ');
  const gaps = [
    ['Historias sin flujo', analysis.storiesWithoutFlow.map((s) => labels.story(s.id))],
    ['Reglas sin aplicar', analysis.unusedRules.map(nameOf)],
    ['Reglas sin historia', analysis.rulesWithoutStory.map(nameOf)],
    ['Actores sin participación', analysis.actorsWithoutFlow.map((a) => a.name)],
    ['Flujos de software sin proceso', analysis.softwareWithoutBusiness.map(nameOf)],
    ['Referencias rotas', analysis.brokenReferences.map((r) => `${r.flowCode}, ${r.stepLabel}`)]
  ].filter(([, items]) => items.length);
  return buildNarration({
    heading: 'Trazabilidad del proyecto',
    brief: [
      {
        id: 'coverage',
        label: 'Cobertura',
        text: joinNames(measured.map(([value, label]) => `${value}% de ${label}`))
      },
      { id: 'missing', label: 'Sin software', text: missing.length ? joinNames(missing, 3) : trace.length ? 'Ninguno: todos los procesos tienen un flujo' : 'Aún no hay procesos de negocio' },
      { id: 'gaps', label: 'Por enlazar', text: gaps.length ? capitalize(joinNames(gaps.map(([title, items]) => `${title.toLowerCase()}: ${items.length}`))) : 'Nada pendiente' }
    ],
    full: [
      ...measured.map(([value, label]) => `${capitalize(label)}: ${value}%`),
      ...trace.map((row) =>
        row.implementations.length
          ? `${row.flow.name || row.flow.code}: lo implementa ${joinNames(row.implementations.map((f) => f.name || f.code))}`
          : `${row.flow.name || row.flow.code}: sin flujo de software`
      ),
      ...gaps.map(([title, items]) => `${title}, ${items.length}: ${joinNames(items, 30)}`)
    ]
  });
}

/** `findings` son los que deja ver el filtro; el resumen siempre cuenta el análisis entero. */
export function analysisNarration(analysis, findings = analysis.findings) {
  const summary = summarizeFindings(analysis.findings);
  const first = sortFindings(analysis.findings).slice(0, 3);
  const priorities = Object.entries(FINDING_PRIORITIES)
    .filter(([key]) => summary.byPriority[key])
    .map(([key, label]) => `${label.toLowerCase()}: ${summary.byPriority[key]}`);
  return buildNarration({
    heading: `Análisis: ${analysis.title || analysis.code}`,
    brief: [
      { id: 'about', label: 'Conclusión', text: firstSentence(analysis.summary) },
      { id: 'total', label: 'Hallazgos', text: summary.total ? `${summary.total}. Por prioridad, ${joinNames(priorities)}` : 'Ninguno registrado' },
      { id: 'first', label: 'Lo primero', text: joinNames(first.map((f) => f.title || f.id)) },
      { id: 'areas', label: 'Áreas', text: joinNames(summary.areas, 4) }
    ],
    full: [
      clean(analysis.summary),
      clean(analysis.scope) && `Qué se revisó: ${clean(analysis.scope)}`,
      findings.length < summary.total ? `Con el filtro actual se leen ${findings.length} de ${summary.total} hallazgos` : plural(summary.total, 'hallazgo', 'hallazgos'),
      ...findings.flatMap((f) => [
        `${f.title || f.id}`,
        `${FINDING_KINDS[f.kind].label}, prioridad ${FINDING_PRIORITIES[f.priority].toLowerCase()}, gravedad ${FINDING_SEVERITIES[f.severity].label.toLowerCase()}, área ${f.area}`,
        clean(f.detail),
        clean(f.recommendation) && `Qué hacer: ${clean(f.recommendation)}`
      ])
    ]
  });
}

export function versionNarration(version, currentFlow, { actors = new Map(), flowsById = new Map() } = {}) {
  const diff = diffFlows(currentFlow, versionToFlow(version, currentFlow));
  const { added, removed, changed } = diff.steps;
  const stepName = (step) => clean(step.label) || 'paso sin nombre';
  const value = (field, raw) => {
    const text = formatFieldValue(field, raw, { actorsById: actors, flowsById });
    return text === '—' ? 'vacío' : text;
  };
  return buildNarration({
    heading: `${FLOW_KINDS[version.kind].label}: ${version.name || 'sin nombre'}, versión ${version.versionNumber}, ${VERSION_STATUSES[version.status].toLowerCase()}`,
    brief: [
      { id: 'why', label: 'Por qué', text: firstSentence(version.changeSummary) },
      { id: 'diff', label: 'Qué cambia', text: describeDiff(diff) },
      { id: 'added', label: 'Se agrega', text: currentFlow ? joinNames(added.map(stepName), 3) : '' },
      { id: 'removed', label: 'Se quita', text: joinNames(removed.map(stepName), 3) }
    ],
    full: [
      clean(version.changeSummary),
      currentFlow ? `Comparada con la vigente, versión ${currentFlow.version}` : 'Todavía no existe una versión vigente',
      !diff.hasChanges && 'No tiene cambios',
      ...diff.fields.map((f) => (currentFlow ? `${f.label}: antes, ${value(f.field, f.before)}. Ahora, ${value(f.field, f.after)}` : `${f.label}: ${value(f.field, f.after)}`)),
      ...added.map((step) => `Paso nuevo: ${stepName(step)}`),
      ...removed.map((step) => `Paso quitado: ${stepName(step)}`),
      ...changed.map((item) => `Paso cambiado: ${stepName(item.step)}. Cambia: ${joinNames(item.fields)}`)
    ]
  });
}
