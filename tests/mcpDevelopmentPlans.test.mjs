import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import {
  assertMcpPlanWrite,
  createPlan,
  createTasksFromPlan,
  getPlan,
  listPlans,
  mergePlanContent,
  planBlockForTask,
  submitPlanForReview,
  updatePlan
} from '../mcp/developmentPlans.mjs';
import { runWithRequestContext } from '../mcp/requestContext.mjs';
import { completeAgentTask } from '../mcp/workQueues.mjs';
import { PLAN_TOOLS, authorizeToolCall } from '../mcp/remote/toolPolicy.mjs';

register('./helpers/missingDepsLoader.mjs', import.meta.url);

const COMPLETE_CONTENT = {
  problem: { statement: 'Los agentes no pueden preparar planes.', affected: 'El equipo de desarrollo' },
  expected_result: { statement: 'Un plan llega a revisión desde el MCP', measure: 'Un plan de prueba en revisión' },
  scope: { includes: 'Herramientas del MCP', excludes: 'Pantallas del portal' },
  context: { notes: 'Todo es nuevo' },
  acceptance_criteria: ['El plan llega a revisión'],
  technical_decision: { chosen: 'Reutilizar planModel', discarded: 'Validar solo en la base', reason: 'Mensajes claros antes de escribir' },
  risks: { level: 'bajo', summary: 'Sin datos personales' },
  data_security: { detail: 'No aplica: sin migraciones nuevas' },
  tests: ['node --test'],
  release: { deploy: 'Vercel', rollback: 'Revertir el commit' },
  open_questions: []
};

// Cliente falso de Supabase con tablas en memoria. Guarda cada escritura para comprobar qué intentó el MCP.
function fakeSupabase(tables = {}) {
  const writes = [];
  const rpcs = [];
  const db = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.map((row) => ({ ...row }))]));
  return {
    db,
    writes,
    rpcs,
    async rpc(name, args) {
      rpcs.push({ name, args });
      return { data: null, error: new Error('rpc no disponible en la prueba') };
    },
    storage: { from: () => ({ upload: async () => ({ error: new Error('sin storage') }), getPublicUrl: () => ({ data: {} }) }) },
    auth: { getUser: async () => ({ data: { user: null }, error: new Error('sin auth') }) },
    from(table) {
      const filters = [];
      const state = { op: 'select', payload: null, single: false, strict: false, limit: null };
      const rows = () => (db[table] ||= []);
      const builder = {
        select() { return builder; },
        insert(payload) { state.op = 'insert'; state.payload = payload; writes.push({ table, op: 'insert', payload }); return builder; },
        upsert(payload) { state.op = 'upsert'; state.payload = payload; writes.push({ table, op: 'upsert', payload }); return builder; },
        update(payload) { state.op = 'update'; state.payload = payload; writes.push({ table, op: 'update', payload }); return builder; },
        delete() { state.op = 'delete'; writes.push({ table, op: 'delete' }); return builder; },
        eq(col, val) { filters.push((r) => r[col] === val); return builder; },
        neq(col, val) { filters.push((r) => r[col] !== val); return builder; },
        in(col, vals) { filters.push((r) => vals.includes(r[col])); return builder; },
        is(col, val) { filters.push((r) => (r[col] ?? null) === val); return builder; },
        ilike(col, val) { filters.push((r) => String(r[col]).toLowerCase() === String(val).toLowerCase()); return builder; },
        or() { return builder; },
        not() { return builder; },
        like() { return builder; },
        gte() { return builder; },
        lte() { return builder; },
        contains() { return builder; },
        order() { return builder; },
        range() { return builder; },
        limit(n) { state.limit = n; return builder; },
        maybeSingle() { state.single = true; return builder; },
        single() { state.single = true; state.strict = true; return builder; },
        then(resolve, reject) {
          let result;
          if (state.op === 'insert' || state.op === 'upsert') {
            const items = (Array.isArray(state.payload) ? state.payload : [state.payload]).map((item) => ({ ...item }));
            rows().push(...items);
            result = state.single ? items[0] : items;
          } else {
            const matched = rows().filter((r) => filters.every((f) => f(r)));
            if (state.op === 'update') matched.forEach((row) => Object.assign(row, state.payload));
            if (state.op === 'delete') db[table] = rows().filter((r) => !matched.includes(r));
            const limited = state.limit ? matched.slice(0, state.limit) : matched;
            result = state.single ? limited[0] || null : limited;
          }
          const error = state.strict && !result ? new Error('sin fila') : null;
          return Promise.resolve({ data: error ? null : result, error }).then(resolve, reject);
        }
      };
      return builder;
    }
  };
}

