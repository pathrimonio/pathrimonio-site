import { DEFAULT_PATHCOM_MODULE_FLAGS } from './rbacPolicy.js';
import { executePathcomTool } from './toolExecutor.js';
import { parseDeterministicIntent } from './agent/intentRouter.js';
import { compactToolResultForLlm, finalizeReplyText, summarizeToolExecutions } from './agent/replyFormatters.js';
import { buildSystemPrompt } from './agent/systemPrompt.js';
import { MEMORY_CONTEXT_LIMIT, buildMemoryContextBlock } from './memory.js';
import { ANTHROPIC_TOOLS, GEMINI_FUNCTION_DECLARATIONS, OPENAI_TOOLS } from './agent/toolDeclarations.js';
import { describeRateLimit, parseProviderRateLimit, readOpenAiRateHeaders } from './rateLimits.js';
import {
  getAnthropicEffort,
  getAnthropicModel,
  getPreferredAiProvider,
  readAnthropicKey,
  readAnthropicUsage,
  textFromAnthropicContent
} from '../ai/aiProvider.js';

// El SDK de Anthropic se carga solo cuando hay que llamar a Claude: este módulo también llega al navegador.
const loadAnthropicSdk = () => import('../ai/anthropicConfig.js');

const MAX_TOOL_HOPS = 3;
// Explorar código (buscar, ubicar, leer) o modelar procesos (consultar, crear reglas, crear PN y FS) encadena
// más llamadas antes de poder responder; el resto de turnos mantiene el tope corto por el tiempo de Vercel.
const MAX_TOOL_HOPS_EXTENDED = 6;
const READ_ONLY_OPERATION = /^(list|get|search|read|analyze|assess)_/;
const isMutatingExecution = (t) => !READ_ONLY_OPERATION.test(String(t?.operation || ''));
const maxToolHops = (repo, toolExecutions = []) =>
  repo?.localRepos || toolExecutions.some((t) => t?.tool_name === 'flows_tool') ? MAX_TOOL_HOPS_EXTENDED : MAX_TOOL_HOPS;

function getServerEnv(name) {
  return (typeof process !== 'undefined' && process.env && process.env[name])
    ? String(process.env[name]).trim()
    : '';
}

/**
 * Orden de proveedores del turno. Claude (Haiku) va primero salvo PATHRIMONIO_AI_PROVIDER=gemini, y solo si quien
 * llama lo permite: la API decide si el actor y el tope diario de gasto lo admiten.
 */
export function getAiProviderChain({ anthropicAllowed = true } = {}) {
  const providers = [];

  const anthropicKey = anthropicAllowed ? readAnthropicKey() : '';
  const anthropic = anthropicKey
    ? { provider: 'anthropic', apiKey: anthropicKey, model: getAnthropicModel(), effort: getAnthropicEffort() }
    : null;
  const geminiFirst = getPreferredAiProvider() === 'gemini';
  if (anthropic && !geminiFirst) providers.push(anthropic);

  const geminiKey =
    getServerEnv('GEMINI_API_KEY') ||
    getServerEnv('GOOGLE_API_KEY') ||
    getServerEnv('GOOGLE_GENERATIVE_AI_API_KEY') ||
    getServerEnv('VITE_GEMINI_API_KEY');
  if (geminiKey) {
    providers.push({ provider: 'gemini', apiKey: geminiKey });
  }

  const openAiKey = getServerEnv('OPENAI_API_KEY');
  if (openAiKey) {
    providers.push({
      provider: 'openai',
      apiKey: openAiKey,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: getServerEnv('PATHCOM_OPENAI_MODEL') || getServerEnv('OPENAI_MODEL') || 'gpt-4o-mini'
    });
  }

  const deepseekKey = getServerEnv('DEEPSEEK_API_KEY');
  if (deepseekKey) {
    providers.push({
      provider: 'deepseek',
      apiKey: deepseekKey,
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      model: getServerEnv('DEEPSEEK_MODEL') || 'deepseek-chat'
    });
  }

  if (anthropic && geminiFirst) {
    providers.splice(providers.findIndex((p) => p.provider === 'gemini') + 1, 0, anthropic);
  }
  return providers;
}

