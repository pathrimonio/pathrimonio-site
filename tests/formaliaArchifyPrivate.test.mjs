import test from 'node:test';
import assert from 'node:assert/strict';
import { canUseFormaliaSession, requireSignedInActor } from '../api/_lib/formaliaAuth.js';
import { isFormaliaAnthropicAllowed } from '../api/_lib/formaliaAi.js';
import {
  archifyFileName,
  findArchifyEntry,
  listReadableArchifyEntries,
  readArchifyHtml,
  readArchifyManifest
} from '../api/_lib/archifyFiles.js';
import { extractProcessTurn } from '../src/lib/formalia/extractorEngine.js';
import { createInitialProcessGraph } from '../src/lib/formalia/schema.js';
import messageHandler from '../api/v1/formalia/sessions/[id]/message.js';
import sessionsHandler from '../api/v1/formalia/sessions.js';
import artifactsHandler from '../api/v1/formalia/sessions/[id]/artifacts.js';
import workspacesHandler from '../api/v1/workspaces.js';
import pathcomHandler from '../api/v1/pathcom.js';

const ENV_KEYS = [
  'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'ANTHROPIC_EFFORT', 'PATHRIMONIO_AI_PROVIDER', 'ANTHROPIC_DAILY_CALL_LIMIT',
  'FORMALIA_ANTHROPIC', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'VITE_GEMINI_API_KEY',
  'OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'SUPABASE_URL', 'VITE_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY',
  'VITE_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY'
];

function withEnv(values, fn) {
  return async () => {
    const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    for (const k of ENV_KEYS) delete process.env[k];
    Object.assign(process.env, values);
    try {
      await fn();
    } finally {
      for (const k of ENV_KEYS) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
    }
  };
}

function mockRes() {
  return {
    statusCode: 200,
    body: undefined,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    send(payload) { this.body = payload; return this; }
  };
}

const signedIn = { authenticated: true, roleCode: 'registered', userId: 'u-1', userEmail: 'ana@example.com', userName: 'Ana' };

test('requireSignedInActor responde 401 a un visitante y deja pasar a quien inició sesión', async () => {
  const res = mockRes();
  const none = await requireSignedInActor({}, res, { resolveActor: async () => ({ authenticated: false }) });
  assert.equal(none, null);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'AUTH_REQUIRED');

  const res2 = mockRes();
  const actor = await requireSignedInActor({}, res2, { resolveActor: async () => signedIn });
  assert.equal(actor, signedIn);
  assert.equal(res2.statusCode, 200);
});

test('un lienzo de FORMALIA solo lo usa su dueño, el equipo o quien reclama uno anónimo', () => {
  assert.equal(canUseFormaliaSession(signedIn, { user_id: 'u-1' }), true);
  assert.equal(canUseFormaliaSession(signedIn, { user_email: 'ANA@example.com' }), true);
  assert.equal(canUseFormaliaSession(signedIn, {}), true);
  assert.equal(canUseFormaliaSession(signedIn, null), true);
  assert.equal(canUseFormaliaSession(signedIn, { user_id: 'otro', user_email: 'otro@example.com' }), false);
  assert.equal(canUseFormaliaSession({ ...signedIn, roleCode: 'admin' }, { user_id: 'otro' }), true);
});

test('las rutas de FORMALIA rechazan llamadas sin sesión, aunque manden user_id en el cuerpo', withEnv({}, async () => {
  const forged = { user_id: 'u-1', user_email: 'ana@example.com', account_link: { user_id: 'u-1' }, message: 'hola' };
  const cases = [
    [messageHandler, { method: 'POST', query: { id: 'frm_1' }, headers: {}, body: forged }],
    [sessionsHandler, { method: 'GET', query: { action: 'quota' }, headers: {}, body: {} }],
    [sessionsHandler, { method: 'POST', query: {}, headers: {}, body: forged }],
    [sessionsHandler, { method: 'POST', query: { action: 'claim' }, headers: {}, body: { ...forged, anonymous_session_id: 'frm_1' } }],
    [artifactsHandler, { method: 'GET', query: { id: 'frm_1', action: 'export' }, headers: {}, body: {} }],
    [workspacesHandler, { method: 'GET', query: { id: 'ws_general' }, headers: {}, body: {} }]
  ];
  for (const [handler, req] of cases) {
    const res = mockRes();
    await handler(req, res);
    assert.equal(res.statusCode, 401, `${req.method} ${JSON.stringify(req.query)}`);
    assert.equal(res.body.code, 'AUTH_REQUIRED');
  }
}));

test('los diagramas de Archify salen de private/ y solo se listan sin rutas públicas', async () => {
  const manifest = readArchifyManifest();
  assert.equal(manifest.length, 8);
  assert.ok(manifest.every((item) => archifyFileName(item)));
  assert.equal(archifyFileName({ privateFile: '../.env' }), null);
  assert.equal(archifyFileName({ privateFile: 'x.js' }), null);

  const entry = findArchifyEntry(manifest, 'core-hub', 'arquitectura-implementacion');
  assert.match(readArchifyHtml(entry), /<html/i);

  const staff = await listReadableArchifyEntries({ authenticated: true, roleCode: 'admin' }, null);
  assert.equal(staff.length, 8);
  assert.ok(staff.every((item) => item.privateFile === true && !('publicUrl' in item)));

  assert.deepEqual(await listReadableArchifyEntries(signedIn, null), []);
  assert.deepEqual(await listReadableArchifyEntries({ authenticated: false }, null), []);
});

