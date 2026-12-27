import test from 'node:test';
import assert from 'node:assert/strict';
import { DECLARED_KINDS, DECLARED_STATES, declaredState } from '../src/lib/verification/declaredState.js';
import { verifiedLevel } from '../src/lib/verification/verifiedLevel.js';
import { AGENT_TASK_STATUSES } from '../src/lib/agentTasks/agentTaskModel.js';
import { PLAN_STATUSES } from '../src/lib/plans/planModel.js';
import { FLOW_STATUSES, RULE_STATUSES } from '../src/lib/flows/flowModel.js';
import { TABLE_STATUS_OPTIONS } from '../src/data/initialDataModels.js';
import { INTERFACE_STATUS_OPTIONS } from '../src/data/initialInterfaces.js';

const NOW = new Date('2026-06-20T12:00:00Z');
const REPO = 'demo/tienda';
const day = (n) => `2026-06-${String(n).padStart(2, '0')}T10:00:00Z`;
const github = (type, at, extra = {}) => ({ type, source: 'github', repository: REPO, commits: ['aaa'], at: day(at), ...extra });
const merge = (at = 1, extra) => github('merge', at, extra);
const ci = (result, at = 2, extra) => github('ci', at, { result, ...extra });
const deploy = (at = 3, extra) => github('deployment', at, { result: 'success', environment: 'production', ...extra });
const confirm = (at = 4) => ({ type: 'confirmation', source: 'person', at: day(at) });
const level = (facts, options) => verifiedLevel(facts, { now: NOW, ...options }).level;

// Estados presentes en la base de producción el 27 de diciembre de 2026.
const IN_USE = {
  story: { Approved: 'pending', 'Aprobado por PO': 'pending', Draft: 'pending', Pendiente: 'pending', 'Under Review': 'pending', 'En Progreso': 'in_progress', Implementada: 'done' },
  interface: { 'Aprobado por Cliente': 'pending', Borrador: 'pending', 'En Revisión': 'pending' },
  data_model: {
    Aplicada: 'done',
    Aprobado: 'pending',
    'Aprobado / Implementado': 'done',
    'Aprobado por Arquitectura': 'pending',
    Borrador: 'pending',
    'En Diseño': 'pending',
    'En Revisión': 'pending',
    Implementada: 'done',
    Implementado: 'done',
    Obsoleto: 'discarded',
    Propuesta: 'pending'
  },
  flow: { draft: 'pending', validated: 'pending', implemented: 'done' },
  rule: { draft: 'pending', active: 'done', deprecated: 'discarded' },
  plan: { approved: 'pending', in_review: 'pending' },
  task: { queued: 'pending', in_progress: 'in_progress', done: 'done' }
};

test('traduce cada estado en uso y conserva el texto original', () => {
  for (const [kind, statuses] of Object.entries(IN_USE)) {
    for (const [status, expected] of Object.entries(statuses)) {
      const result = declaredState(kind, status);
      assert.equal(result.state, expected, `${kind}: ${status}`);
      assert.equal(result.raw, status);
      assert.equal(result.label, DECLARED_STATES[expected]);
    }
  }
});

test('todo estado que el portal ofrece tiene traducción', () => {
  const offered = {
    task: Object.keys(AGENT_TASK_STATUSES),
    plan: Object.keys(PLAN_STATUSES),
    flow: Object.keys(FLOW_STATUSES),
    rule: Object.keys(RULE_STATUSES),
    data_model: TABLE_STATUS_OPTIONS.filter((status) => status !== 'Todos'),
    interface: INTERFACE_STATUS_OPTIONS.filter((status) => status !== 'Todos'),
    story: ['Pendiente', 'En Progreso', 'Implementada', 'Aprobada', 'Aprobado por PO', 'Under Review', 'Draft']
  };
  assert.deepEqual(Object.keys(offered).sort(), [...DECLARED_KINDS].sort());
  for (const [kind, statuses] of Object.entries(offered)) {
    for (const status of statuses) assert.notEqual(declaredState(kind, status).state, 'unknown', `${kind}: ${status}`);
  }
});

test('lo aprobado sigue pendiente y se distingue de lo que nadie aprobó', () => {
  assert.equal(declaredState('data_model', 'Aprobado por Arquitectura').approved, true);
  assert.equal(declaredState('story', 'Pendiente').approved, false);
  assert.equal(declaredState('data_model', 'Implementada').approved, false);
});

test('no depende de tildes, mayúsculas, espacios ni género', () => {
  for (const status of ['IMPLEMENTADA', '  implementado ', 'Aplicado']) assert.equal(declaredState('story', status).state, 'done');
  assert.equal(declaredState('data_model', 'en  diseno').state, 'pending');
  assert.equal(declaredState('interface', 'Rechazada').state, 'discarded');
  assert.equal(declaredState('data_model', 'Obsoleta').state, 'discarded');
});

test('un estado desconocido o vacío queda sin clasificar', () => {
  for (const status of ['Casi listo', '', null, undefined, 'constructor', 'Implementada a medias']) {
    assert.equal(declaredState('story', status).state, 'unknown', String(status));
  }
  assert.equal(declaredState('task', 'Implementada').state, 'unknown');
  assert.throws(() => declaredState('otro', 'done'), /desconocido/);
});

