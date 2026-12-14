import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import { getAiProviderChain, runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { isAnthropicAllowedForTurn } from '../api/v1/pathcom.js';
import { ANTHROPIC_TOOLS } from '../src/lib/pathcom/agent/toolDeclarations.js';
import { estimateHaikuCostUsd, readAnthropicUsage } from '../src/lib/ai/anthropicConfig.js';

const ENV_KEYS = [
  'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'ANTHROPIC_EFFORT', 'PATHRIMONIO_AI_PROVIDER', 'ANTHROPIC_DAILY_CALL_LIMIT',
  'PATHCOM_ANTHROPIC_GUESTS', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'VITE_GEMINI_API_KEY',
  'OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'SUPABASE_URL', 'VITE_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'
];

function withEnv(values, fn) {
  return async () => {
    const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    const savedFetch = globalThis.fetch;
    for (const k of ENV_KEYS) delete process.env[k];
    Object.assign(process.env, values);
    try {
      await fn();
    } finally {
      for (const k of ENV_KEYS) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
      globalThis.fetch = savedFetch;
    }
  };
}

const admin = { authenticated: true, roleCode: 'admin', userId: 'USR-ADMIN', userEmail: 'admin@pathrimonio.org', userName: 'Admin', timezone: 'America/Lima' };

function messageResponse(content, stopReason = 'end_turn') {
  return new Response(
    JSON.stringify({
      id: 'msg_test',
      type: 'message',
      role: 'assistant',
      model: 'claude-haiku-5-5',
      content,
      stop_reason: stopReason,
      stop_sequence: null,
      usage: { input_tokens: 1200, output_tokens: 80, cache_read_input_tokens: 0, cache_creation_input_tokens: 9000 }
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );
}

test(
  'con clave de Anthropic, Claude va primero; con PATHRIMONIO_AI_PROVIDER=gemini vuelve Gemini delante',
  withEnv({ ANTHROPIC_API_KEY: 'sk-ant-test', GEMINI_API_KEY: 'g-test', DEEPSEEK_API_KEY: 'd-test' }, async () => {
    const chain = getAiProviderChain();
    assert.deepEqual(chain.map((p) => p.provider), ['anthropic', 'gemini', 'deepseek']);
    assert.equal(chain[0].model, 'claude-haiku-5-5');
    assert.equal(chain[0].effort, 'low');

    assert.deepEqual(getAiProviderChain({ anthropicAllowed: false }).map((p) => p.provider), ['gemini', 'deepseek']);

    process.env.PATHRIMONIO_AI_PROVIDER = 'gemini';
    assert.deepEqual(getAiProviderChain().map((p) => p.provider), ['gemini', 'anthropic', 'deepseek']);
  })
);

test('las herramientas de PATHcom pasan al formato de Anthropic con su esquema', () => {
  assert.equal(ANTHROPIC_TOOLS.length, 12);
  for (const tool of ANTHROPIC_TOOLS) {
    assert.ok(tool.name && tool.description);
    assert.equal(tool.input_schema.type, 'object');
  }
});

test('el uso cuenta lo leído y escrito en caché, y el costo sale con el precio de Haiku', () => {
  const usage = { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 10000, cache_creation_input_tokens: 0 };
  assert.deepEqual(readAnthropicUsage(usage), { prompt: 11000, output: 200, total: 11200 });
  // 1000*0.1 + 10000*0.01 + 200*0.5 = 300 millonésimas de dólar
  assert.equal(estimateHaikuCostUsd(usage), 0.0003);
});

test(
  'el chat usa una herramienta con Claude y responde con el texto final',
  withEnv({ ANTHROPIC_API_KEY: 'sk-ant-test' }, async () => {
    const bodies = [];
    globalThis.fetch = async (url, init) => {
      assert.match(String(url), /\/v1\/messages/);
      const body = JSON.parse(init.body);
      bodies.push(body);
      if (bodies.length === 1) {
        return messageResponse(
          [{ type: 'tool_use', id: 'toolu_1', name: 'projects_ops_tool', input: { operation: 'list_projects' } }],
          'tool_use'
        );
      }
      return messageResponse([{ type: 'text', text: 'Tienes estos proyectos registrados.' }]);
    };

    const turn = await runPathcomAgentTurn({ message: '¿Qué proyectos tengo?', actor: admin, repo: createMemoryPathcomRepo() });
    assert.equal(turn.engine_source, 'anthropic_tool_calling');
    assert.equal(turn.llm_model, 'claude-haiku-5-5');
    assert.equal(bodies.length, 2);
    assert.equal(bodies[0].model, 'claude-haiku-5-5');
    assert.equal(bodies[0].output_config.effort, 'low');
    assert.equal('temperature' in bodies[0], false);
    assert.equal(bodies[0].system[0].cache_control.type, 'ephemeral');
    // El segundo pedido devuelve el turno del asistente tal cual y el resultado de la herramienta.
    assert.equal(bodies[1].messages.at(-2).content[0].id, 'toolu_1');
    assert.equal(bodies[1].messages.at(-1).content[0].type, 'tool_result');
    assert.equal(bodies[1].messages.at(-1).content[0].tool_use_id, 'toolu_1');
    assert.equal(turn.tool_executions[0].tool_name, 'projects_ops_tool');
    assert.match(turn.reply_text, /proyectos/);
    assert.equal(turn.attempt_logs.length, 2);
    assert.equal(turn.attempt_logs[0].provider, 'anthropic');
    assert.equal(turn.attempt_logs[0].prompt_tokens, 10200);
  })
);

test(
  'si Claude falla, el turno sigue con el respaldo y el fallo queda anotado',
  withEnv({ ANTHROPIC_API_KEY: 'sk-ant-test' }, async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'clave inválida' } }), {
        status: 400,
        headers: { 'content-type': 'application/json' }
      });
    const turn = await runPathcomAgentTurn({ message: '¿Qué proyectos tengo?', actor: admin, repo: createMemoryPathcomRepo() });
    assert.notEqual(turn.engine_source, 'anthropic_tool_calling');
    const failed = turn.attempt_logs.find((l) => l.provider === 'anthropic');
    assert.equal(failed.success, false);
    assert.equal(failed.http_status, 400);
  })
);

test(
  'Claude solo atiende a quien inició sesión y respeta el tope diario',
  withEnv({ ANTHROPIC_API_KEY: 'sk-ant-test' }, async () => {
    assert.equal(await isAnthropicAllowedForTurn({ authenticated: false }), false);
    assert.equal(await isAnthropicAllowedForTurn(admin), true);
    process.env.PATHCOM_ANTHROPIC_GUESTS = '1';
    assert.equal(await isAnthropicAllowedForTurn({ authenticated: false }), true);
    process.env.ANTHROPIC_DAILY_CALL_LIMIT = '0';
    assert.equal(await isAnthropicAllowedForTurn(admin), false);
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_DAILY_CALL_LIMIT;
    assert.equal(await isAnthropicAllowedForTurn(admin), false);
  })
);