function maskApiKey(key) {
  return key.length <= 10 ? `${key.slice(0, 3)}••••` : `${key.slice(0, 5)}••••${key.slice(-4)}`;
}

function buildAttemptLog({ creds, model, httpStatus, latencyMs, usage = null, errorMessage = null, rateLimitInfo = null }) {
  const labels = {
    gemini: 'Google Gemini API (Servidor Pathcom)',
    anthropic: 'Anthropic Claude API (Servidor Pathcom)'
  };
  return {
    key_id: `server_${creds.provider}`,
    key_label: labels[creds.provider] || `${creds.provider.toUpperCase()} API (Servidor Pathcom)`,
    key_fingerprint: maskApiKey(creds.apiKey),
    provider: creds.provider,
    model,
    source_module: 'pathcom',
    scope: 'server',
    http_status: httpStatus,
    success: httpStatus === 200,
    ...(usage
      ? {
          prompt_tokens: Number(usage.prompt) || 0,
          output_tokens: Number(usage.output) || 0,
          total_tokens: Number(usage.total) || 0
        }
      : {}),
    latency_ms: latencyMs,
    ...(rateLimitInfo ? { rate_limit_info: rateLimitInfo } : {}),
    ...(errorMessage ? { error_message: errorMessage } : {})
  };
}

function buildFailedAttemptLog({ creds, model, res, latencyMs }) {
  const rateLimitInfo = parseProviderRateLimit({ provider: creds.provider, status: res.status, body: res.errorBody, headers: res.headers, model });
  const providerMessage = res.errorBody?.error?.message;
  return buildAttemptLog({
    creds,
    model,
    httpStatus: res.status,
    latencyMs,
    rateLimitInfo,
    errorMessage: rateLimitInfo ? describeRateLimit(rateLimitInfo) : providerMessage ? String(providerMessage).slice(0, 200) : null
  });
}

function buildTurnResult({ replyText, toolExecutions, engineSource, model, attemptLogs }) {
  return {
    ok: true,
    reply_text: replyText,
    tool_executions: toolExecutions,
    rbac_denied: toolExecutions.some((t) => t.rbac_denied),
    engine_source: engineSource,
    llm_model: model,
    attempt_logs: attemptLogs
  };
}

async function runDeterministicTool({ message, clientTimezone, actor, repo, featureFlags, contextProjectId = null }) {
  const intent = parseDeterministicIntent(message, clientTimezone, actor, contextProjectId);
  if (!intent) return null;
  return executePathcomTool({
    actor,
    toolName: intent.toolName,
    operation: intent.operation,
    args: intent.args,
    repo,
    featureFlags,
    scopeProjectId: contextProjectId
  });
}

// "Adelante" o "aplícalo" sin un cambio pendiente es conversación normal: prevalece la respuesta del modelo.
// Un listado de flujos no mejora la respuesta del modelo, que puede estar pidiendo datos para crearlos.
const isActionableDeterministicResult = (execResult) =>
  Boolean(execResult) &&
  execResult.code !== 'NO_PENDING_DECISION' &&
  // list_flows es solo contexto: la respuesta del modelo es mejor. Borrar o mover sí deben quedar pendientes.
  !(execResult.tool_name === 'flows_tool' && execResult.operation === 'list_flows');

function runLlmToolCall({ toolName, rawArgs, actor, repo, featureFlags, clientTimezone, contextProjectId = null }) {
  return executePathcomTool({
    actor,
    toolName,
    operation: rawArgs?.operation || 'list_market',
    args: { ...(rawArgs || {}), client_timezone: clientTimezone },
    repo,
    featureFlags,
    scopeProjectId: contextProjectId
  });
}

// El límite cubre también la lectura del cuerpo: un proveedor lento no debe colgar la respuesta del chat.
async function fetchJsonWithTimeout(url, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    if (res.ok) return { status: res.status, ok: true, json: await res.json(), headers: res.headers };
    return { status: res.status, ok: false, json: null, errorBody: await res.json().catch(() => null), headers: res.headers };
  } finally {
    clearTimeout(timer);
  }
}

