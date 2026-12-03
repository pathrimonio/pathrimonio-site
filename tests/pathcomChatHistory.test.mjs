import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import {
  CHAT_HISTORY_LIMIT,
  buildChatTurnMessages,
  filterChatHistory,
  normalizeChatProjectId
} from '../src/lib/pathcom/chatHistory.js';

const actor = { userId: 'USR-1', roleCode: 'user' };

function saveTurn(repo, { projectId, message, now, userActor = actor }) {
  const msgs = buildChatTurnMessages({
    actor: userActor,
    projectId,
    message,
    turnResult: { reply_text: `Respuesta a ${message}`, tool_executions: [] },
    now
  });
  return Promise.all(msgs.map((m) => repo.saveChatMessage(m)));
}

test('normalizeChatProjectId trata "all" y vacíos como conversación general', () => {
  assert.equal(normalizeChatProjectId('all'), null);
  assert.equal(normalizeChatProjectId(''), null);
  assert.equal(normalizeChatProjectId(null), null);
  assert.equal(normalizeChatProjectId(' PRJ-1 '), 'PRJ-1');
  assert.equal(normalizeChatProjectId(42), '42');
});

test('buildChatTurnMessages liga pregunta y respuesta al proyecto', () => {
  const [u, a] = buildChatTurnMessages({
    actor,
    projectId: 'PRJ-SIHAY',
    message: 'Hola',
    turnResult: { reply_text: 'Hola', tool_executions: [{ ok: true }], rbac_denied: false },
    now: 1000
  });
  assert.equal(u.sender, 'user');
  assert.equal(a.sender, 'assistant');
  assert.equal(u.project_id, 'PRJ-SIHAY');
  assert.equal(a.project_id, 'PRJ-SIHAY');
  assert.deepEqual(a.tool_executions, [{ ok: true }]);
  assert.ok(a.created_at > u.created_at);
});

test('el historial se separa por proyecto y por usuario', async () => {
  const repo = createMemoryPathcomRepo();
  await saveTurn(repo, { projectId: 'PRJ-SIHAY', message: 'sihay', now: 1000 });
  await saveTurn(repo, { projectId: 'PRJ-OTRO', message: 'otro', now: 2000 });
  await saveTurn(repo, { projectId: 'all', message: 'general', now: 3000 });
  await saveTurn(repo, { projectId: 'PRJ-SIHAY', message: 'ajeno', now: 4000, userActor: { userId: 'USR-2', roleCode: 'user' } });

  const sihay = await repo.listChatMessages('USR-1', { projectId: 'PRJ-SIHAY' });
  assert.deepEqual(sihay.map((m) => m.content), ['sihay', 'Respuesta a sihay']);

  const otro = await repo.listChatMessages('USR-1', { projectId: 'PRJ-OTRO' });
  assert.deepEqual(otro.map((m) => m.content), ['otro', 'Respuesta a otro']);

  const general = await repo.listChatMessages('USR-1');
  assert.deepEqual(general.map((m) => m.content), ['general', 'Respuesta a general']);
});

test('los mensajes previos sin project_id siguen en la conversación general', async () => {
  const repo = createMemoryPathcomRepo({
    chatHistory: [{ id: 'OLD-1', user_id: 'USR-1', sender: 'user', content: 'antiguo' }]
  });
  assert.deepEqual((await repo.listChatMessages('USR-1', { projectId: 'all' })).map((m) => m.id), ['OLD-1']);
  assert.deepEqual(await repo.listChatMessages('USR-1', { projectId: 'PRJ-SIHAY' }), []);
});

test('filterChatHistory devuelve los mensajes más recientes hasta el límite', () => {
  const messages = Array.from({ length: CHAT_HISTORY_LIMIT + 5 }, (_, i) => ({
    id: `M-${i}`,
    user_id: 'USR-1',
    project_id: 'PRJ-SIHAY'
  }));
  const result = filterChatHistory(messages, { userId: 'USR-1', projectId: 'PRJ-SIHAY' });
  assert.equal(result.length, CHAT_HISTORY_LIMIT);
  assert.equal(result.at(-1).id, `M-${CHAT_HISTORY_LIMIT + 4}`);
  assert.equal(result[0].id, 'M-5');
});
