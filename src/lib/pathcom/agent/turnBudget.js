// Vercel corta la función a los 60 s (vercel.json): el turno termina antes para alcanzar a guardar y responder.
export const TURN_BUDGET_MS = 50_000;
const MIN_CALL_MS = 3_000;

export function createTurnBudget({ totalMs = TURN_BUDGET_MS, now = Date.now } = {}) {
  const deadline = now() + totalMs;
  const remaining = () => deadline - now();
  return {
    canCall: () => remaining() >= MIN_CALL_MS,
    timeoutFor: (modelTimeoutMs) => Math.max(1, Math.min(modelTimeoutMs, remaining()))
  };
}