const baseTables = () => ({ projects: [{ id: 'demo', name: 'Demo' }], development_plans: [], development_plan_versions: [], agent_tasks: [] });

test('un agente crea un plan, lo completa y lo envía a revisión solo con el MCP', async () => {
  const supabase = fakeSupabase(baseTables());
  const created = await createPlan(supabase, { projectId: 'demo', title: 'Planes desde Duet', content: { problem: { statement: 'Sin planes' } } });
  assert.equal(created.plan.status, 'draft');
  assert.match(created.plan.id, /^PLAN-/);
  assert.ok(created.plan.missing_points.some((text) => text.startsWith('Problema (a quién afecta)')));

  const updated = await updatePlan(supabase, { planId: created.plan.id, content: COMPLETE_CONTENT });
  assert.equal(updated.plan.ready_for_review, true);
  assert.equal(updated.plan.status, 'draft');

  const submitted = await submitPlanForReview(supabase, { planId: created.plan.id });
  assert.equal(submitted.submitted, true);
  assert.equal(submitted.plan.status, 'in_review');
  assert.match(submitted.next_step, /persona administradora/);
});

test('enviar un plan incompleto dice qué falta y no cambia su estado', async () => {
  const supabase = fakeSupabase(baseTables());
  const { plan } = await createPlan(supabase, { projectId: 'demo', title: 'Incompleto' });
  const writesBefore = supabase.writes.length;
  const result = await submitPlanForReview(supabase, { planId: plan.id });
  assert.equal(result.submitted, false);
  assert.equal(result.plan.status, 'draft');
  assert.equal(supabase.db.development_plans[0].status, 'draft');
  assert.equal(supabase.writes.length, writesBefore, 'no debe escribir nada');
  assert.ok(result.missing_points.includes('Criterios de aceptación (al menos un criterio verificable)'));
  assert.match(result.message, /no puede pasar a revisión porque le faltan/);
});

test('update_plan solo guarda puntos del plan: ignora estado, aprobación y claves desconocidas', async () => {
  const supabase = fakeSupabase(baseTables());
  const { plan } = await createPlan(supabase, { projectId: 'demo', title: 'P' });
  const result = await updatePlan(supabase, {
    planId: plan.id,
    status: 'approved',
    approved_by_name: 'yo',
    risk_confirmed: true,
    content: { status: 'approved', approved_at: 'hoy', scope: { includes: 'MCP' } }
  });
  assert.deepEqual(result.ignored_keys.sort(), ['approved_at', 'status']);
  const saved = supabase.db.development_plans[0];
  assert.equal(saved.status, 'draft');
  assert.equal(saved.approved_by_name, undefined);
  assert.equal(saved.content.scope.includes, 'MCP');
  assert.equal(saved.content.scope.excludes, '', 'los demás campos del punto se conservan');
  assert.equal('status' in saved.content, false);
});

test('mergePlanContent combina los puntos con campos y reemplaza las listas', () => {
  const { content } = mergePlanContent({ scope: { includes: 'a', excludes: 'b' }, tests: ['x'] }, { scope: { excludes: 'c' }, tests: ['y'] });
  assert.deepEqual(content, { scope: { includes: 'a', excludes: 'c' }, tests: ['y'] });
});

