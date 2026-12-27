import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PLAN_POINTS,
  PLAN_STATUSES,
  PLAN_TRANSITIONS,
  canTransitionPlan,
  emptyPlanContent,
  isPlanComplete,
  joinParts,
  makePlanId,
  missingPlanPoints,
  planAllowsTaskStart,
  planMissingMessage,
  taskBlockedByPlanMessage
} from '../src/lib/plans/planModel.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const migration = readFileSync(join(root, 'supabase/migrations/20261224001000_development_plans.sql'), 'utf8');

const fullPlan = () => ({
  problem: { statement: 'Se programa sin plan aprobado', affected: 'Equipo técnico' },
  expected_result: { statement: 'Toda tarea nace de un plan', measure: 'Tareas con plan sobre el total' },
  scope: { includes: 'Tablas y reglas', excludes: 'MCP y pantallas' },
  context: { dataModelIds: ['DM-agent_tasks'], notes: '' },
  acceptance_criteria: ['Un plan incompleto no pasa a revisión'],
  technical_decision: { chosen: 'Disparadores', discarded: 'Solo en el código', reason: 'La llave de servicio se salta RLS' },
  risks: { level: 'alto', summary: 'Bloquear tareas existentes' },
  data_security: { detail: 'Dos tablas nuevas con RLS del equipo', not_applicable: false },
  tests: ['Migración dos veces en Postgres local'],
  release: { deploy: 'Aplicar la migración', rollback: 'Ejecutar la reversión' },
  open_questions: [{ question: '¿Quién aprueba?', answer: 'Administradores' }]
});

test('el plan tiene los once puntos de la sección 5 del SDD', () => {
  assert.equal(PLAN_POINTS.length, 11);
  assert.deepEqual(Object.keys(emptyPlanContent()), PLAN_POINTS.map((point) => point.key));
});

test('un plan completo no tiene faltantes', () => {
  assert.deepEqual(missingPlanPoints(fullPlan()), []);
  assert.equal(isPlanComplete(fullPlan()), true);
  assert.equal(planMissingMessage('PLAN-1', fullPlan()), '');
});

test('un plan vacío dice qué falta en cada punto, menos preguntas abiertas si no hay ninguna', () => {
  const missing = missingPlanPoints(emptyPlanContent());
  assert.equal(missing.length, 10);
  assert.ok(!missing.some((item) => item.key === 'open_questions'));
  assert.deepEqual(missingPlanPoints({}).map((item) => item.key), missing.map((item) => item.key));
  assert.equal(missingPlanPoints(null).length, 10);
});

test('cada punto nombra solo la parte que falta', () => {
  const plan = fullPlan();
  plan.problem.affected = '   ';
  plan.scope = { includes: '', excludes: '' };
  plan.risks.level = 'enorme';
  plan.technical_decision.discarded = '';
  assert.deepEqual(missingPlanPoints(plan).map((item) => item.message), [
    'Problema (a quién afecta)',
    'Alcance (qué incluye y qué queda fuera)',
    'Decisión técnica (la alternativa descartada)',
    'Riesgos (el nivel de riesgo evaluado)'
  ]);
});

test('el contexto vale con referencias o con una nota de que todo es nuevo', () => {
  const plan = fullPlan();
  plan.context = { storyIds: [], notes: '' };
  assert.deepEqual(missingPlanPoints(plan).map((item) => item.key), ['context']);
  plan.context = { notes: 'Las tablas son nuevas' };
  assert.equal(isPlanComplete(plan), true);
  plan.context = { flowIds: ['', 'FS-003'] };
  assert.equal(isPlanComplete(plan), true);
});

test('las listas exigen un elemento con texto y las preguntas abiertas deben tener respuesta', () => {
  const plan = fullPlan();
  plan.acceptance_criteria = ['  '];
  plan.tests = 'una prueba';
  plan.open_questions = [{ question: '¿Se carga el historial?', answer: '' }];
  assert.deepEqual(missingPlanPoints(plan).map((item) => item.key), ['acceptance_criteria', 'tests', 'open_questions']);
  plan.open_questions = 'ninguna';
  assert.ok(missingPlanPoints(plan).some((item) => item.key === 'open_questions'));
});

