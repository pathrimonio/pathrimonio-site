import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import { getChatQuota, recordApiUsageEvent } from '../api/_lib/store.js';
import { findSecretsInText } from '../scripts/check-bundle-secrets.mjs';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { geminiModelPolicy } from '../src/lib/pathcom/agent/geminiModels.js';
import { compactToolResultForLlm } from '../src/lib/pathcom/agent/replyFormatters.js';
import { buildSystemPrompt } from '../src/lib/pathcom/agent/systemPrompt.js';
import { toolDeclarationsFor } from '../src/lib/pathcom/agent/toolDeclarations.js';
import { createTurnBudget } from '../src/lib/pathcom/agent/turnBudget.js';
import { sanitizeClientHistory, withToolNotes } from '../src/lib/pathcom/chatHistory.js';
import { buildMemoryContextBlock, buildMemoryRecord } from '../src/lib/pathcom/memory.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';
import { describeChatQuota } from '../src/lib/pathcom/usage.js';

const admin = { authenticated: true, roleCode: 'admin', userId: 'U1', userEmail: 'admin@demo.pe', userName: 'Ana' };
const KEY_ENV = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY'];

const flow = (id, code, name) => ({ id, code, name, kind: 'business', projectId: 'P1', status: 'implemented', steps: [{ id: 's', type: 'task', label: 'Paso' }] });
const makeRepo = () =>
  createMemoryPathcomRepo({
    portalProjects: [{ id: 'P1', name: 'Tienda' }],
    portalBusinessFlows: [flow('F1', 'PN-001', 'Venta'), flow('F2', 'PN-002', 'Compra')]
  });
const flowIds = async (repo) => (await repo.listPortalWorkspaceSnapshot({ projectId: 'P1', actor: admin })).businessFlows.map((f) => f.id).sort();

async function withProvider(env, respond, run) {
  const previous = KEY_ENV.map((n) => [n, process.env[n]]);
  const previousFetch = globalThis.fetch;
  const requests = [];
  KEY_ENV.forEach((n) => delete process.env[n]);
  Object.assign(process.env, env);
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    const { status = 200, body } = respond(requests.length, requests.at(-1));
    return new Response(JSON.stringify(body), { status });
  };
  try {
    return await run(requests);
  } finally {
    globalThis.fetch = previousFetch;
    previous.forEach(([n, v]) => (v === undefined ? delete process.env[n] : (process.env[n] = v)));
  }
}
const withGemini = (respond, run) => withProvider({ GEMINI_API_KEY: 'clave-de-prueba' }, respond, run);
const candidate = (parts, finishReason = 'STOP') => ({ body: { candidates: [{ finishReason, content: { role: 'model', parts } }] } });
const says = (text, finishReason) => candidate([{ text }], finishReason);
const calls = (name, args, id) => candidate([{ functionCall: { ...(id ? { id } : {}), name, args } }]);
const turn = (message, repo = makeRepo(), extra = {}) => runPathcomAgentTurn({ message, actor: admin, repo, contextProjectId: 'P1', ...extra });
const deleteFlow = (repo, code) =>
  executePathcomTool({ actor: admin, toolName: 'flows_tool', operation: 'delete_flow', args: { project_id: 'P1', flow: code }, repo, scopeProjectId: 'P1' });

test('el modelo no puede confirmar en el mismo turno en que propone el cambio', async () => {
  const repo = makeRepo();
  await withGemini(
    (n) => [calls('flows_tool', { operation: 'delete_flow', flow: 'PN-001' }), calls('change_risk_tool', { operation: 'confirm_change' }), says('Listo.')][n - 1] || says('Listo.'),
    async () => {
      const res = await turn('borra el proceso PN-001', repo);
      const confirm = res.tool_executions.find((t) => t.operation === 'confirm_change');
      assert.equal(confirm.code, 'USER_CONFIRMATION_REQUIRED');
    }
  );
  assert.deepEqual(await flowIds(repo), ['F1', 'F2']);
});