function buildGeminiHistoryContents(history = [], message) {
  const contents = [];
  const recent = Array.isArray(history) ? history.slice(-8) : [];

  for (const m of recent) {
    if (!m || !m.content) continue;
    const role = m.sender === 'user' || m.role === 'user' ? 'user' : 'model';
    const text = String(m.content);
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += `\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    const lastText = contents[contents.length - 1].parts[0].text.trim();
    if (lastText !== message.trim()) {
      contents[contents.length - 1].parts[0].text += `\n${message}`;
    }
  } else {
    contents.push({ role: 'user', parts: [{ text: message }] });
  }

  return contents;
}

function getGeminiModelCandidates() {
  const override = getServerEnv('PATHCOM_GEMINI_MODEL');
  const raw = [
    override
      ? {
          model: override,
          extraConfig: override.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}
        }
      : null,
    { model: 'gemini-3-flash-preview', extraConfig: { thinkingConfig: { thinkingLevel: 'minimal' } } },
    { model: 'gemini-3.5-flash-lite', extraConfig: {} },
    { model: 'gemini-flash-lite-latest', extraConfig: {} }
  ].filter(Boolean);

  const seen = new Set();
  return raw.filter((entry) => {
    if (seen.has(entry.model) || isModelUnavailable(entry.model)) return false;
    seen.add(entry.model);
    return true;
  });
}

// Por instancia del servidor: un modelo con la cuota diaria agotada (o retirado) se salta hasta su reinicio
// en vez de gastar una llamada fallida en cada mensaje.
const unavailableModels = new Map();
const RETIRED_MODEL_RETRY_MS = 6 * 60 * 60 * 1000;

function isModelUnavailable(model, now = Date.now()) {
  const until = unavailableModels.get(model);
  if (!until) return false;
  if (until > now) return true;
  unavailableModels.delete(model);
  return false;
}

function rememberUnavailableModel(log) {
  if (log.http_status === 404) {
    unavailableModels.set(log.model, Date.now() + RETIRED_MODEL_RETRY_MS);
  } else if (log.rate_limit_info?.kind === 'requests_per_day' && log.rate_limit_info.resets_at) {
    unavailableModels.set(log.model, new Date(log.rate_limit_info.resets_at).getTime());
  }
}

// Un turno LLM puede encadenar hasta MAX_TOOL_HOPS llamadas a herramientas antes de responder.
// Si el modelo no pide herramientas en el primer salto, se prueba el router determinista para no
// perder intenciones claras (p. ej. "limpia tablas redundantes") por una respuesta solo de texto.
async function runGeminiToolTurn({ message, actor, repo, featureFlags, clientTimezone, history, creds, contextProjectId = null, contextProject = null, memoryContext = '' }) {
  const attemptLogs = [];
  const baseContents = buildGeminiHistoryContents(history, message);
  const systemText = buildSystemPrompt(actor, clientTimezone, contextProjectId, contextProject, memoryContext, repo?.localRepos?.projects?.() || null);

  for (const { model, extraConfig } of getGeminiModelCandidates()) {
    const contents = baseContents.map((c) => ({ role: c.role, parts: c.parts.map((p) => ({ ...p })) }));
    const toolExecutions = [];
    const finish = (replyText) =>
      buildTurnResult({ replyText, toolExecutions, engineSource: 'gemini_tool_calling', model, attemptLogs });

    for (let hop = 0; hop < maxToolHops(repo, toolExecutions); hop++) {
      const t0 = Date.now();
      let res;
      try {
        res = await fetchJsonWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(creds.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemText }] },
              contents,
              tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
              generationConfig: { temperature: 0.25, ...extraConfig }
            })
          },
          10000
        );
      } catch (err) {
        attemptLogs.push(
          buildAttemptLog({
            creds,
            model,
            httpStatus: err?.name === 'AbortError' ? 504 : 500,
            latencyMs: Date.now() - t0,
            errorMessage: err?.message || 'Gemini error'
          })
        );
        break;
      }

      if (!res.ok) {
        const failed = buildFailedAttemptLog({ creds, model, res, latencyMs: Date.now() - t0 });
        rememberUnavailableModel(failed);
        attemptLogs.push(failed);
        break;
      }

      const json = res.json;
      const usage = json?.usageMetadata || {};
      attemptLogs.push(
        buildAttemptLog({
          creds,
          model,
          httpStatus: 200,
          latencyMs: Date.now() - t0,
          usage: { prompt: usage.promptTokenCount, output: usage.candidatesTokenCount, total: usage.totalTokenCount }
        })
      );

      const parts = json?.candidates?.[0]?.content?.parts || [];
      const fnCalls = parts.filter((p) => p.functionCall).map((p) => p.functionCall);

      if (fnCalls.length > 0) {
        // Se reenvían las partes exactas del modelo: Gemini exige su thoughtSignature en el siguiente salto.
        contents.push({ role: 'model', parts });
        const responseParts = [];
        for (const call of fnCalls) {
          const execResult = await runLlmToolCall({ toolName: call.name, rawArgs: call.args, actor, repo, featureFlags, clientTimezone, contextProjectId });
          toolExecutions.push(execResult);
          responseParts.push({ functionResponse: { name: call.name, response: compactToolResultForLlm(execResult) } });
        }
        contents.push({ role: 'user', parts: responseParts });
        continue;
      }

      if (hop === 0) {
        const execResult = await runDeterministicTool({ message, clientTimezone, actor, repo, featureFlags, contextProjectId });
        if (isActionableDeterministicResult(execResult)) {
          toolExecutions.push(execResult);
          return finish(summarizeToolExecutions(toolExecutions, actor));
        }
      }

      const textParts = parts.filter((p) => p.text).map((p) => p.text).join('\n').trim();
      return finish(finalizeReplyText(textParts, toolExecutions, actor));
    }

    // Con cambios ya aplicados no se prueba otro modelo: repetiría mutaciones reales. Si solo hubo consultas,
    // otro modelo puede rehacerlas y completar el pedido.
    if (toolExecutions.some(isMutatingExecution)) {
      return finish(summarizeToolExecutions(toolExecutions, actor));
    }
  }

  return { ok: false, attempt_logs: attemptLogs };
}

function buildOpenAiMessages({ history, message, systemText }) {
  const recentMsgs = (Array.isArray(history) ? history.slice(-8) : [])
    .filter((m) => m && m.content)
    .map((m) => ({
      role: m.sender === 'user' || m.role === 'user' ? 'user' : 'assistant',
      content: String(m.content)
    }));

  const last = recentMsgs[recentMsgs.length - 1];
  if (!last || last.role !== 'user' || last.content.trim() !== message.trim()) {
    recentMsgs.push({ role: 'user', content: message });
  }
  return [{ role: 'system', content: systemText }, ...recentMsgs];
}

async function runOpenAiCompatibleToolTurn({ message, actor, repo, featureFlags, clientTimezone, history, creds, contextProjectId = null, contextProject = null, memoryContext = '' }) {
  const attemptLogs = [];
  const model = creds.model;
  const messages = buildOpenAiMessages({
    history,
    message,
    systemText: buildSystemPrompt(actor, clientTimezone, contextProjectId, contextProject, memoryContext, repo?.localRepos?.projects?.() || null)
  });
  const toolExecutions = [];
  const finish = (replyText) =>
    buildTurnResult({ replyText, toolExecutions, engineSource: `${creds.provider}_tool_calling`, model, attemptLogs });

  for (let hop = 0; hop < maxToolHops(repo, toolExecutions); hop++) {
    const t0 = Date.now();
    let res;
    try {
      res = await fetchJsonWithTimeout(
        creds.endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${creds.apiKey}` },
          body: JSON.stringify({ model, temperature: 0.25, messages, tools: OPENAI_TOOLS, tool_choice: 'auto' })
        },
        11000
      );
    } catch (err) {
      attemptLogs.push(
        buildAttemptLog({
          creds,
          model,
          httpStatus: err?.name === 'AbortError' ? 504 : 500,
          latencyMs: Date.now() - t0,
          errorMessage: err?.message || `${creds.provider} error`
        })
      );
      break;
    }

    if (!res.ok) {
      attemptLogs.push(buildFailedAttemptLog({ creds, model, res, latencyMs: Date.now() - t0 }));
      break;
    }

    const json = res.json;
    const usage = json?.usage || {};
    attemptLogs.push(
      buildAttemptLog({
        creds,
        model,
        httpStatus: 200,
        latencyMs: Date.now() - t0,
        usage: { prompt: usage.prompt_tokens, output: usage.completion_tokens, total: usage.total_tokens },
        rateLimitInfo: readOpenAiRateHeaders(res.headers)
      })
    );

    const choiceMsg = json?.choices?.[0]?.message || {};
    const toolCalls = Array.isArray(choiceMsg.tool_calls) ? choiceMsg.tool_calls : [];

    if (toolCalls.length > 0) {
      messages.push({ role: 'assistant', content: choiceMsg.content || null, tool_calls: toolCalls });
      for (const tc of toolCalls) {
        let parsedArgs = {};
        try {
          parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch (_) {}
        const execResult = await runLlmToolCall({ toolName: tc.function?.name, rawArgs: parsedArgs, actor, repo, featureFlags, clientTimezone, contextProjectId });
        toolExecutions.push(execResult);
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(compactToolResultForLlm(execResult)) });
      }
      continue;
    }

    if (hop === 0) {
      const execResult = await runDeterministicTool({ message, clientTimezone, actor, repo, featureFlags, contextProjectId });
      if (isActionableDeterministicResult(execResult)) {
        toolExecutions.push(execResult);
        return finish(summarizeToolExecutions(toolExecutions, actor));
      }
    }

    return finish(finalizeReplyText(choiceMsg.content, toolExecutions, actor));
  }

  if (toolExecutions.some(isMutatingExecution)) {
    return finish(summarizeToolExecutions(toolExecutions, actor));
  }
  return { ok: false, attempt_logs: attemptLogs };
}

