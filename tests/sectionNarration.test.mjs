import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFlows } from '../src/lib/flows/flowAnalysis.js';
import { normalizeFlow, normalizeRule } from '../src/lib/flows/flowModel.js';
import { normalizeVersion } from '../src/lib/flows/flowVersions.js';
import { analysisNarration, rulesNarration, traceabilityNarration, versionNarration } from '../src/lib/flows/catalogNarration.js';
import { normalizeAnalysis } from '../src/lib/analysis/projectAnalysis.js';
import { taskNarration, taskQueueNarration } from '../src/lib/agentTasks/taskNarration.js';
import { activityNarration } from '../src/lib/portal/activityNarration.js';
import { storiesNarration, storyNarrationText } from '../src/lib/portal/storyNarration.js';
import { docNarration } from '../src/lib/docs/docNarration.js';
import { planNarration } from '../src/lib/plans/planNarration.js';
import { emptyPlanContent } from '../src/lib/plans/planModel.js';

const byId = (narration) => Object.fromEntries(narration.lines.map((line) => [line.id, line.text]));

const rule = normalizeRule({ id: 'R1', code: 'RN-001', name: 'Tope diario', statement: 'Máximo cinco por día', category: 'validation', status: 'active' });
const flow = normalizeFlow({
  id: 'F1', code: 'PN-001', kind: 'business', name: 'Vender', version: 1,
  steps: [{ id: 'S1', type: 'start', label: 'Llega', next: [{ to: 'S2' }] }, { id: 'S2', type: 'end', label: 'Compra' }]
});

test('las reglas dicen cuáles no se aplican y dónde se usa cada una', () => {
  assert.equal(byId(rulesNarration([rule])).unused, 'Tope diario');
  const used = rulesNarration([rule], new Map([['R1', ['PN-001 · Pagar']]]));
  assert.match(byId(used).unused, /^Ninguna/);
  assert.match(used.fullText, /Máximo cinco por día\nSe aplica en: PN-001 · Pagar/);
});

test('la trazabilidad nombra los procesos sin software y lo que falta enlazar', () => {
  const narration = traceabilityNarration(analyzeFlows({ flows: [flow], rules: [rule], actors: [{ id: 'A1', name: 'Caja' }] }), { story: (id) => id });
  assert.equal(byId(narration).missing, 'Vender');
  assert.match(narration.fullText, /Vender: sin flujo de software/);
  assert.match(narration.fullText, /Actores sin participación, 1: Caja/);
});

test('el análisis empieza por lo urgente y avisa si el filtro oculta hallazgos', () => {
  const analysis = normalizeAnalysis({
    title: 'Revisión', summary: 'Falla el pago. Hay más.',
    findings: [
      { id: 'H-01', title: 'Texto confuso', priority: 'P2', area: 'Ventas' },
      { id: 'H-02', title: 'No cobra', priority: 'P0', area: 'Pagos', recommendation: 'Reintentar' }
    ]
  });
  const brief = byId(analysisNarration(analysis));
  assert.equal(brief.first, 'No cobra y Texto confuso');
  assert.equal(brief.about, 'Falla el pago.');
  assert.match(analysisNarration(analysis, [analysis.findings[0]]).fullText, /se leen 1 de 2 hallazgos/);
});

test('una versión propuesta cuenta el motivo, lo que se agrega y lo que se quita', () => {
  const version = normalizeVersion({
    id: 'V', projectId: 'demo', flowId: 'F1', flowCode: 'PN-001', kind: 'business', versionNumber: 2, status: 'proposed',
    name: 'Vender en línea', changeSummary: 'Se cobra antes.',
    steps: [{ id: 'S1', type: 'start', label: 'Llega', next: [{ to: 'S3' }] }, { id: 'S3', type: 'task', label: 'Paga' }]
  });
  const narration = versionNarration(version, flow);
  assert.equal(byId(narration).added, 'Paga');
  assert.equal(byId(narration).removed, 'Compra');
  assert.match(narration.fullText, /Nombre: antes, Vender\. Ahora, Vender en línea/);
  assert.match(versionNarration(version, null).fullText, /Todavía no existe una versión vigente/);
});

const doneTask = {
  id: 'T1', project_id: 'demo', title: 'Avisar reclamos', status: 'done', priority: 'high', instructions: 'Manda un correo.', risk_level: 'medio',
  acceptance_criteria: ['Llega en un minuto'], result_summary: 'Se manda el correo.', result_files: ['a.js'], prompt: 'PROMPT INTERNO',
  context_refs: { qualityGates: ['pruebas', 'operacion', 'usuario'] },
  result_details: { quality: { evidence: [{ gate: 'pruebas', status: 'passed', detail: '10 de 10' }, { gate: 'operacion', status: 'pending', detail: 'Sin desplegar' }] } }
};