test('sin hechos dice sin prueba, y un PR abierto no prueba nada', () => {
  assert.equal(verifiedLevel([], { now: NOW }).label, 'Sin prueba');
  const open = verifiedLevel([github('pull_request_opened', 1)], { now: NOW });
  assert.equal(open.level, 'none');
  assert.match(open.reason, /abierto/);
});

test('sube de nivel con cada hecho', () => {
  assert.equal(level([merge()]), 'code');
  assert.equal(level([merge(), ci('success')]), 'tested');
  assert.equal(level([merge(), ci('success'), deploy()]), 'published');
  assert.equal(level([merge(), ci('success'), deploy(), confirm()]), 'confirmed');
});

test('el orden de llegada y los repetidos no cambian el resultado', () => {
  const facts = [merge(), ci('failure', 2), ci('success', 3), deploy(4), confirm(5)];
  assert.equal(level(facts), 'confirmed');
  assert.equal(level([...facts].reverse()), 'confirmed');
  assert.equal(level([...facts, ...facts]), 'confirmed');
});

test('con pruebas fallidas no pasa de «En el código», aunque esté publicado y confirmado', () => {
  const result = verifiedLevel([merge(), ci('success', 2), ci('failure', 3), deploy(4), confirm(5)], { now: NOW });
  assert.equal(result.level, 'code');
  assert.equal(result.checks.published, true);
  assert.match(result.reason, /publicado, pero/);
});

test('sin pruebas automáticas puede estar publicado, y lo dice', () => {
  const result = verifiedLevel([merge(), deploy()], { now: NOW });
  assert.equal(result.level, 'published');
  assert.equal(result.checks.tested, false);
  assert.match(result.reason, /sin pruebas automáticas/);
});

test('revertir baja el nivel y volver a fusionar lo recupera', () => {
  const reverted = verifiedLevel([merge(), deploy(), confirm(), github('revert', 5)], { now: NOW });
  assert.equal(reverted.level, 'none');
  assert.match(reverted.reason, /revirtió/);
  assert.equal(level([merge(), github('revert', 5), merge(6, { commits: ['bbb'] })]), 'code');
});

test('volver a una versión anterior en producción quita «Publicado»', () => {
  assert.equal(level([merge(), ci('success'), deploy(3), deploy(4, { commits: ['anterior'] })]), 'tested');
});

test('una vista previa, un despliegue fallido u otro repositorio no publican', () => {
  assert.equal(level([merge(), deploy(3, { environment: 'preview' })]), 'code');
  assert.equal(level([merge(), deploy(3, { result: 'failure' })]), 'code');
  assert.equal(level([merge(), deploy(3, { repository: 'demo/otro' })]), 'code');
  assert.equal(level([merge(), deploy(3), deploy(4, { repository: 'demo/otro', commits: ['zzz'] })]), 'published');
});

test('con varios cambios manda el menos comprobado', () => {
  const second = merge(4, { repository: 'demo/servidor', commits: ['bbb'] });
  assert.equal(level([merge(), ci('success'), deploy(), second]), 'code');
});

test('una confirmación anterior al último cambio no vale', () => {
  assert.equal(level([merge(), deploy(3), confirm(4), merge(5, { commits: ['bbb'] }), deploy(6, { commits: ['aaa', 'bbb'] })]), 'published');
});

test('confirmar no sustituye publicar, salvo en lo que no se despliega', () => {
  const early = verifiedLevel([merge(), ci('success'), confirm()], { now: NOW });
  assert.equal(early.level, 'tested');
  assert.match(early.reason, /falta publicarlo/);
  assert.equal(level([merge(), confirm()], { deploys: false }), 'confirmed');
  assert.equal(level([confirm()], { deploys: false }), 'none');
});

test('lo que informa un agente nunca cuenta como comprobado', () => {
  const claimed = [merge(), ci('success'), deploy(), confirm()].map((fact) => ({ ...fact, source: 'agent' }));
  const result = verifiedLevel(claimed, { now: NOW });
  assert.equal(result.level, 'none');
  assert.equal(result.ignoredFacts, 4);
  assert.equal(level([merge(), deploy(), { ...confirm(), source: 'github' }]), 'published');
});

test('ignora hechos incompletos, sin fecha válida o con fecha futura', () => {
  const broken = [null, {}, merge(1, { at: 'ayer' }), merge(1, { at: null }), merge(25), merge(1, { commits: [] }), merge(1, { repository: '' })];
  const result = verifiedLevel(broken, { now: NOW });
  assert.equal(result.level, 'none');
  assert.equal(result.ignoredFacts, broken.length);
});

test('sin señales recientes no asegura nada, pero recuerda el último nivel', () => {
  const facts = [merge(), ci('success'), deploy()];
  const stale = verifiedLevel(facts, { now: NOW, lastSignals: { [REPO]: day(10) } });
  assert.equal(stale.level, 'none');
  assert.equal(stale.stale, true);
  assert.equal(stale.lastKnownLevel, 'published');
  assert.match(stale.reason, /demo\/tienda/);
  assert.equal(level(facts, { lastSignals: {} }), 'none');
  assert.equal(level(facts, { lastSignals: { [REPO]: day(19) } }), 'published');
});