function buildAnthropicMessages({ history, message }) {
  const recent = (Array.isArray(history) ? history.slice(-8) : [])
    .filter((m) => m && m.content)
    .map((m) => ({ role: m.sender === 'user' || m.role === 'user' ? 'user' : 'assistant', content: String(m.content) }));
  while (recent.length && recent[0].role !== 'user') recent.shift();
  const last = recent[recent.length - 1];
  if (!last || last.role !== 'user' || last.content.trim() !== message.trim()) {
    recent.push({ role: 'user', content: message });
  }
  return recent;
}

// Turno con Claude (por defecto Haiku 5.5). Las respuestas del modelo se reenvían completas en cada salto:
// los bloques de razonamiento deben volver sin cambios junto a las llamadas a herramientas.
async function runAnthropicToolTurn({ message, actor, repo, featureFlags, clientTimezone, history, creds, contextProjectId = null, contextProject = null, memoryContext = '' }) {
  const attemptLogs = [];
  const model = creds.model;
  const { createAnthropicClient, describeAnthropicError } = await loadAnthropicSdk();
  const client = createAnthropicClient({ apiKey: creds.apiKey, timeoutMs: 20000, maxRetries: 1 });
  const systemText = buildSystemPrompt(actor, clientTimezone, contextProjectId, contextProject, memoryContext, repo?.localRepos?.projects?.() || null);
  const messages = buildAnthropicMessages({ history, message });
  const toolExecutions = [];
  const finish = (replyText) =>
    buildTurnResult({ replyText, toolExecutions, engineSource: 'anthropic_tool_calling', model, attemptLogs });

  for (let hop = 0; hop < maxToolHops(repo, toolExecutions); hop++) {
    const t0 = Date.now();
    let response;
    try {
      response = await client.messages.create({
        model,
        max_tokens: 4096,
        // Herramientas y sistema son estables dentro del turno: la caché abarata los saltos siguientes.
        system: [{ type: 'text', text: systemText, cache_control: { type: 'ephemeral' } }],
        tools: ANTHROPIC_TOOLS,
        messages,
        output_config: { effort: creds.effort || 'low' }
      });
    } catch (err) {
      attemptLogs.push(buildFailedAttemptLog({ creds, model, res: describeAnthropicError(err), latencyMs: Date.now() - t0 }));
      break;
    }

    attemptLogs.push(
      buildAttemptLog({ creds, model, httpStatus: 200, latencyMs: Date.now() - t0, usage: readAnthropicUsage(response.usage) })
    );

    if (response.stop_reason === 'refusal') break;

    const toolUses = (response.content || []).filter((b) => b.type === 'tool_use');
    if (toolUses.length > 0) {
      messages.push({ role: 'assistant', content: response.content });
      const results = [];
      for (const call of toolUses) {
        const execResult = await runLlmToolCall({ toolName: call.name, rawArgs: call.input, actor, repo, featureFlags, clientTimezone, contextProjectId });
        toolExecutions.push(execResult);
        results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(compactToolResultForLlm(execResult)) });
      }
      messages.push({ role: 'user', content: results });
      continue;
    }

    if (hop === 0) {
      const execResult = await runDeterministicTool({ message, clientTimezone, actor, repo, featureFlags, contextProjectId });
      if (isActionableDeterministicResult(execResult)) {
        toolExecutions.push(execResult);
        return finish(summarizeToolExecutions(toolExecutions, actor));
      }
    }

    return finish(finalizeReplyText(textFromAnthropicContent(response.content), toolExecutions, actor));
  }

  if (toolExecutions.some(isMutatingExecution)) {
    return finish(summarizeToolExecutions(toolExecutions, actor));
  }
  return { ok: false, attempt_logs: attemptLogs };
}