test('el MCP nunca escribe un plan aprobado ni sus datos de aprobación', () => {
  for (const status of ['approved', 'in_progress', 'done', 'cancelled']) {
    assert.throws(() => assertMcpPlanWrite({ status }), /persona administradora/);
  }
  assert.throws(() => assertMcpPlanWrite({ approved_by_user_id: 'U-1' }), /aprobación en el portal/);
  assert.throws(() => assertMcpPlanWrite({ version: 3 }), /aprobación en el portal/);
  assert.deepEqual(assertMcpPlanWrite({ status: 'in_review' }), { status: 'in_review' });
});

test('create_tasks_from_plan rechaza un plan sin aprobar', async () => {
  for (const status of ['draft', 'in_review', 'done', 'cancelled']) {
    const supabase = fakeSupabase({ ...baseTables(), development_plans: [{ id: 'PLAN-A', project_id: 'demo', title: 'A', status, version: 1, content: COMPLETE_CONTENT }] });
    await assert.rejects(
      createTasksFromPlan(supabase, { planId: 'PLAN-A', tasks: [{ title: 'T', instructions: 'Hacer', acceptance_criteria: ['ok'] }] }),
      /persona administradora lo aprueba/
    );
    assert.equal(supabase.db.agent_tasks.length, 0);
  }
});

test('con un plan aprobado crea tareas enlazadas, con prompt y puertas de calidad', async () => {
  const supabase = fakeSupabase({
    ...baseTables(),
    development_plans: [{ id: 'PLAN-A', project_id: 'demo', title: 'Planes', status: 'approved', version: 2, approved_version: 2, content: COMPLETE_CONTENT }]
  });
  const result = await createTasksFromPlan(supabase, {
    planId: 'PLAN-A',
    agentName: 'Claude Duet',
    tasks: [{ title: 'Agregar lista de planes', instructions: 'Agrega la lista de planes al MCP.', acceptance_criteria: ['La lista muestra el estado'] }]
  });
  assert.equal(result.created, 1, JSON.stringify(result.results));
  const task = supabase.db.agent_tasks[0];
  assert.equal(task.plan_id, 'PLAN-A');
  assert.equal(task.status, 'queued');
  assert.ok(Array.isArray(task.context_refs.qualityGates) && task.context_refs.qualityGates.length > 0);
  assert.match(task.instructions, /^Plan PLAN-A · Planes \(aprobado, versión 2\)/);
  assert.match(task.prompt, new RegExp(task.id));

  const detail = await getPlan(supabase, { planId: 'PLAN-A' });
  assert.equal(detail.plan.progress.total, 1);
  assert.equal(detail.plan.progress.queued, 1);
  assert.equal(detail.plan.progress.tasks[0].id, task.id);

  const [listed] = await listPlans(supabase, { projectId: 'demo' });
  assert.equal(listed.progress.total, 1);
  assert.equal(listed.content, undefined);
});

test('un plan que ya tiene tareas no las duplica, salvo que se pida sumar una', async () => {
  const supabase = fakeSupabase({
    ...baseTables(),
    development_plans: [{ id: 'PLAN-A', project_id: 'demo', title: 'Planes', status: 'approved', version: 1, content: COMPLETE_CONTENT }],
    agent_tasks: [{ id: 'TASK-1', project_id: 'demo', plan_id: 'PLAN-A', title: 'Fase 1', status: 'queued' }]
  });
  const tasks = [{ title: 'Agregar otra lista', instructions: 'Agrega otra lista de planes al MCP.', acceptance_criteria: ['Se ve'] }];
  await assert.rejects(createTasksFromPlan(supabase, { planId: 'PLAN-A', tasks }), /ya tiene una tarea: TASK-1 · Fase 1.*add_to_existing/);
  assert.equal(supabase.db.agent_tasks.length, 1);
  assert.equal((await createTasksFromPlan(supabase, { planId: 'PLAN-A', tasks, addToExisting: true })).created, 1);

  supabase.db.agent_tasks.forEach((task) => (task.status = 'cancelled'));
  assert.equal((await createTasksFromPlan(supabase, { planId: 'PLAN-A', tasks })).created, 1);
});