test('un «confirmo» no alcanza para una decisión creada en ese mismo mensaje', async () => {
  const repo = makeRepo();
  const userTurn = { message: 'confirmo', createdDecisionIds: new Set() };
  await executePathcomTool({ actor: admin, toolName: 'flows_tool', operation: 'delete_flow', args: { flow: 'PN-001' }, repo, scopeProjectId: 'P1', userTurn });
  const res = await executePathcomTool({ actor: admin, toolName: 'change_risk_tool', operation: 'confirm_change', args: {}, repo, scopeProjectId: 'P1', userTurn });
  assert.equal(res.code, 'USER_CONFIRMATION_REQUIRED');
  assert.deepEqual(await flowIds(repo), ['F1', 'F2']);
});

test('sin el mensaje de la persona no se confirma nada', async () => {
  const repo = makeRepo();
  await deleteFlow(repo, 'PN-001');
  const res = await executePathcomTool({ actor: admin, toolName: 'change_risk_tool', operation: 'confirm_change', args: {}, repo });
  assert.equal(res.code, 'USER_CONFIRMATION_REQUIRED');
});

test('con dos cambios pendientes exige el código y aplica el que escribió la persona', async () => {
  const repo = makeRepo();
  const first = (await deleteFlow(repo, 'PN-001')).data.decision_id;
  const second = (await deleteFlow(repo, 'PN-002')).data.decision_id;
  const confirm = (message, args = {}) =>
    executePathcomTool({ actor: admin, toolName: 'change_risk_tool', operation: 'confirm_change', args, repo, scopeProjectId: 'P1', userTurn: { message } });

  const ambiguous = await confirm('confirmo', { decision_id: second });
  assert.equal(ambiguous.code, 'AMBIGUOUS_DECISION');
  assert.ok(ambiguous.error.includes(first) && ambiguous.error.includes(second));
  assert.deepEqual(await flowIds(repo), ['F1', 'F2']);

  const done = await confirm(`confirmo ${first}`, { decision_id: second });
  assert.equal(done.confirmed_decision_id, first);
  assert.deepEqual(await flowIds(repo), ['F2']);
});

test('un cambio propuesto sin repetir el proyecto se aplica en el proyecto donde se pidió', async () => {
  const repo = makeRepo();
  const call = (toolName, operation, args, scopeProjectId, message = '') =>
    executePathcomTool({ actor: admin, toolName, operation, args, repo, scopeProjectId, userTurn: { message } });
  await call('flows_tool', 'delete_flow', { flow: 'PN-001' }, 'P1');
  const done = await call('change_risk_tool', 'confirm_change', {}, 'P1', 'confirmo');
  assert.equal(done.ok, true, done.error);
  assert.deepEqual(await flowIds(repo), ['F2']);
});

