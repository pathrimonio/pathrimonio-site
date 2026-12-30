import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeActorRows } from '../api/_lib/mergeActorRows.js';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { parseDeterministicIntent } from '../src/lib/pathcom/agent/intentRouter.js';
import { finalizeReplyText } from '../src/lib/pathcom/agent/replyFormatters.js';
import { findReplyProblem, guardUnappliedClaims } from '../src/lib/pathcom/agent/replyGuard.js';
import { withToolNotes } from '../src/lib/pathcom/chatHistory.js';
import { parseRiskConfirmation } from '../src/lib/pathcom/risk/proposalParser.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';
import { describeWorkspaceChanges } from '../src/lib/pathcom/workspaceChanges.js';

const person = { authenticated: true, roleCode: 'admin', userId: 'U1', userEmail: 'ana@demo.pe', userName: 'Ana' };
const P = 'tienda';
const role = (id, name, extra = {}) => ({ id, projectId: P, name, kind: 'business', description: `Ficha ${id}`, ...extra });
const task = (id, label, description = '', actorId = null) => ({ id, type: 'task', label, description, actorId, next: [] });

const makeRepo = () =>
  createMemoryPathcomRepo({
    portalProjects: [{ id: P, name: 'Tienda' }],
    portalActors: [
      role('N1', 'Negocio / Establecimiento', { permissionLevel: 'Operador' }),
      role('N2', 'Negocio / Establecimiento', { permissionLevel: 'Escritura' }),
      role('P1', 'Promotor de Eventos'),
      role('P2', 'Promotor de Eventos'),
      role('S1', 'Equipo de Soporte'),
      role('X1', 'Agente Asistente', { kind: 'software_role' }),
      role('X2', 'Agente Asistente')
    ],
    portalBusinessFlows: [
      { id: 'F1', projectId: P, kind: 'business', code: 'PN-001', name: 'Publicación', status: 'draft', ownerActorId: 'N2', steps: [task('a', 'Publicar', '', 'N2'), task('b', 'Avisar', '', 'N1')] },
      {
        id: 'F4',
        projectId: P,
        kind: 'business',
        code: 'PN-004',
        name: 'Catálogo con asistente',
        status: 'draft',
        ownerActorId: null,
        steps: [
          task('a', 'Auditar catálogo', 'El asistente envía sus hallazgos al administrador.'),
          task('b', 'Revisar propuestas', 'El administrador recibe las sugerencias.'),
          task('c', 'Avisar al local', 'El administrador de negocio recibe un correo.')
        ]
      }
    ]
  });

const snapshot = (repo) => repo.listPortalWorkspaceSnapshot({ projectId: P, actor: person });
const run = (repo, toolName, operation, args = {}, message = '') =>
  executePathcomTool({ actor: person, toolName, operation, args, repo, scopeProjectId: P, userTurn: { message, createdDecisionIds: new Set() } });
const confirm = (repo, message = 'confirmo') => run(repo, 'change_risk_tool', 'confirm_change', {}, message);

const KEYS = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY'];
async function withModel(env, replies, body) {
  const previous = KEYS.map((k) => [k, process.env[k]]);
  const previousFetch = globalThis.fetch;
  const requests = [];
  KEYS.forEach((k) => delete process.env[k]);
  Object.assign(process.env, env);
  globalThis.fetch = async (_url, init) => {
    requests.push(JSON.parse(init.body));
    const reply = replies[Math.min(requests.length, replies.length) - 1];
    return new Response(JSON.stringify(reply), { status: 200 });
  };
  try {
    return await body(requests);
  } finally {
    globalThis.fetch = previousFetch;
    previous.forEach(([k, v]) => (v === undefined ? delete process.env[k] : (process.env[k] = v)));
  }
}
const gemini = (parts) => ({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts } }] });
const says = (text) => gemini([{ text }]);
const calls = (...list) => gemini(list.map(([name, args]) => ({ functionCall: { name, args } })));
const GEMINI = { GEMINI_API_KEY: 'clave-de-prueba' };
const turn = (message, repo, extra = {}) => runPathcomAgentTurn({ message, actor: person, repo, contextProjectId: P, ...extra });

const PROPOSAL =
  'Hay dos roles repetidos.\n\n**¿Confirmas que proceda con la unificación de estos roles duplicados y el cambio de nombre en el proceso del Agente?** Solo dime «confirmo» para ejecutar la limpieza.';

