import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyPlanContent, isPlanComplete, taskBlockedByPlanMessage } from '../src/lib/plans/planModel.js';
import {
  cleanPlanContent,
  clearPlanDraft,
  editWarning,
  matchesPlanFilter,
  normalizePlanContent,
  planActions,
  planIsEditable,
  planMissingSummary,
  planTaskProgress,
  readPlanDraft,
  sortPlans,
  summarizePlans,
  taskPlanNotice,
  validateReturnNote,
  writePlanDraft
} from '../src/lib/plans/planView.js';
import { NAV_GROUPS, groupNavItems } from '../src/lib/portal/portalNavigation.js';
import { DEFAULT_ROLE_DEFINITIONS, SYSTEM_MODULES } from '../src/auth/permissionsConfig.js';

const root = fileURLToPath(new URL('..', import.meta.url));

// Datos inventados: el repositorio es público.
const fullContent = () => ({
  problem: { statement: 'Los pedidos de la tienda demo se anotan en papel', affected: 'Vendedores de la tienda demo' },
  expected_result: { statement: 'Todos los pedidos quedan registrados', measure: 'Pedidos registrados sobre despachados' },
  scope: { includes: 'Registro de pedidos', excludes: 'Facturación' },
  context: { storyIds: ['US-DEMO-01'], notes: '' },
  acceptance_criteria: ['Un vendedor registra un pedido'],
  technical_decision: { chosen: 'Tabla nueva', discarded: 'Hoja compartida', reason: 'Sin control de acceso' },
  risks: { level: 'medio', summary: 'Pedidos duplicados al migrar' },
  data_security: { detail: 'Tabla con RLS por rol', not_applicable: false },
  tests: ['Prueba de permisos por rol'],
  release: { deploy: 'Aplicar migración', rollback: 'Ejecutar reversión' },
  open_questions: [{ question: '¿Quién aprueba?', answer: 'Administradores' }]
});

const plan = (overrides = {}) => ({
  id: 'PLAN-DEMO1',
  project_id: 'demo',
  title: 'Pedidos demo',
  status: 'draft',
  version: 1,
  content: fullContent(),
  updated_at: '2026-12-24T10:00:00.000Z',
  ...overrides
});

test('los filtros separan abiertos, aprobados y cerrados', () => {
  assert.ok(matchesPlanFilter(plan({ status: 'in_review' }), 'open'));
  assert.ok(!matchesPlanFilter(plan({ status: 'done' }), 'open'));
  assert.ok(matchesPlanFilter(plan({ status: 'in_progress' }), 'approved'));
  assert.ok(matchesPlanFilter(plan({ status: 'cancelled' }), 'all'));
  assert.ok(!matchesPlanFilter(plan({ status: 'draft' }), 'in_review'));
});

test('la lista pone primero lo que espera revisión y luego lo más reciente', () => {
  const sorted = sortPlans([
    plan({ id: 'A', status: 'approved', updated_at: '2026-12-24T12:00:00Z' }),
    plan({ id: 'B', status: 'draft', updated_at: '2026-12-24T09:00:00Z' }),
    plan({ id: 'C', status: 'in_review', updated_at: '2026-12-23T09:00:00Z' }),
    plan({ id: 'D', status: 'draft', updated_at: '2026-12-24T11:00:00Z' })
  ]);
  assert.deepEqual(sorted.map((p) => p.id), ['C', 'D', 'B', 'A']);
  const stats = summarizePlans(sorted);
  assert.equal(stats.draft, 2);
  assert.equal(stats.total, 4);
});

test('el resumen de la lista dice qué le falta al plan', () => {
  assert.equal(planMissingSummary(plan()), 'Completo');
  const sinPruebas = plan({ content: { ...fullContent(), tests: [] } });
  assert.equal(planMissingSummary(sinPruebas), 'Falta: Pruebas');
  assert.match(planMissingSummary(plan({ content: {} })), /^Faltan 10 puntos/);
});