test('la clave viaja en el encabezado, sin temperature y con el nivel de razonamiento del modelo', async () => {
  await withGemini(
    () => says('Hola.'),
    async (requests) => {
      await turn('hola');
      const [{ url, headers, body }] = requests;
      assert.doesNotMatch(url, /key=|clave-de-prueba/);
      assert.equal(headers['x-goog-api-key'], 'clave-de-prueba');
      assert.equal(body.generationConfig.temperature, undefined);
      assert.deepEqual(body.generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
      assert.ok(body.generationConfig.maxOutputTokens >= 8000);
    }
  );
  assert.equal(geminiModelPolicy('gemini-3.8-flash').thinkingLevel, 'low', 'minimal devuelve error en 3.8');
  assert.equal(geminiModelPolicy('modelo-nuevo').thinkingLevel, null);
});

test('una llamada mal formada se reintenta una vez y queda registrada como fallo', async () => {
  await withGemini(
    (n) => (n === 1 ? candidate([], 'MALFORMED_FUNCTION_CALL') : says('Aquí está.')),
    async (requests) => {
      const res = await turn('hola');
      assert.equal(requests.length, 2);
      assert.equal(res.reply_text, 'Aquí está.');
      assert.deepEqual(res.attempt_logs.map((l) => l.success), [false, true]);
      assert.equal(res.attempt_logs[0].http_status, 200);
      assert.equal(res.attempt_logs[0].call_details.finish_reason, 'MALFORMED_FUNCTION_CALL');
    }
  );
});

test('una respuesta bloqueada pasa al siguiente modelo sin repetir', async () => {
  await withGemini(
    (n) => (n === 1 ? { body: { promptFeedback: { blockReason: 'SAFETY' } } } : says('Respondo yo.')),
    async (requests) => {
      const res = await turn('hola');
      assert.equal(requests.length, 2);
      assert.notEqual(requests[0].url, requests[1].url);
      assert.equal(res.reply_text, 'Respondo yo.');
      assert.equal(res.attempt_logs[0].unusable_reason, 'blocked');
    }
  );
});

test('una respuesta cortada se repite con más margen y, si sigue cortada, avisa', async () => {
  await withGemini(
    () => says('Primera parte', 'MAX_TOKENS'),
    async (requests) => {
      const res = await turn('hola');
      assert.equal(requests.length, 2);
      assert.ok(requests[1].body.generationConfig.maxOutputTokens > requests[0].body.generationConfig.maxOutputTokens);
      assert.match(res.reply_text, /^Primera parte[\s\S]*quedó incompleta/);
    }
  );
});

test('una llamada a herramienta cortada nunca se ejecuta', async () => {
  const repo = makeRepo();
  await withGemini(
    () => candidate([{ functionCall: { name: 'flows_tool', args: { operation: 'delete_flow', flow: 'PN-001' } } }], 'MAX_TOKENS'),
    async () => turn('hola', repo)
  );
  assert.equal((await repo.listChangeDecisions({ userId: 'U1' })).length, 0);
});

test('si nadie redacta la respuesta tras un cambio, no se repite el cambio y se avisa', async () => {
  const repo = makeRepo();
  await withGemini(
    (n) => (n === 1 ? calls('flows_tool', { operation: 'create_rule', name: 'Tope', statement: 'Máximo 10%' }) : { status: 503, body: {} }),
    async (requests) => {
      const res = await turn('crea la regla tope', repo);
      assert.equal(requests.length, 4, 'los otros dos modelos intentan solo redactar');
      assert.ok(requests.slice(2).every((r) => !r.body.tools));
      assert.equal(res.tool_executions.length, 1);
      assert.match(res.engine_notice, /no terminó de redactar/);
    }
  );
});

test('la respuesta de cada herramienta lleva el id de su llamada', async () => {
  await withGemini(
    (n) => (n === 1 ? calls('flows_tool', { operation: 'list_flows' }, 'call-7') : says('Hay dos.')),
    async (requests) => {
      await turn('lista los procesos');
      assert.equal(requests[1].body.contents.at(-1).parts[0].functionResponse.id, 'call-7');
    }
  );
});

test('argumentos ilegibles vuelven al modelo como error y no ejecutan otra herramienta', async () => {
  const reply = (message) => ({ body: { choices: [{ message }] } });
  await withProvider(
    { OPENAI_API_KEY: 'clave' },
    (n) => (n === 1 ? reply({ content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'flows_tool', arguments: '{"operation":"del' } }] }) : reply({ content: 'Repito.' })),
    async (requests) => {
      const res = await turn('hola');
      assert.deepEqual(res.tool_executions, []);
      assert.equal(JSON.parse(requests[1].body.messages.at(-1).content).code, 'INVALID_ARGUMENTS');
    }
  );
});

test('sin tiempo restante no se llama al modelo y se responde con los datos', async () => {
  await withGemini(
    () => says('tarde'),
    async (requests) => {
      const res = await turn('hola', makeRepo(), { budget: createTurnBudget({ totalMs: 0 }) });
      assert.equal(requests.length, 0);
      assert.equal(res.engine_source, 'deterministic_tool_router');
    }
  );
  let clock = 0;
  const budget = createTurnBudget({ totalMs: 20_000, now: () => clock });
  clock = 15_000;
  assert.equal(budget.timeoutFor(10_000), 5_000);
  clock = 18_000;
  assert.equal(budget.canCall(), false);
});

test('al llegar al tope no se llama al modelo y se explica por qué', async () => {
  for (let i = 0; i < 15; i++) await recordApiUsageEvent({ user_id: 'U-TOPE', user_role: 'user', turn_id: `t${i}`, source_module: 'pathcom', provider: 'gemini', http_status: 200 });
  await recordApiUsageEvent({ user_id: 'U-TOPE', user_role: 'user', turn_id: 'f1', source_module: 'formalia', provider: 'gemini', http_status: 200 });
  const quota = await getChatQuota({ userId: 'U-TOPE', roleCode: 'user' });
  assert.equal(quota.turns, 15, 'Formalia tiene su propio tope');
  assert.equal(quota.user_exceeded, true);
  assert.equal((await getChatQuota({ userId: 'U-OTRO', roleCode: 'user' })).user_exceeded, false);

  const { blockedNotice } = describeChatQuota(quota);
  await withGemini(
    () => says('no debería'),
    async (requests) => {
      const res = await turn('¿Qué opinas de mi negocio?', makeRepo(), { aiBlockedNotice: blockedNotice });
      assert.equal(requests.length, 0);
      assert.match(res.reply_text, /tope de 15 mensajes/);
    }
  );
});

