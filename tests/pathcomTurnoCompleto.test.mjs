import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { expandToolCall } from '../src/lib/pathcom/agent/toolCalls.js';
import { buildFlowFromSpec } from '../src/lib/pathcom/flowsTool.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';

const person = { authenticated: true, roleCode: 'admin', userId: 'U1', userEmail: 'ana@demo.pe', userName: 'Ana' };
const P = 'tienda';
const PLACEHOLDER = 'Rol formalizado desde auditoría Pathcom (client).';
const makeRepo = (portalActors = []) => createMemoryPathcomRepo({ portalProjects: [{ id: P, name: 'Tienda' }], portalActors });
const actorsOf = async (repo) => (await repo.listPortalWorkspaceSnapshot({ projectId: P, actor: person })).actors;
const register = (repo, args) =>
  executePathcomTool({ actor: person, toolName: 'sdd_intelligence_tool', operation: 'register_missing_actor', args, repo, scopeProjectId: P });

const KEYS = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY'];
async function withGemini(respond, body) {
  const previous = KEYS.map((k) => [k, process.env[k]]);
  const previousFetch = globalThis.fetch;
  const requests = [];
  KEYS.forEach((k) => delete process.env[k]);
  process.env.GEMINI_API_KEY = 'clave-de-prueba';
  globalThis.fetch = async (url, init) => {
    requests.push({ model: /models\/([^:]+)/.exec(String(url))[1], body: JSON.parse(init.body) });
    const { status = 200, json } = respond(requests.length);
    return new Response(JSON.stringify(json || {}), { status });
  };
  try {
    return await body(requests);
  } finally {
    globalThis.fetch = previousFetch;
    previous.forEach(([k, v]) => (v === undefined ? delete process.env[k] : (process.env[k] = v)));
  }
}
const parts = (list) => ({ json: { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: list } }] } });
const says = (text) => parts([{ text }]);
const calls = (...list) => parts(list.map(([name, args]) => ({ functionCall: { name, args }, thoughtSignature: 'firma-del-primer-modelo' })));
const role = (args) => ['sdd_intelligence_tool', { operation: 'register_missing_actor', kind: 'software_role', ...args }];
const turn = (message, repo) => runPathcomAgentTurn({ message, actor: person, repo, contextProjectId: P });

test('si el modelo se corta tras aplicar cambios, otro redacta el cierre sin poder repetirlos', async () => {
  const repo = makeRepo();
  await withGemini(
    (n) => {
      if (n === 1) {
        return calls(
          ['flows_tool', { operation: 'create_flow', kind: 'business', name: 'Publicar evento', steps: [{ label: 'Redactar' }] }],
          role({ name: 'client' }),
          role({ operation: 'register_missing_actor, register_missing_actor', name: 'support_agent' })
        );
      }
      return n === 2 ? { status: 503 } : says('Quedó creado el proceso PN-001 y los roles client y support_agent.');
    },
    async (requests) => {
      const res = await turn('si', repo);
      assert.match(res.reply_text, /^Quedó creado el proceso PN-001 y los roles client y support_agent\./);
      assert.equal(res.reply_text.match(/Rol sin permisos acotados/g).length, 1, 'el mismo riesgo se avisa una vez');
      assert.equal(res.engine_notice, null);
      assert.equal(res.tool_executions.length, 3);
      assert.ok(res.tool_executions.every((t) => t.ok));

      const closing = requests[2];
      assert.notEqual(closing.model, requests[0].model);
      assert.equal(res.llm_model, closing.model);
      assert.equal(closing.body.tools, undefined);
      assert.doesNotMatch(JSON.stringify(closing.body.contents), /firma-del-primer-modelo|functionCall/);
      assert.match(closing.body.contents.at(-1).parts[0].text, /PN-001/);
    }
  );
  assert.deepEqual((await actorsOf(repo)).map((a) => a.name), ['client', 'support_agent']);
});

test('el cierre de otro modelo tampoco puede afirmar lo que no se hizo', async () => {
  await withGemini(
    (n) => (n === 1 ? calls(role({ name: 'client' })) : n === 2 ? { status: 503 } : says('Registré el rol client. He eliminado el rol Promotor.')),
    async () => {
      const res = await turn('si', makeRepo());
      assert.doesNotMatch(res.reply_text, /He eliminado/);
    }
  );
});