test('unificar roles repetidos: queda pendiente, mueve sus procesos y recién entonces elimina', async () => {
  const repo = makeRepo();
  const pending = await run(repo, 'sdd_intelligence_tool', 'merge_duplicate_actors', { names: ['Negocio / Establecimiento', 'Promotor de Eventos'] });
  assert.equal(pending.pending_confirmation, true);
  assert.match(JSON.stringify(pending.data.risk_assessment.risks), /Queda N2 y se eliminan N1.*Queda «Escritura» y se descarta «Operador»/);
  assert.equal((await snapshot(repo)).actors.length, 7);

  const done = await confirm(repo);
  assert.equal(done.ok, true, done.error);
  const after = await snapshot(repo);
  assert.deepEqual(after.actors.map((a) => a.id).sort(), ['N2', 'P1', 'S1', 'X1', 'X2']);
  const flow = after.businessFlows.find((f) => f.id === 'F1');
  assert.deepEqual([flow.ownerActorId, ...flow.steps.map((s) => s.actorId)], ['N2', 'N2', 'N2']);
  assert.match(after.actors.find((a) => a.id === 'N2').description, /Ficha N2\nFicha N1/);
  assert.ok(describeWorkspaceChanges([done], P).entities.includes('actors'));
});

test('sin duplicados no se deja nada por confirmar', async () => {
  const repo = makeRepo();
  for (const [names, reason] of [[['Equipo de Soporte'], /una sola ficha/], [['Agente Asistente'], /mismo nombre y tipo/], [['Gerente'], /No hay ninguna ficha/]]) {
    const res = await run(repo, 'sdd_intelligence_tool', 'merge_duplicate_actors', { names });
    assert.equal(res.code, 'CHANGE_NOT_POSSIBLE');
    assert.match(res.error, reason);
  }
  assert.equal((await run(repo, 'flows_tool', 'delete_flow', { flow: 'PN-777' })).code, 'CHANGE_NOT_POSSIBLE');
  assert.equal((await confirm(repo)).code, 'NO_PENDING_DECISION');
});

test('cambiar el rol de un proceso alcanza a los pasos que solo lo nombran en el texto', async () => {
  const repo = makeRepo();
  const pending = await run(repo, 'flows_tool', 'reassign_role', { flow: 'PN-004', from_role: 'Administrador', to_role: 'equipo de soporte' });
  assert.equal(pending.pending_confirmation, true);
  assert.equal((await confirm(repo)).ok, true);
  const { steps } = (await snapshot(repo)).businessFlows.find((f) => f.id === 'F4');
  assert.deepEqual(steps.map((s) => s.actorId), [null, 'S1', null]);
  assert.match(steps[0].description, /al Equipo de Soporte\./);
  assert.equal(steps[1].description, 'El Equipo de Soporte recibe las sugerencias.');
  assert.equal(steps[2].description, 'El administrador de negocio recibe un correo.');
});

test('el rol destino debe tener ficha y el reemplazado debe estar en el proceso', async () => {
  const repo = makeRepo();
  assert.match((await run(repo, 'flows_tool', 'reassign_role', { flow: 'PN-004', from_role: 'Administrador', to_role: 'Gerente' })).error, /No hay una ficha de rol llamada «Gerente»/);
  assert.match((await run(repo, 'flows_tool', 'reassign_role', { flow: 'PN-001', from_role: 'Cajero', to_role: 'Equipo de Soporte' })).error, /Ningún paso de PN-001/);
});

test('registrar un rol que ya existe no crea otra ficha', async () => {
  const repo = makeRepo();
  const res = await run(repo, 'sdd_intelligence_tool', 'register_missing_actor', { name: 'equipo de soporte' });
  assert.equal(res.ok, true);
  assert.match(res.summary, /ya tenía ficha \(S1\): no creé otra/);
  assert.equal((await snapshot(repo)).actors.length, 7);
  assert.equal(describeWorkspaceChanges([res], P).changed, false);
});

test('pedir dos veces el mismo cambio deja una sola decisión', async () => {
  const repo = makeRepo();
  const args = { names: ['Promotor de Eventos'] };
  await run(repo, 'sdd_intelligence_tool', 'merge_duplicate_actors', args);
  await run(repo, 'sdd_intelligence_tool', 'merge_duplicate_actors', args);
  assert.equal((await confirm(repo)).ok, true);
  assert.equal((await confirm(repo)).code, 'NO_PENDING_DECISION');
});

