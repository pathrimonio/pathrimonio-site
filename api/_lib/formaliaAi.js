import { countApiUsageEventsToday } from './store.js';
import { readAnthropicKey, readEnvValue, readPositiveIntEnv } from '../../src/lib/ai/aiProvider.js';

/**
 * FORMALIA usa Claude Haiku solo con sesión iniciada y dentro del mismo tope diario de llamadas que PATHcom
 * (ANTHROPIC_DAILY_CALL_LIMIT, 300 por defecto). Pasado el tope, o sin clave, sigue con Gemini.
 * FORMALIA_ANTHROPIC=0 la deja en Gemini sin tocar PATHcom.
 */
export async function isFormaliaAnthropicAllowed(actor, { env, countToday = countApiUsageEventsToday } = {}) {
  if (!actor?.authenticated) return false;
  if (readEnvValue('FORMALIA_ANTHROPIC', env) === '0') return false;
  if (!readAnthropicKey(env)) return false;
  const limit = readPositiveIntEnv('ANTHROPIC_DAILY_CALL_LIMIT', 300, env);
  if (limit === 0) return false;
  try {
    return (await countToday({ provider: 'anthropic' })) < limit;
  } catch {
    return false;
  }
}