test('la API de Archify pide sesión iniciada', withEnv({}, async () => {
  const res = mockRes();
  await pathcomHandler({ method: 'GET', query: { action: 'archify' }, headers: {}, url: '/api/v1/pathcom/archify' }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'AUTH_REQUIRED');
}));

test('FORMALIA usa Haiku solo con sesión, clave, interruptor encendido y bajo el tope diario', async () => {
  const env = { ANTHROPIC_API_KEY: 'sk-ant-test' };
  const under = async () => 3;
  assert.equal(await isFormaliaAnthropicAllowed(signedIn, { env, countToday: under }), true);
  assert.equal(await isFormaliaAnthropicAllowed({ authenticated: false }, { env, countToday: under }), false);
  assert.equal(await isFormaliaAnthropicAllowed(signedIn, { env: {}, countToday: under }), false);
  assert.equal(await isFormaliaAnthropicAllowed(signedIn, { env: { ...env, FORMALIA_ANTHROPIC: '0' }, countToday: under }), false);
  assert.equal(await isFormaliaAnthropicAllowed(signedIn, { env: { ...env, ANTHROPIC_DAILY_CALL_LIMIT: '3' }, countToday: under }), false);
  assert.equal(await isFormaliaAnthropicAllowed(signedIn, { env, countToday: async () => { throw new Error('x'); } }), false);
});

function fakeSdk(response, calls = []) {
  return async () => ({
    readAnthropicKey: () => 'sk-ant-test-123456',
    getAnthropicModel: () => 'claude-haiku-5-5',
    getAnthropicEffort: () => 'low',
    readAnthropicUsage: (u = {}) => ({ prompt: u.input_tokens || 0, output: u.output_tokens || 0, total: (u.input_tokens || 0) + (u.output_tokens || 0) }),
    textFromAnthropicContent: (content) => content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
    describeAnthropicError: (err) => ({ status: err.status || 500, errorBody: { error: err.message } }),
    createAnthropicClient: () => ({
      messages: {
        create: async (params) => {
          calls.push(params);
          if (response instanceof Error) throw response;
          return response;
        }
      }
    })
  });
}

const llmPayload = {
  assistant_message: 'Perfecto, empecemos por el pedido.',
  quick_replies: ['El cliente pide por WhatsApp'],
  graph_patch: [{ op: 'set_context', process_name: 'Pedidos', industry: 'distribución', macroprocess_category: 'operativo_core' }],
  completeness_score: 12,
  phase: '1_context'
};

test('FORMALIA responde con Haiku cuando está permitido y registra el uso', withEnv({}, async () => {
  const calls = [];
  const out = await extractProcessTurn({
    userMessage: 'Quiero graficar mis pedidos',
    currentGraph: createInitialProcessGraph('frm_test'),
    conversationHistory: [{ role: 'assistant', content: 'Hola' }, { role: 'user', content: 'hola' }, { role: 'user', content: 'otra' }],
    anthropicAllowed: true,
    deps: {
      loadAnthropicSdk: fakeSdk({
        stop_reason: 'end_turn',
        usage: { input_tokens: 900, output_tokens: 120 },
        content: [{ type: 'text', text: '```json\n' + JSON.stringify(llmPayload) + '\n```' }]
      }, calls)
    }
  });
  assert.equal(out.engine_source, 'anthropic_llm');
  assert.equal(out.llm_model, 'claude-haiku-5-5');
  assert.equal(out.attempt_logs.length, 1);
  assert.equal(out.attempt_logs[0].provider, 'anthropic');
  assert.equal(out.attempt_logs[0].source_module, 'formalia');
  assert.equal(out.attempt_logs[0].total_tokens, 1020);
  const params = calls[0];
  assert.equal(params.model, 'claude-haiku-5-5');
  assert.equal(params.output_config.effort, 'low');
  assert.equal(params.messages[0].role, 'user');
  for (let i = 1; i < params.messages.length; i += 1) assert.notEqual(params.messages[i].role, params.messages[i - 1].role);
  assert.equal(params.messages.at(-1).role, 'user');
}));

test('si Haiku falla o se niega, FORMALIA sigue sin Claude y deja el intento registrado', withEnv({}, async () => {
  const refused = await extractProcessTurn({
    userMessage: 'Quiero graficar mis pedidos',
    currentGraph: createInitialProcessGraph('frm_test'),
    anthropicAllowed: true,
    deps: { loadAnthropicSdk: fakeSdk({ stop_reason: 'refusal', usage: {}, content: [] }) }
  });
  assert.notEqual(refused.engine_source, 'anthropic_llm');
  assert.equal(refused.attempt_logs[0].success, false);
  assert.equal(refused.attempt_logs[0].error_message, 'refusal');

  const failed = await extractProcessTurn({
    userMessage: 'Quiero graficar mis pedidos',
    currentGraph: createInitialProcessGraph('frm_test'),
    anthropicAllowed: true,
    deps: { loadAnthropicSdk: fakeSdk(Object.assign(new Error('overloaded'), { status: 529 })) }
  });
  assert.notEqual(failed.engine_source, 'anthropic_llm');
  assert.equal(failed.attempt_logs[0].http_status, 529);

  let called = false;
  const off = await extractProcessTurn({
    userMessage: 'Quiero graficar mis pedidos',
    currentGraph: createInitialProcessGraph('frm_test'),
    anthropicAllowed: false,
    deps: { loadAnthropicSdk: async () => { called = true; return {}; } }
  });
  assert.equal(called, false);
  assert.notEqual(off.engine_source, 'anthropic_llm');
}));