// La memoria enriquece el turno pero nunca debe impedirlo: sin tabla o sin sesión se responde igual.
async function loadMemoryContext({ repo, actor, contextProjectId }) {
  if (!actor?.userId || typeof repo?.listMemories !== 'function') return '';
  try {
    const memories = await repo.listMemories({
      userId: actor.userId,
      projectId: contextProjectId,
      limit: MEMORY_CONTEXT_LIMIT
    });
    return buildMemoryContextBlock(memories);
  } catch (_) {
    return '';
  }
}

/**
 * Ejecuta un turno conversacional de Pathcom: prueba la cadena de proveedores LLM con tool calling
 * y, si ninguno responde, usa el router determinista con el mismo enforcement RBAC.
 */
export async function runPathcomAgentTurn({
  message,
  actor,
  repo,
  featureFlags = DEFAULT_PATHCOM_MODULE_FLAGS,
  clientTimezone = 'America/Lima',
  history = [],
  contextProjectId = null,
  contextProject = null,
  anthropicAllowed = true
}) {
  const cleanMsg = String(message || '').trim();
  const attemptLogs = [];
  const memoryContext = await loadMemoryContext({ repo, actor, contextProjectId });
  const turnArgs = { message: cleanMsg, actor, repo, featureFlags, clientTimezone, history, contextProjectId, contextProject, memoryContext };

  for (const creds of getAiProviderChain({ anthropicAllowed })) {
    const runTurn =
      creds.provider === 'anthropic' ? runAnthropicToolTurn : creds.provider === 'gemini' ? runGeminiToolTurn : runOpenAiCompatibleToolTurn;
    const llmResult = await runTurn({ ...turnArgs, creds });

    attemptLogs.push(...(llmResult.attempt_logs || []));
    if (llmResult.ok) {
      return { ...llmResult, attempt_logs: attemptLogs };
    }
  }

  const execResult = await runDeterministicTool({
    message: cleanMsg,
    clientTimezone,
    actor,
    repo,
    featureFlags,
    contextProjectId
  });
  const toolExecutions = execResult ? [execResult] : [];
  return buildTurnResult({
    replyText: summarizeToolExecutions(toolExecutions, actor),
    toolExecutions,
    engineSource: 'deterministic_tool_router',
    model: null,
    attemptLogs
  });
}