test('normalizar y limpiar no inventan contenido y quitan líneas vacías', () => {
  const normalized = normalizePlanContent({ problem: { statement: 'x' }, tests: 'no es lista' });
  assert.deepEqual(Object.keys(normalized), Object.keys(emptyPlanContent()));
  assert.equal(normalized.problem.affected, '');
  assert.deepEqual(normalized.tests, []);
  const cleaned = cleanPlanContent({
    ...fullContent(),
    tests: ['  Prueba A ', '', '   '],
    open_questions: [{ question: ' ', answer: '' }, { question: '¿Y esto?', answer: '' }]
  });
  assert.deepEqual(cleaned.tests, ['Prueba A']);
  assert.deepEqual(cleaned.open_questions, [{ question: '¿Y esto?', answer: '' }]);
  assert.equal(isPlanComplete(cleaned), false, 'una pregunta sin responder bloquea el envío');
});

test('editar un plan aprobado avisa de la versión nueva y de la nueva aprobación', () => {
  const warning = editWarning(plan({ status: 'approved', version: 3 }));
  assert.match(warning, /versión 4/);
  assert.match(warning, /aprobarlo otra vez/);
  assert.match(editWarning(plan({ status: 'in_progress', version: 1 })), /versión 2/);
  assert.equal(editWarning(plan({ status: 'draft' })), '');
  assert.equal(planIsEditable(plan({ status: 'done' })), false);
  assert.equal(planIsEditable(plan({ status: 'in_review' })), true);
});

test('solo un administrador ve aprobar y devolver; un plan incompleto no se envía', () => {
  const inReview = plan({ status: 'in_review' });
  const collaborator = planActions(inReview, { isStaff: true, isAdmin: false });
  assert.equal(collaborator.approve, false);
  assert.equal(collaborator.returnPlan, false);
  const admin = planActions(inReview, { isStaff: true, isAdmin: true });
  assert.equal(admin.approve, true);
  assert.equal(admin.returnPlan, true);
  assert.equal(planActions(inReview, { isStaff: true, isAdmin: true, dirty: true }).approveBlocked, true);

  const incomplete = planActions(plan({ content: {} }), { isStaff: true });
  assert.equal(incomplete.submit, true);
  assert.equal(incomplete.submitBlocked, true);
  assert.equal(planActions(plan(), { isStaff: true }).submitBlocked, false);
  assert.equal(planActions(plan(), { isStaff: false }).submit, false);
});

test('devolver exige una nota que explique qué cambiar', () => {
  assert.match(validateReturnNote('   '), /obligatoria/);
  assert.match(validateReturnNote('mal'), /Explica/);
  assert.equal(validateReturnNote('Falta definir quién aprueba los pedidos'), '');
});

test('el avance del plan cuenta sus tareas completadas', () => {
  const progress = planTaskProgress([{ status: 'done' }, { status: 'queued' }, { status: 'in_progress' }, { status: 'done' }]);
  assert.deepEqual([progress.total, progress.done, progress.queued, progress.in_progress, progress.percent], [4, 2, 1, 1, 50]);
  assert.equal(planTaskProgress([]).percent, 0);
});

test('una tarea de un plan sin aprobar explica por qué no se puede tomar', () => {
  const plans = [plan({ status: 'in_review' }), plan({ id: 'PLAN-OK', status: 'approved' })];
  assert.equal(taskPlanNotice({ id: 'TASK-1' }, plans), null);
  const blocked = taskPlanNotice({ id: 'TASK-1', plan_id: 'PLAN-DEMO1' }, plans);
  assert.equal(blocked.blocked, true);
  assert.match(blocked.message, /«En revisión»/);
  assert.match(blocked.message, /administradora/);
  // Mismo estado que nombra el disparador de agent_tasks al rechazar al agente.
  assert.match(taskBlockedByPlanMessage('TASK-1', plans[0]), /«En revisión»/);
  assert.equal(taskPlanNotice({ id: 'TASK-2', plan_id: 'PLAN-OK' }, plans).blocked, false);
  const unknown = taskPlanNotice({ id: 'TASK-3', plan_id: 'PLAN-OTRO' }, plans);
  assert.equal(unknown.planId, 'PLAN-OTRO');
  assert.equal(unknown.blocked, false);
});

