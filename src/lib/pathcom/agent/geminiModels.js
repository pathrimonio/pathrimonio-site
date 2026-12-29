// Nivel de razonamiento y espera por modelo. Un nivel que el modelo no admite devuelve error, y sin nivel
// Helium y Neon usan "high", que no entra en el tiempo de un turno de chat.
const MODEL_POLICIES = {
  'gemini-3-flash-preview': { thinkingLevel: 'minimal', timeoutMs: 10_000 },
  'gemini-3.5-flash-lite': { thinkingLevel: 'minimal', timeoutMs: 10_000 },
  // Alias que Google puede apuntar a otro modelo: no se le fija nivel.
  'gemini-flash-lite-latest': { thinkingLevel: null, timeoutMs: 10_000 },
  'gemini-3.8-flash': { thinkingLevel: 'low', timeoutMs: 20_000 },
  'gemini-helium': { thinkingLevel: 'low', timeoutMs: 20_000 },
  'gemini-4-neon': { thinkingLevel: 'low', timeoutMs: 30_000 }
};
const UNKNOWN_MODEL_POLICY = { thinkingLevel: null, timeoutMs: 15_000 };

export const DEFAULT_GEMINI_CHAIN = ['gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];

export const geminiModelPolicy = (model) => ({ model, ...(MODEL_POLICIES[model] || UNKNOWN_MODEL_POLICY) });

export function geminiModelChain(override = '') {
  return [...new Set([override, ...DEFAULT_GEMINI_CHAIN].filter(Boolean))].map(geminiModelPolicy);
}
