// HTTP 200 solo significa que el proveedor respondió: aquí se decide si la respuesta sirve.
export const UNUSABLE_LABELS = {
  blocked: 'el proveedor bloqueó la respuesta',
  malformed_call: 'la llamada a la herramienta llegó mal formada',
  empty: 'la respuesta llegó vacía',
  truncated: 'la respuesta llegó cortada'
};

const CLEAN_FINISH = new Set(['STOP', 'FINISH_REASON_UNSPECIFIED', 'stop', 'tool_calls', 'function_call']);
const TRUNCATED_FINISH = new Set(['MAX_TOKENS', 'length']);
const MALFORMED_FINISH = new Set(['MALFORMED_FUNCTION_CALL', 'UNEXPECTED_TOOL_CALL', 'MALFORMED_RESPONSE']);

function verdict({ finishReason, blockReason = null, hasCalls, text }) {
  if (blockReason) return { usable: false, problem: 'blocked', retryable: false };
  if (TRUNCATED_FINISH.has(finishReason)) return { usable: false, problem: 'truncated', retryable: true, partialText: hasCalls ? '' : text };
  if (MALFORMED_FINISH.has(finishReason)) return { usable: false, problem: 'malformed_call', retryable: true };
  if (finishReason && !CLEAN_FINISH.has(finishReason)) return { usable: false, problem: 'blocked', retryable: false };
  if (!hasCalls && !text) return { usable: false, problem: 'empty', retryable: true };
  return { usable: true, problem: null };
}

export function readGeminiResponse(json) {
  const candidate = json?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const calls = parts.filter((p) => p.functionCall).map((p) => p.functionCall);
  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('\n').trim();
  const finishReason = candidate?.finishReason || null;
  const blockReason = json?.promptFeedback?.blockReason || null;
  return { parts, calls, text, finishReason: finishReason || blockReason, ...verdict({ finishReason, blockReason, hasCalls: calls.length > 0, text }) };
}

export function readOpenAiResponse(json) {
  const choice = json?.choices?.[0];
  const message = choice?.message || {};
  const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const text = String(message.content || '').trim();
  const finishReason = choice?.finish_reason || null;
  return { message, calls, text, finishReason, ...verdict({ finishReason, hasCalls: calls.length > 0, text }) };
}

export const INCOMPLETE_REPLY_NOTICE = 'Aviso del sistema: la respuesta quedó incompleta por su largo. Pide que continúe o acota la pregunta.';
