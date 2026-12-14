// Sin dependencias: lo importa también código que llega al navegador (allí no hay process y se usa Claude por defecto).

export function readEnvValue(name, env) {
  const source = env || (typeof process !== 'undefined' ? process.env : {}) || {};
  return source[name] ? String(source[name]).trim() : '';
}

/**
 * Proveedor que responde primero. Con PATHRIMONIO_AI_PROVIDER=gemini se vuelve a Gemini sin tocar código;
 * Claude queda entonces como respaldo si su clave sigue puesta.
 */
export function getPreferredAiProvider(env) {
  return readEnvValue('PATHRIMONIO_AI_PROVIDER', env).toLowerCase() === 'gemini' ? 'gemini' : 'anthropic';
}

// Solo se lee en el servidor (funciones de Vercel). Nunca debe llevar prefijo VITE_, que la expondría al navegador.
export const ANTHROPIC_KEY_ENV = 'ANTHROPIC_API_KEY';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-5-5';
// Haiku 5.5 usa "medium" si no se indica; "low" responde antes y basta para consultar y registrar.
export const DEFAULT_ANTHROPIC_EFFORT = 'low';
const VALID_EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);

// Precio de lista de Haiku 5.5 hasta 100K tokens de entrada, en US$ por millón de tokens.
export const HAIKU_PRICE_PER_MTOK = { input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125 };


export function readAnthropicKey(env) {
  return readEnvValue(ANTHROPIC_KEY_ENV, env);
}

export function getAnthropicModel(env) {
  return readEnvValue('ANTHROPIC_MODEL', env) || DEFAULT_ANTHROPIC_MODEL;
}

export function getAnthropicEffort(env) {
  const effort = readEnvValue('ANTHROPIC_EFFORT', env).toLowerCase();
  return VALID_EFFORTS.has(effort) ? effort : DEFAULT_ANTHROPIC_EFFORT;
}

export function readPositiveIntEnv(name, fallback, env) {
  const n = Number.parseInt(readEnvValue(name, env), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** input_tokens no incluye lo leído o escrito en caché: se suman para que el uso diario cuadre con la factura. */
export function readAnthropicUsage(usage = {}) {
  const prompt =
    (Number(usage.input_tokens) || 0) +
    (Number(usage.cache_read_input_tokens) || 0) +
    (Number(usage.cache_creation_input_tokens) || 0);
  const output = Number(usage.output_tokens) || 0;
  return { prompt, output, total: prompt + output };
}

export function estimateHaikuCostUsd(usage = {}) {
  const p = HAIKU_PRICE_PER_MTOK;
  const cost =
    (Number(usage.input_tokens) || 0) * p.input +
    (Number(usage.cache_read_input_tokens) || 0) * p.cache_read +
    (Number(usage.cache_creation_input_tokens) || 0) * p.cache_write +
    (Number(usage.output_tokens) || 0) * p.output;
  return Math.round(cost) / 1_000_000;
}

export function textFromAnthropicContent(content = []) {
  return (Array.isArray(content) ? content : [])
    .filter((block) => block?.type === 'text' && block.text)
    .map((block) => block.text)
    .join('\n')
    .trim();
}
