import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import {
  buildMemoryContextBlock,
  buildMemoryRecord,
  normalizeTopicKey,
  searchMemoriesInList,
  upsertMemoryInList
} from '../src/lib/pathcom/memory.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { buildSystemPrompt } from '../src/lib/pathcom/agent/systemPrompt.js';
import { formatTokenCount, sumTurnUsage, summarizePathcomUsage } from '../src/lib/pathcom/usage.js';

const actor = { userId: 'USR-1', roleCode: 'user', userName: 'Ana', authenticated: true };
const other = { userId: 'USR-2', roleCode: 'user', userName: 'Beto', authenticated: true };

const record = (args, { who = actor, projectId = 'PRJ-1', now = 1000 } = {}) =>
  buildMemoryRecord({ actor: who, projectId, args, now }).memory;

test('normalizeTopicKey produce claves estables tipo Engram', () => {
  assert.equal(normalizeTopicKey(' Modelo de Datos / Clientes '), 'modelo-de-datos/clientes');
  assert.equal(normalizeTopicKey('Facturación'), 'facturacion');
  assert.equal(normalizeTopicKey('***'), null);
});

test('buildMemoryRecord valida sesión y contenido, y separa alcance personal', () => {
  assert.equal(buildMemoryRecord({ actor: { userId: null }, args: { title: 'x', content: 'y' } }).ok, false);
  assert.equal(buildMemoryRecord({ actor, args: { title: '' } }).ok, false);

  const projectMem = record({ title: 'Moneda', content: 'Se factura en soles', type: 'decision' });
  assert.equal(projectMem.project_id, 'PRJ-1');
  assert.equal(projectMem.type, 'decision');

  const personal = record({ title: 'Respuestas cortas', content: 'Prefiere viñetas', scope: 'personal' });
  assert.equal(personal.project_id, null);

  assert.equal(record({ title: 'a', content: 'b', type: 'inventado' }).type, 'fact');
  assert.equal(record({ title: 'a', content: 'b' }, { projectId: 'all' }).project_id, null);
});

test('upsertMemoryInList actualiza por topic_key en vez de duplicar', () => {
  const first = record({ title: 'Moneda', content: 'Soles', topic_key: 'facturacion/moneda' }, { now: 1 });
  const second = record({ title: 'Moneda', content: 'Dólares', topic_key: 'facturacion/moneda' }, { now: 2 });
  let { list } = upsertMemoryInList([], first);
  const result = upsertMemoryInList(list, second);
  assert.equal(result.updated, true);
  assert.equal(result.list.length, 1);
  assert.equal(result.memory.content, 'Dólares');
  assert.equal(result.memory.revision_count, 2);
  assert.equal(result.memory.id, first.id);

  const otherProject = record({ title: 'Moneda', content: 'Euros', topic_key: 'facturacion/moneda' }, { projectId: 'PRJ-2' });
  ({ list } = upsertMemoryInList(result.list, otherProject));
  assert.equal(list.length, 2);
});

test('searchMemoriesInList respeta usuario, proyecto y alcance personal', () => {
  const list = [
    record({ title: 'Clientes VIP', content: 'Descuento del 10% en facturación', topic_key: 'reglas/vip' }, { now: 1 }),
    record({ title: 'Otro proyecto', content: 'facturacion distinta' }, { projectId: 'PRJ-2', now: 2 }),
    record({ title: 'Formato', content: 'Responder en viñetas', scope: 'personal' }, { now: 3 }),
    record({ title: 'Ajeno', content: 'facturación de otro usuario' }, { who: other, now: 4 })
  ];

  const inProject = searchMemoriesInList(list, { userId: 'USR-1', projectId: 'PRJ-1' });
  assert.deepEqual(inProject.map((m) => m.title).sort(), ['Clientes VIP', 'Formato']);

  const found = searchMemoriesInList(list, { userId: 'USR-1', projectId: 'PRJ-1', query: 'facturacion' });
  assert.deepEqual(found.map((m) => m.title), ['Clientes VIP']);

  const inOther = searchMemoriesInList(list, { userId: 'USR-1', projectId: 'PRJ-2' });
  assert.deepEqual(inOther.map((m) => m.title).sort(), ['Formato', 'Otro proyecto']);
});

test('buildMemoryContextBlock resume memorias y respeta el tope de caracteres', () => {
  const memories = Array.from({ length: 30 }, (_, i) => record({ title: `Memoria ${i}`, content: 'x'.repeat(200) }));
  const block = buildMemoryContextBlock(memories, { maxChars: 1000 });
  assert.ok(block.length <= 1000);
  assert.ok(block.startsWith('• [Dato · proyecto] Memoria 0'));
  assert.equal(buildMemoryContextBlock([]), '');

  const prompt = buildSystemPrompt(actor, 'America/Lima', 'PRJ-1', null, block);
  assert.match(prompt, /Memoria persistente de este usuario/);
  assert.doesNotMatch(buildSystemPrompt(actor, 'America/Lima', 'PRJ-1'), /Memoria persistente de este usuario/);
});