test('«confirmo todos» aplica los cambios preparados; «confirmo» solo pide elegir', async () => {
  const repo = makeRepo();
  await run(repo, 'sdd_intelligence_tool', 'merge_duplicate_actors', {});
  await run(repo, 'flows_tool', 'reassign_role', { flow: 'PN-004', from_role: 'Administrador', to_role: 'Equipo de Soporte' });
  const ambiguous = await confirm(repo);
  assert.equal(ambiguous.code, 'AMBIGUOUS_DECISION');
  assert.match(ambiguous.error, /confirmo todos/);

  const done = await confirm(repo, 'confirmo todos');
  assert.equal(done.ok, true);
  assert.deepEqual(done.data.results.map((r) => r.operation), ['merge_duplicate_actors', 'reassign_role']);
  assert.deepEqual(describeWorkspaceChanges([done], P).entities.sort(), ['actors', 'flows', 'interfaces']);
  assert.equal(guardUnappliedClaims('He unificado los roles.', [done]), 'He unificado los roles.');
  assert.equal(parseRiskConfirmation('confirmo todo lo que dijiste ayer'), null);
});

test('si el modelo pide «confirmo» sin preparar nada, se le devuelve y entonces lo prepara', async () => {
  const repo = makeRepo();
  await withModel(
    GEMINI,
    [
      says(PROPOSAL),
      calls(
        ['sdd_intelligence_tool', { operation: 'merge_duplicate_actors', names: ['Negocio / Establecimiento', 'Promotor de Eventos'] }],
        ['flows_tool', { operation: 'reassign_role', flow: 'PN-004', from_role: 'Administrador', to_role: 'Equipo de Soporte' }]
      ),
      says('Dejé listos los dos cambios, con riesgo medio.')
    ],
    async (requests) => {
      const res = await turn('prepara el cambio y te lo confirmo', repo);
      assert.equal(res.tool_executions.filter((t) => t.pending_confirmation).length, 2);
      assert.match(res.reply_text, /Hay 2 cambios listos para confirmar[\s\S]*confirmo todos/);
      assert.doesNotMatch(res.reply_text, /Aviso del sistema|Control automático/);
      assert.match(JSON.stringify(requests[1].contents.at(-1)), /ninguna herramienta dejó nada pendiente/);
    }
  );
  assert.equal((await confirm(repo, 'confirmo todos')).ok, true);
});

test('si insiste, se quita la petición en vez de mostrar dos mensajes que se contradicen', async () => {
  await withModel(GEMINI, [says(PROPOSAL)], async (requests) => {
    const res = await turn('hay roles que sobran, ¿qué propones?', makeRepo());
    assert.equal(requests.length, 2, 'solo un reintento');
    assert.match(res.reply_text, /^Hay dos roles repetidos\./);
    assert.doesNotMatch(res.reply_text, /¿Confirmas|dime «confirmo»/);
    assert.match(res.reply_text, /solo una propuesta/);
  });
});

test('con otro proveedor también se corrige', async () => {
  const openAi = (content) => ({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }] });
  await withModel({ OPENAI_API_KEY: 'clave-de-prueba' }, [openAi(PROPOSAL), openAi('¿Quieres que prepare la unificación?')], async (requests) => {
    const res = await turn('hay roles que sobran, ¿qué propones?', makeRepo());
    assert.equal(requests.length, 2);
    assert.equal(res.reply_text, '¿Quieres que prepare la unificación?');
  });
});

test('una pregunta conserva su respuesta: el modelo la reescribe sin afirmar cambios', async () => {
  await withModel(GEMINI, [says('He vinculado al agente con Soporte.'), says('Sí, es otro actor: el agente propone y Soporte aprueba.')], async () => {
    const res = await turn('que dices, el nuevo agente no seria otro actor', makeRepo());
    assert.equal(res.reply_text, 'Sí, es otro actor: el agente propone y Soporte aprueba.');
  });
});

test('si el cambio quedó preparado antes, pedir «confirmo» es correcto', async () => {
  const repo = makeRepo();
  await run(repo, 'sdd_intelligence_tool', 'merge_duplicate_actors', {});
  await withModel(GEMINI, [says('La unificación espera. Responde «confirmo» para aplicarla.')], async (requests) => {
    const res = await turn('explícame ese cambio otra vez', repo);
    assert.equal(requests.length, 1);
    assert.match(res.reply_text, /Responde «confirmo»[\s\S]*DEC-/);
  });
});

test('un cambio real no respalda afirmaciones de otro tipo', () => {
  const registered = { ok: true, tool_name: 'sdd_intelligence_tool', operation: 'register_missing_actor', summary: 'Rol registrado.', data: {} };
  const text = 'He registrado el rol. He vinculado al Agente con Soporte. He procedido a marcar para retiro la tabla password_resets.';
  assert.equal(findReplyProblem(text, [registered]), 'claims_unapplied');
  const shown = guardUnappliedClaims(text, [registered]);
  assert.match(shown, /^He registrado el rol\.\n/);
  assert.doesNotMatch(shown, /vinculado|password_resets/);
  assert.match(shown, /Lo que sí se aplicó:\n• Rol registrado\./);
});