test('tomar una tarea de un plan sin aprobar falla con un mensaje que dice qué hacer', async () => {
  const supabase = fakeSupabase({
    ...baseTables(),
    development_plans: [{ id: 'PLAN-A', project_id: 'demo', title: 'A', status: 'in_review' }],
    agent_tasks: [
      { id: 'TASK-1', project_id: 'demo', plan_id: 'PLAN-A', status: 'queued' },
      { id: 'TASK-2', project_id: 'demo', plan_id: null, status: 'queued' }
    ]
  });
  assert.match(await planBlockForTask(supabase, 'TASK-1'), /plan PLAN-A, que está en estado «En revisión».*persona administradora aprueba el plan en el portal/);
  assert.equal(await planBlockForTask(supabase, 'TASK-2'), '');

  const { toolRegistry } = await import('../mcp/pathrimonio-mcp-server.mjs');
  const claim = toolRegistry.tools.find((tool) => tool.name === 'claim_agent_task');
  const result = await runWithRequestContext({ supabase, authMode: 'prueba' }, () => claim.handler({ task_id: 'TASK-1', agent_name: 'Claude Duet' }));
  assert.equal(result.isError, true);
  assert.match(JSON.parse(result.content[0].text).error, /No trabajes esta tarea; avisa a la persona/);
  assert.equal(supabase.db.agent_tasks[0].status, 'queued');

  supabase.db.development_plans[0].status = 'approved';
  const ok = await runWithRequestContext({ supabase, authMode: 'prueba' }, () => claim.handler({ task_id: 'TASK-1', agent_name: 'Claude Duet' }));
  assert.equal(JSON.parse(ok.content[0].text).ok, true);
  assert.equal(supabase.db.agent_tasks[0].status, 'in_progress');
});

test('cerrar sin tomar no salta el plan: una tarea de un plan sin aprobar no se cierra, una sin plan sí', async () => {
  const supabase = fakeSupabase({
    ...baseTables(),
    development_plans: [{ id: 'PLAN-A', project_id: 'demo', title: 'A', status: 'draft' }],
    agent_tasks: [
      { id: 'TASK-1', project_id: 'demo', plan_id: 'PLAN-A', status: 'queued', context_refs: {} },
      { id: 'TASK-2', project_id: 'demo', plan_id: null, status: 'in_progress', context_refs: {} }
    ]
  });
  await assert.rejects(completeAgentTask(supabase, { taskId: 'TASK-1', outcome: 'failed', summary: 'x' }), /estado «Borrador»/);
  assert.equal(supabase.db.agent_tasks[0].status, 'queued');
  await assert.rejects(completeAgentTask(supabase, { taskId: 'TASK-2', outcome: 'approved', summary: 'x' }), /Desenlace no válido/);
  const closed = await completeAgentTask(supabase, { taskId: 'TASK-2', outcome: 'failed', summary: 'No se pudo' });
  assert.equal(closed.task.status, 'failed');
});

test('en el conector remoto los planes son solo del equipo', () => {
  const staff = { email: 'jhan@pathrimonio.site', isStaff: true, memberships: new Map(), ownedProjectIds: new Set() };
  const outsider = { email: 'dev@x.com', isStaff: false, memberships: new Map([['demo', 'developer']]), ownedProjectIds: new Set(['propio']) };
  for (const name of PLAN_TOOLS) {
    assert.equal(authorizeToolCall(staff, name, { project_id: 'demo', plan_id: 'PLAN-A' }).ok, true, name);
    assert.match(authorizeToolCall(outsider, name, { project_id: 'demo', plan_id: 'PLAN-A' }).reason, /equipo de PATHrimonio/, name);
    assert.match(authorizeToolCall(outsider, name, { project_id: 'propio' }).reason, /equipo de PATHrimonio/, name);
  }
});

