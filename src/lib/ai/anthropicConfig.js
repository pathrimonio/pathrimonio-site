import Anthropic from '@anthropic-ai/sdk';

// Lo que usa el SDK de Anthropic. El resto, sin dependencias, está en aiProvider.js.
export * from './aiProvider.js';

export function createAnthropicClient({ apiKey, timeoutMs = 20000, maxRetries = 1 } = {}) {
  return new Anthropic({ apiKey, timeout: timeoutMs, maxRetries });
}

/** Convierte un error del SDK en lo que buildFailedAttemptLog espera de una respuesta HTTP fallida. */
export function describeAnthropicError(err) {
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return { status: 504, errorBody: { error: { message: 'Tiempo de espera agotado con Claude' } }, headers: null };
  }
  if (err instanceof Anthropic.APIError && err.status) {
    return { status: err.status, errorBody: { error: err.error?.error || { message: err.message } }, headers: err.headers || null };
  }
  return { status: 500, errorBody: { error: { message: err?.message || 'Error con Claude' } }, headers: null };
}