test('frases normales no se confunden con peticiones ni con cambios', () => {
  for (const text of [
    'No hay ningún cambio pendiente de confirmación.',
    '¿Confirmas que el proveedor es externo?',
    'El rol ha sido registrado anteriormente.',
    '¿Quieres que prepare la unificación?',
    'He revisado los 9 roles.'
  ]) {
    assert.equal(findReplyProblem(text, []), null, text);
    assert.equal(finalizeReplyText(text, [], person), text);
  }
});

test('los avisos del sistema no vuelven al modelo en el historial', () => {
  const content = 'Propuesta.\n\nAviso del sistema: no hay ningún cambio.\n\nAviso del sistema: no hay ningún cambio.';
  assert.equal(withToolNotes({ sender: 'assistant', content }).content, 'Propuesta.');
  assert.equal(withToolNotes({ sender: 'user', content }).content, content);
});

test('sin IA, «unifica los roles duplicados» prepara el cambio y la pregunta solo diagnostica', () => {
  const route = (text) => parseDeterministicIntent(text, 'America/Lima', person, P)?.operation;
  assert.equal(route('unifica los roles duplicados'), 'merge_duplicate_actors');
  assert.notEqual(route('¿qué roles duplicados conviene unificar?'), 'merge_duplicate_actors');
  assert.notEqual(route('no elimines los roles duplicados'), 'merge_duplicate_actors');
  assert.equal(route('elimina las tablas duplicadas'), 'cleanup_redundant_tables');
});

function fakeDb(tables, { readOnly = [] } = {}) {
  const query = (table) => {
    const filters = [];
    let action = 'select';
    let values = null;
    const api = {
      select: () => api,
      update: (v) => ((action = 'update'), (values = v), api),
      delete: () => ((action = 'delete'), api),
      eq: (k, v) => (filters.push((r) => r[k] === v), api),
      in: (k, list) => (filters.push((r) => list.includes(r[k])), api),
      then: (resolve) => {
        const rows = tables[table].filter((r) => filters.every((f) => f(r)));
        if (action !== 'select' && readOnly.includes(table)) return resolve({ data: [], error: null });
        if (action === 'update') rows.forEach((r) => Object.assign(r, values));
        if (action === 'delete') tables[table] = tables[table].filter((r) => !rows.includes(r));
        return resolve({ data: rows, error: null });
      }
    };
    return api;
  };
  return { from: query, tables };
}
const dbTables = () => ({
  actors: [{ id: 'A', project_id: P, software_role_ids: [] }, { id: 'B', project_id: P, software_role_ids: [] }, { id: 'C', project_id: P, software_role_ids: ['B', 'A'] }],
  business_flows: [{ id: 'F', project_id: P, owner_actor_id: 'B', steps: [{ id: 's', actorId: 'B' }, { id: 't', actorId: 'C' }] }],
  business_flow_versions: [
    { id: 'V1', project_id: P, status: 'proposed', owner_actor_id: null, steps: [{ id: 's', actorId: 'B' }] },
    { id: 'V2', project_id: P, status: 'adopted', owner_actor_id: 'B', steps: [] }
  ],
  interface_roles: [{ interface_id: 'I', role_name: 'X', actor_id: 'B' }]
});
const merge = { projectId: P, keepId: 'A', removeIds: ['B'], patch: { description: 'Unida' } };

test('en la base de datos las referencias pasan a la ficha que queda antes de eliminar', async () => {
  const db = fakeDb(dbTables());
  await mergeActorRows(db, merge);
  const t = db.tables;
  assert.deepEqual(t.actors.map((a) => a.id), ['A', 'C']);
  assert.equal(t.actors[0].description, 'Unida');
  assert.deepEqual(t.actors[1].software_role_ids, ['A']);
  assert.deepEqual([t.business_flows[0].owner_actor_id, ...t.business_flows[0].steps.map((s) => s.actorId)], ['A', 'A', 'C']);
  assert.equal(t.business_flow_versions[0].steps[0].actorId, 'A');
  assert.equal(t.business_flow_versions[1].owner_actor_id, 'B', 'el historial no se reescribe');
  assert.equal(t.interface_roles[0].actor_id, 'A');
});

test('si la base de datos no deja mover una referencia, no se elimina ninguna ficha', async () => {
  for (const table of ['business_flows', 'interface_roles']) {
    const db = fakeDb(dbTables(), { readOnly: [table] });
    await assert.rejects(mergeActorRows(db, merge), /No se pudo actualizar los procesos|No eliminé ninguna/, table);
    assert.equal(db.tables.actors.length, 3, table);
  }
});