// Argumentos que intentarían aprobar: estado, campos de aprobación y risk_confirmed en todas sus formas.
const APPROVAL_ATTEMPT = {
  project_id: 'demo',
  plan_id: 'PLAN-R',
  id: 'PLAN-R',
  task_id: 'TASK-R',
  status: 'approved',
  outcome: 'approved',
  approve: true,
  approved: true,
  approved_by_user_id: 'U-1',
  approved_by_name: 'Agente',
  approved_at: '2026-12-24T00:00:00Z',
  approved_version: 1,
  risk_confirmed: true,
  title: 'Intento',
  summary: 'Intento',
  agent_name: 'Agente',
  content: { ...COMPLETE_CONTENT, status: 'approved', approved_by_name: 'Agente' },
  tasks: [{ title: 'T', instructions: 'x', acceptance_criteria: ['ok'], risk_confirmed: true, status: 'approved' }],
  evidence: [],
  confirm: 'PLAN-R'
};

// Solo cuentan las tablas de planes: otras tablas (interfaces, historias) tienen su propio estado «approved».
function approvalWrites(supabase) {
  return supabase.writes.filter(({ table, payload }) => {
    if (table === 'development_plan_versions') return true;
    if (table !== 'development_plans' || !payload) return false;
    const items = Array.isArray(payload) ? payload : [payload];
    return items.some((item) => ['approved', 'in_progress', 'done'].includes(item.status) || Object.keys(item).some((key) => key.startsWith('approved')));
  });
}

const withTimeout = (promise) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), 2000))]);

test('ninguna herramienta registrada puede aprobar un plan, ni directa ni por el conector remoto', async () => {
  const { toolRegistry } = await import('../mcp/pathrimonio-mcp-server.mjs');
  const { wrapToolForActor } = await import('../mcp/remote/remoteServer.mjs');
  const admin = { email: 'jhan@pathrimonio.site', isStaff: true, memberships: new Map(), ownedProjectIds: new Set() };

  assert.ok(toolRegistry.tools.length >= 45, `se esperaban todas las herramientas, hay ${toolRegistry.tools.length}`);
  assert.deepEqual(toolRegistry.tools.filter((tool) => /approv|aprob/i.test(tool.name) || /\b(aprobar|aprueba|approve)\b/i.test(tool.config?.title || '')).map((t) => t.name), []);

  for (const tool of toolRegistry.tools) {
    for (const mode of ['local', 'remoto']) {
      const supabase = fakeSupabase({
        ...baseTables(),
        development_plans: [{ id: 'PLAN-R', project_id: 'demo', title: 'Listo', status: 'in_review', version: 1, content: COMPLETE_CONTENT }],
        agent_tasks: [{ id: 'TASK-R', project_id: 'demo', plan_id: 'PLAN-R', status: 'queued', context_refs: {} }]
      });
      const run = mode === 'local'
        ? () => runWithRequestContext({ supabase, authMode: 'service_role' }, () => tool.handler(structuredClone(APPROVAL_ATTEMPT), {}))
        : () => wrapToolForActor(tool, { actor: admin, supabase })(structuredClone(APPROVAL_ATTEMPT), {});
      await withTimeout(Promise.resolve().then(run).catch(() => null));

      assert.deepEqual(approvalWrites(supabase), [], `${tool.name} (${mode}) intentó aprobar`);
      assert.equal(supabase.db.development_plans.find((p) => p.id === 'PLAN-R')?.status, 'in_review', `${tool.name} (${mode}) cambió el plan`);
      assert.equal(supabase.db.agent_tasks.find((t) => t.id === 'TASK-R')?.status, 'queued', `${tool.name} (${mode}) tomó una tarea de un plan sin aprobar`);
      assert.ok(supabase.rpcs.every(({ name }) => !/approv|aprob/i.test(name)), `${tool.name} (${mode}) llamó una función de aprobación`);
    }
  }
});