test('el mensaje para el agente lista los puntos que faltan', () => {
  const plan = fullPlan();
  delete plan.release;
  assert.equal(
    planMissingMessage('PLAN-7', plan),
    'El plan PLAN-7 no puede pasar a revisión porque le faltan estos puntos: Publicación (cómo se despliega y cómo se revierte). Complétalos y vuelve a enviarlo.'
  );
});

test('las partes se unen con comas y una «y» final', () => {
  assert.equal(joinParts([]), '');
  assert.equal(joinParts(['a']), 'a');
  assert.equal(joinParts(['a', 'b', 'c']), 'a, b y c');
});

test('los estados siguen el flujo y solo un plan aprobado o en curso deja tomar tareas', () => {
  assert.deepEqual(Object.keys(PLAN_STATUSES), ['draft', 'in_review', 'approved', 'in_progress', 'done', 'cancelled']);
  assert.equal(canTransitionPlan('draft', 'in_review'), true);
  assert.equal(canTransitionPlan('draft', 'approved'), false);
  assert.equal(canTransitionPlan('draft', 'in_progress'), false);
  assert.equal(canTransitionPlan('in_review', 'approved'), true);
  assert.equal(canTransitionPlan('done', 'draft'), false);
  assert.deepEqual(['draft', 'in_review', 'approved', 'in_progress', 'done', 'cancelled'].filter(planAllowsTaskStart), ['approved', 'in_progress']);
  assert.equal(taskBlockedByPlanMessage('TASK-1', { id: 'PLAN-1', status: 'approved' }), '');
  assert.match(taskBlockedByPlanMessage('TASK-1', { id: 'PLAN-1', status: 'in_review' }), /^La tarea TASK-1 pertenece al plan PLAN-1, que está en estado «En revisión»/);
});

test('los códigos de plan siguen el formato de las tareas', () => {
  assert.match(makePlanId(Date.UTC(2026, 11, 24)), /^PLAN-[0-9A-Z]{8,}$/);
});

test('la migración usa los mismos textos que el módulo', () => {
  for (const point of PLAN_POINTS) {
    if (point.fields?.length === 1) {
      const literal = `'${point.label} (${point.fields[0][1]})'`;
      assert.ok(migration.includes(literal), `falta ${literal} en la migración`);
    } else if (point.fields) {
      assert.ok(migration.includes(`'${point.label} (' ||`), `falta la etiqueta ${point.label} en la migración`);
      for (const [, text] of point.fields) assert.ok(migration.includes(`'${text}'`), `falta «${text}» en la migración`);
    } else {
      assert.ok(migration.includes(`'${point.label} (${point.missing})'`), `falta «${point.label} (${point.missing})» en la migración`);
    }
  }
  for (const [status, label] of Object.entries(PLAN_STATUSES)) {
    assert.ok(migration.includes(`when '${status}' then '${label}'`), `falta la etiqueta del estado ${status}`);
  }
  assert.ok(migration.includes('no puede pasar a revisión porque le faltan estos puntos: %. Complétalos y vuelve a enviarlo.'));
  assert.ok(migration.includes(
    'La tarea % pertenece al plan %, que está en estado «%». Solo se puede tomar cuando una persona administradora aprueba el plan en el portal. No trabajes esta tarea; avisa a la persona.'
  ));
});

test('la migración permite las mismas transiciones que el módulo', () => {
  for (const [from, targets] of Object.entries(PLAN_TRANSITIONS)) {
    if (!targets.length) {
      assert.ok(!new RegExp(`when '${from}' then array\\[`).test(migration), `${from} no debería tener salidas`);
      continue;
    }
    const expected = `when '${from}' then array[${targets.map((to) => `'${to}'`).join(', ')}]`;
    assert.ok(migration.includes(expected), `falta «${expected}» en la migración`);
  }
});

function mcpSources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : mcpSources(full);
    return /\.(mjs|js)$/.test(entry.name) ? [full] : [];
  });
}

test('el MCP no ofrece ninguna herramienta para aprobar planes (regla 2 del SDD)', () => {
  const offenders = mcpSources(join(root, 'mcp')).filter((file) =>
    /registerTool\(\s*['"`][^'"`]*(approve[^'"`]*plan|plan[^'"`]*approv)/i.test(readFileSync(file, 'utf8'))
  );
  assert.deepEqual(offenders, []);
});