test('la tarea separa lo comprobado de lo que falta, y no lee el prompt', () => {
  const narration = taskNarration(doneTask);
  const brief = byId(narration);
  assert.equal(brief.status, 'Completada, por revisar');
  assert.equal(brief.proven, 'Pruebas');
  assert.equal(brief.pending, 'Operación en producción y Validación con un usuario real');
  assert.match(narration.fullText, /Operación en producción, pendiente: Sin desplegar/);
  assert.doesNotMatch(narration.fullText, /PROMPT INTERNO|a\.js/);
});

test('una tarea que no se ha cerrado no afirma nada sobre su calidad', () => {
  const narration = taskNarration({ ...doneTask, status: 'queued', result_summary: null, result_details: {} });
  assert.equal(byId(narration).pending, undefined);
  assert.equal(byId(narration).proven, undefined);
  assert.doesNotMatch(narration.fullText, /Calidad|sin evidencia/);
});

test('la cola dice qué sigue y qué espera revisión', () => {
  const queued = { id: 'T2', project_id: 'demo', title: 'Otra', status: 'queued' };
  const narration = taskQueueNarration([doneTask, queued], [queued], () => 'Demo');
  assert.deepEqual(byId(narration), { totals: '1 en cola y 1 completada', next: 'Otra', review: 'Avisar reclamos' });
  assert.match(narration.fullText, /1 tarea en pantalla\nOtra, de Demo/);
});

test('la actividad separa hoy de la semana, omite lo viejo y no lee correos', () => {
  const now = new Date(2026, 4, 20, 15);
  const at = (days) => new Date(2026, 4, 20 - days, 9).toISOString();
  const feed = [
    { kind: 'audit', at: at(0), title: 'ana@demo.test aprobó el plan', projectId: 'demo' },
    { kind: 'inbox', at: at(1), title: 'No carga', projectId: 'demo' },
    { kind: 'audit', at: at(6), title: 'Dentro', projectId: 'otro' },
    { kind: 'audit', at: at(7), title: 'Fuera', projectId: 'demo' }
  ];
  const narration = activityNarration(feed, { now, showProjects: true, projectName: (id) => id.toUpperCase() });
  assert.deepEqual(byId(narration), {
    today: '1 cambio', week: '2 cambios y 1 reporte del buzón', projects: 'DEMO, 2; OTRO, 1', last: 'DEMO: una cuenta aprobó el plan'
  });
  assert.match(narration.fullText, /\nHoy, 1 cambio\n.*\nAyer, 1 reporte del buzón\n/);
  assert.doesNotMatch(narration.fullText, /Fuera|@/);
  assert.match(byId(activityNarration(feed, { now, incomplete: true })).week, /^Al menos/);
  assert.equal(byId(activityNarration([], { now })).week, 'Sin movimientos');
});

test('las historias leen la fórmula y cada criterio con su estado', () => {
  const story = { id: 'US-1', role: 'vecina', action: 'reportar', benefit: 'me atiendan', priority: 'Bloqueante', status: 'Draft', module: 'Buzón', criteria: [{ text: 'Guarda.', checked: true }, { text: 'Avisa', checked: false }] };
  assert.match(storyNarrationText(story), /Como vecina, quiero reportar\nPara que me atiendan\nCriterios de aceptación\nGuarda: verificado\nAvisa: pendiente/);
  const brief = byId(storiesNarration([story, { id: 'US-2', status: 'Aprobado por PO', priority: 'Baja' }]));
  assert.equal(brief.approved, '1 de 2');
  assert.equal(brief.blocking, 'reportar');
  assert.equal(brief.missing, 'US-2');
});

test('un documento se lee sin código ni enlaces, con sus tablas y apartados', () => {
  const narration = docNarration({
    path: 'docs/a.md', truncated: true,
    content: '# Guía\n\nExplica **todo** en [este sitio](https://demo.test).\n\n## Uno\n\n```js\nsecreto()\n```\n\n## Dos\n\n| Campo | Uso |\n|---|---|\n| id | clave |\n'
  });
  const brief = byId(narration);
  assert.equal(brief.about, 'Explica todo en este sitio.');
  assert.equal(brief.sections, '2: Uno y Dos');
  assert.match(brief.partial, /solo está disponible el comienzo/);
  assert.match(narration.fullText, /^Documento: Guía\n/);
  assert.match(narration.fullText, /Campo: id; Uso: clave/);
  assert.doesNotMatch(narration.fullText, /secreto|demo\.test/);
  assert.equal(byId(docNarration({ path: 'docs/b.md', content: '' })).sections, undefined);
});

test('el resumen del plan da problema, decisión, riesgo y lo que falta', () => {
  const content = { ...emptyPlanContent(), problem: { statement: 'Nadie se entera. Pasa siempre.', affected: '' }, risks: { level: 'critico', summary: '' } };
  const brief = byId(planNarration({ title: 'Avisos', status: 'draft', content }));
  assert.equal(brief.problem, 'Nadie se entera.');
  assert.equal(brief.risk, 'Crítico');
  assert.match(brief.missing, / y \d+ más$/);
});