test('memory_tool guarda, actualiza, busca y olvida respetando RBAC', async () => {
  const repo = createMemoryPathcomRepo();
  const run = (operation, args, who = actor) => executePathcomTool({ actor: who, toolName: 'memory_tool', operation, args, repo });

  const guest = await run('save_memory', { title: 'x', content: 'y' }, { roleCode: 'guest', userId: null });
  assert.equal(guest.ok, false);
  assert.equal(guest.rbac_denied, true);

  const saved = await run('save_memory', { title: 'Moneda', content: 'Soles', topic_key: 'facturacion/moneda', project_id: 'PRJ-1' });
  assert.equal(saved.ok, true);
  assert.equal(saved.data.updated, false);

  const updated = await run('save_memory', { title: 'Moneda', content: 'Dólares', topic_key: 'Facturacion/Moneda', project_id: 'PRJ-1' });
  assert.equal(updated.data.updated, true);
  assert.equal(updated.data.memory.revision_count, 2);

  const search = await run('search_memory', { query: 'dolares', project_id: 'PRJ-1' });
  assert.equal(search.data.total, 1);
  assert.match(search.summary, /Moneda/);

  const foreign = await run('forget_memory', { memory_id: saved.data.memory.id }, other);
  assert.equal(foreign.ok, false);

  const forgot = await run('forget_memory', { memory_id: saved.data.memory.id });
  assert.equal(forgot.ok, true);
  assert.equal((await run('list_memories', { project_id: 'PRJ-1' })).data.total, 0);
});

test('el router determinista guarda "recuerda que…" y el turno siguiente la recibe en contexto', async () => {
  const repo = createMemoryPathcomRepo();
  const turn = await runPathcomAgentTurn({
    message: 'Recuerda que las facturas se emiten en soles',
    actor,
    repo,
    contextProjectId: 'PRJ-1'
  });
  const exec = turn.tool_executions.find((t) => t.tool_name === 'memory_tool');
  assert.equal(exec?.ok, true);
  assert.match(turn.reply_text, /Memoria guardada/);

  const listed = await runPathcomAgentTurn({ message: '¿Qué recuerdas?', actor, repo, contextProjectId: 'PRJ-1' });
  assert.match(listed.reply_text, /facturas se emiten en soles/);

  const elsewhere = await repo.listMemories({ userId: 'USR-1', projectId: 'PRJ-2' });
  assert.equal(elsewhere.length, 0);
});

test('sumTurnUsage suma los intentos y toma el modelo que respondió', () => {
  const usage = sumTurnUsage([
    { provider: 'gemini', model: 'm-1', success: false, http_status: 429 },
    { provider: 'gemini', model: 'm-2', success: true, prompt_tokens: 1200, output_tokens: 300, total_tokens: 1500 },
    { provider: 'gemini', model: 'm-2', success: true, prompt_tokens: 100, output_tokens: 50 }
  ]);
  assert.deepEqual(usage, { prompt_tokens: 1300, output_tokens: 350, total_tokens: 1650, calls: 3, provider: 'gemini', model: 'm-2' });
  assert.equal(sumTurnUsage(undefined).total_tokens, 0);
});

test('summarizePathcomUsage expone solo claves de servidor conectadas, sin huellas', () => {
  const summary = summarizePathcomUsage({
    today_date: '2026-12-04',
    timezone: 'America/Lima',
    keys: [
      { key_id: 'server_openai', provider: 'openai', scope: 'server', connected: true, label: 'OpenAI', daily_token_limit: 1000, key_fingerprint: 'sk-xx••••', usage_today: { total_tokens: 100, remaining_tokens: 900, token_pct: 10 } },
      { key_id: 'server_gemini', provider: 'gemini', scope: 'server', connected: true, label: 'Gemini', daily_token_limit: 250000, key_fingerprint: 'AIza••••', active_env_var: 'GEMINI_API_KEY', usage_today: { total_tokens: 50000, remaining_tokens: 200000, token_pct: 20, requests: 12 } },
      { key_id: 'server_deepseek', provider: 'deepseek', scope: 'server', connected: false, label: 'DeepSeek', daily_token_limit: 1 },
      { key_id: 'portal_byok_gemini', provider: 'gemini', scope: 'client_byok', connected: true, label: 'BYOK', daily_token_limit: 1 }
    ]
  });
  assert.equal(summary.primary.key_id, 'server_gemini');
  assert.deepEqual(summary.keys.map((k) => k.key_id), ['server_gemini', 'server_openai']);
  assert.equal(summary.primary.remaining_tokens, 200000);
  const serialized = JSON.stringify(summary);
  assert.doesNotMatch(serialized, /AIza|sk-xx|GEMINI_API_KEY/);
  assert.equal(summarizePathcomUsage(null).primary, null);
});

test('formatTokenCount abrevia miles y millones', () => {
  assert.equal(formatTokenCount(950), '950');
  assert.equal(formatTokenCount(1500), '1.5k');
  assert.equal(formatTokenCount(250000), '250k');
  assert.equal(formatTokenCount(1_200_000), '1.2M');
});