test('el tope general de tokens avisa al equipo antes de cortar', () => {
  const quota = { user_exceeded: false, cap_exceeded: false, cap_pct: 85, limit: 15 };
  assert.match(describeChatQuota(quota, { isStaff: true }).warning, /85%/);
  assert.equal(describeChatQuota(quota).warning, null);
  assert.match(describeChatQuota({ ...quota, cap_exceeded: true }).blockedNotice, /tope de uso de IA del día/);
});

test('un resultado grande se recorta diciendo cuántos había', () => {
  const rows = Array.from({ length: 400 }, (_, i) => ({ id: `H${i}`, text: 'x'.repeat(300) }));
  const out = compactToolResultForLlm({ ok: true, tool_name: 'stories_tool', summary: 'ok', data: { stories: rows } });
  assert.ok(JSON.stringify(out).length < 34_000);
  assert.equal(out.data.trimmed.stories.total, 400);
  assert.equal(out.data.trimmed.stories.sent, out.data.stories.length);
});

test('cada rol recibe solo las herramientas y operaciones que puede usar', () => {
  const forRole = (roleCode, hasLocalRepos = false) => toolDeclarationsFor({ actor: { roleCode, userId: 'U1' }, hasLocalRepos });
  const guest = forRole('guest').map((t) => t.name);
  assert.ok(!guest.includes('flows_tool') && !guest.includes('change_risk_tool'));
  const projects = forRole('user').find((t) => t.name === 'projects_ops_tool');
  assert.ok(!projects.parameters.properties.operation.enum.includes('update_project_draft'));
  assert.ok(!forRole('admin').some((t) => t.name === 'local_repo_tool'));
  assert.ok(forRole('admin', true).some((t) => t.name === 'local_repo_tool'));
});

test('las reglas fijas van primero y son iguales entre personas del mismo tipo', () => {
  const rules = (actor, project) => buildSystemPrompt(actor, 'America/Lima', project, null, 'nota').split('\nContexto del turno:')[0];
  assert.equal(rules(admin, 'P1'), rules({ ...admin, userName: 'Beto', roleCode: 'collaborator' }, 'P2'));
  assert.match(buildSystemPrompt(admin, 'America/Lima', 'P1', null, '', null, new Date('2026-12-28T20:00:00Z')), /28 de diciembre de 2026/);
});

test('la memoria no guarda claves y una nota larga no impide cargar las demás', () => {
  const key = `AQ.${'Ab1'.repeat(12)}`;
  const saved = buildMemoryRecord({ actor: admin, args: { title: 'Clave', content: `usa ${key}` } }).memory;
  assert.doesNotMatch(JSON.stringify(saved), /AQ\.Ab1/);
  const memory = (title, content) => buildMemoryRecord({ actor: admin, args: { title, content } }).memory;
  const block = buildMemoryContextBlock([memory('Larga', 'x'.repeat(900)), memory('Corta', 'dato')], { maxChars: 200 });
  assert.match(block, /Corta/);
});

test('el historial conserva los códigos que devolvieron las herramientas', () => {
  const [message] = sanitizeClientHistory([{ sender: 'assistant', content: 'Hay dos.', tool_executions: [{ ok: true, summary: 'PN-001 «Venta»; PN-002 «Compra»' }] }]);
  assert.match(withToolNotes(message).content, /PN-002/);
  assert.equal(withToolNotes({ sender: 'user', content: 'hola', tool_note: 'x' }).content, 'hola');
});

test('la revisión del sitio compilado detecta claves y admite la clave pública de Supabase', () => {
  const jwt = (role) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url')}.firma_de_prueba_123`;
  assert.deepEqual(findSecretsInText(`k="AIza${'a'.repeat(35)}"`), ['clave de Google']);
  assert.deepEqual(findSecretsInText(jwt('service_role')), ['clave service_role de Supabase']);
  assert.deepEqual(findSecretsInText(jwt('anon')), []);
});