test('varios roles en una sola llamada se registran por separado, con su alcance', async () => {
  const repo = makeRepo();
  await withGemini(
    (n) =>
      n === 1
        ? calls(
            role({
              roles: [
                { name: 'client', description: 'Publica eventos y búsquedas.', system_areas: ['Eventos'], permission_level: 'Autogestión' },
                { name: 'support_agent', description: 'Modera.', system_areas: ['Moderación'], permission_level: 'Soporte' }
              ]
            })
          )
        : says('Listo.'),
    async (requests) => {
      const res = await turn('registra los roles', repo);
      assert.equal(res.tool_executions.length, 2);
      assert.equal(requests[1].body.contents.at(-1).parts[0].functionResponse.response.results.length, 2);
      assert.ok(res.tool_executions.every((t) => !JSON.stringify(t.data.risk_assessment.risks).includes('sin permisos acotados')));
    }
  );
  assert.deepEqual(
    (await actorsOf(repo)).map((a) => [a.name, a.kind, a.description, a.systemAreas]),
    [
      ['client', 'software_role', 'Publica eventos y búsquedas.', ['Eventos']],
      ['support_agent', 'software_role', 'Modera.', ['Moderación']]
    ]
  );
});

test('una llamada fusionada solo se ejecuta si no hay duda de qué pedía', () => {
  const op = 'register_missing_actor';
  assert.deepEqual(expandToolCall('t', { operation: `${op}, ${op}`, name: 'soporte' }).calls, [{ operation: op, name: 'soporte' }]);
  assert.equal(expandToolCall('t', { operation: `${op}, ${op}`, name: 'soporte, cajero' }).error.code, 'FUSED_CALL');
  assert.equal(expandToolCall('t', { operation: 'create_flow, delete_flow' }).error.code, 'FUSED_CALL');
  assert.deepEqual(expandToolCall('t', { operation: op, name: 'Ventas, caja' }).calls, [{ operation: op, name: 'Ventas, caja' }]);
  assert.deepEqual(expandToolCall('t', undefined).calls, [{ operation: '' }]);
});

test('un rol creado sin alcance se completa, sin pisar lo que una persona escribió', async () => {
  const base = { projectId: P, kind: 'software_role', permissionLevel: 'Personal', systemAreas: [], avatarIcon: 'star', color: 'rose', category: 'Acceso' };
  const repo = makeRepo([
    { ...base, id: 'A1', name: 'client', description: PLACEHOLDER },
    { ...base, id: 'A2', name: 'owner', description: 'Escrito a mano', systemAreas: ['Catálogo'] }
  ]);
  const scope = { kind: 'software_role', description: 'Nuevo', system_areas: ['Eventos'], permission_level: 'Otro' };
  const completed = await register(repo, { ...scope, name: 'client' });
  assert.match(completed.summary, /Completé la ficha del rol «client» \(A1\): descripción, áreas\./);
  assert.equal(completed.data.already_applied, undefined);
  assert.equal((await register(repo, { ...scope, name: 'owner' })).data.already_applied, true);

  const [client, owner] = await actorsOf(repo);
  assert.deepEqual([client.description, client.systemAreas, client.permissionLevel], ['Nuevo', ['Eventos'], 'Personal']);
  assert.deepEqual([client.avatarIcon, client.color, client.category], ['star', 'rose', 'Acceso']);
  assert.equal(owner.description, 'Escrito a mano');
});

test('las tablas con esquema se enlazan por su nombre corto y el sistema no cuenta como rol sin ficha', () => {
  const table = (id, tableName) => ({ id, tableName, projectId: P });
  const { flow, unresolved } = buildFlowFromSpec({
    projectId: P,
    workspace: { dataModels: [table('T1', 'sihay.users'), table('T2', 'sihay.community_posts'), table('T3', 'a.logs'), table('T4', 'b.logs')] },
    spec: { kind: 'software', name: 'Publicar', steps: [{ label: 'Guardar', actor: 'Sistema SiHay', tables: ['users', 'community_posts', 'logs'] }, { label: 'Moderar', actor: 'Moderador' }] }
  });
  assert.deepEqual(flow.steps.find((s) => s.label === 'Guardar').dataModelIds, ['T1', 'T2']);
  assert.deepEqual(unresolved.tables, ['logs']);
  assert.deepEqual(unresolved.actors, ['Moderador']);
});

test('si ningún modelo puede redactar, el resumen directo no repite riesgos ni nombra herramientas', async () => {
  await withGemini(
    (n) => (n === 1 ? calls(role({ name: 'client' }), role({ name: 'owner' }), ['flows_tool', { operation: 'create_flow, delete_flow' }]) : { status: 503 }),
    async () => {
      const res = await turn('si', makeRepo());
      assert.match(res.engine_notice, /no terminó de redactar/);
      assert.equal(res.reply_text.match(/Rol sin permisos acotados/g).length, 1);
      assert.doesNotMatch(res.reply_text, /_tool|create_flow/);
      assert.match(res.reply_text, /"client"[\s\S]*"owner"[\s\S]*Varias acciones llegaron juntas/);
    }
  );
});

test('roles creados en el mismo instante no comparten ficha', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 30) });
  const repo = makeRepo();
  const names = Array.from({ length: 20 }, (_, i) => `rol ${i}`);
  for (const name of names) await register(repo, { name });
  const actors = await actorsOf(repo);
  assert.deepEqual(actors.map((a) => a.name), names);
  assert.equal(new Set(actors.map((a) => a.id)).size, names.length);
});