test('lo escrito se guarda en el navegador y se recupera si la base rechaza el cambio', () => {
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  writePlanDraft('PLAN-DEMO1', { title: 'Pedidos', content: fullContent() }, storage);
  assert.equal(readPlanDraft('PLAN-DEMO1', storage).title, 'Pedidos');
  assert.equal(readPlanDraft(null, storage), null);
  writePlanDraft(null, { title: 'Nuevo' }, storage);
  assert.equal(readPlanDraft(undefined, storage).title, 'Nuevo');
  clearPlanDraft('PLAN-DEMO1', storage);
  assert.equal(readPlanDraft('PLAN-DEMO1', storage), null);
  store.set('pathrimonio_plan_draft_v1:roto', '{no json');
  assert.equal(readPlanDraft('roto', storage), null);
});

test('Planes está en el menú de Trabajo y solo para el equipo', () => {
  assert.ok(SYSTEM_MODULES.some((m) => m.id === 'plans'));
  assert.deepEqual(NAV_GROUPS.find((g) => g.id === 'work').items, ['pathcom', 'plans', 'agentTasks', 'differences', 'activity', 'complaints']);
  const grouped = groupNavItems([{ id: 'plans' }, { id: 'agentTasks' }]);
  assert.deepEqual(grouped[0].items.map((i) => i.id), ['plans', 'agentTasks']);
  for (const role of ['Admin', 'Colaborador', 'Desarrollador']) {
    assert.ok(DEFAULT_ROLE_DEFINITIONS[role].allowedTabs.includes('plans'), role);
  }
  for (const role of ['Socio / Cliente', 'Usuario Registrado']) {
    assert.ok(!DEFAULT_ROLE_DEFINITIONS[role].allowedTabs.includes('plans'), role);
  }
});

test('la pantalla y el servicio no aprueban por su cuenta: aprobar es solo cambiar el estado y lo decide la base', () => {
  const service = readFileSync(join(root, 'src/services/developmentPlanService.js'), 'utf8');
  const view = readFileSync(join(root, 'src/components/portal/plans/DevelopmentPlansView.jsx'), 'utf8');
  assert.doesNotMatch(service, /approved_by_user_id|service_role/);
  assert.match(view, /status: 'approved' \}/);
  assert.match(view, /status: 'draft', review_note: note/);
  // El guardado compara updated_at para no aprobar ni pisar un contenido que cambió.
  assert.match(service, /\.eq\('updated_at', plan\.updated_at\)/);
  const migration = readFileSync(join(root, 'supabase/migrations/20261224001000_development_plans.sql'), 'utf8');
  assert.match(migration, /if not public\.is_portal_admin\(\) then/);
});

test('la base exige que solo un administrador devuelva, con nota, y guarda los comentarios del equipo', () => {
  const migration = readFileSync(join(root, 'supabase/migrations/20261224004000_development_plan_review_comments.sql'), 'utf8');
  const rollback = readFileSync(join(root, 'supabase/rollbacks/20261224004000_development_plan_review_comments.down.sql'), 'utf8');
  assert.match(migration, /old\.status = 'in_review' and new\.status = 'draft'/);
  assert.match(migration, /if not public\.is_portal_admin\(\) then/);
  // Mismo mínimo que la pantalla: si cambias uno, cambia el otro.
  assert.match(migration, /\) < 10 then/);
  assert.equal(validateReturnNote('123456789').length > 0, true);
  assert.equal(validateReturnNote('1234567890'), '');
  assert.match(migration, /create table if not exists public\.development_plan_comments/);
  assert.match(migration, /development_plan_comments_staff_insert[\s\S]*is_portal_staff\(\)/);
  assert.match(migration, /revoke all on public\.development_plan_comments from anon, authenticated/);
  assert.match(rollback, /drop table if exists public\.development_plan_comments/);
  const service = readFileSync(join(root, 'src/services/developmentPlanService.js'), 'utf8');
  assert.match(service, /insert\(\{ plan_id: plan\.id, project_id: plan\.project_id, body: text \}\)/);
});

