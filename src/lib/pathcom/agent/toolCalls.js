// Pedidas varias altas a la vez, Gemini a veces las junta en una llamada: operation = "x, x".
const FUSED_OPERATION = /^\w+(\s*[,;|]\s*\w+)+$/;
const FUSED_CALL_ERROR =
  'Varias acciones llegaron juntas en una sola llamada y no se ejecutó ninguna de ellas. Hay que pedir cada una por separado.';

/** Convierte una llamada del modelo en las ejecuciones que representa, o en un error si no se sabe cuáles son. */
export function expandToolCall(toolName, rawArgs) {
  const args = { ...(rawArgs || {}) };
  const requested = String(args.operation || '').trim();
  const parts = FUSED_OPERATION.test(requested) ? [...new Set(requested.split(/\s*[,;|]\s*/))] : [requested];
  const isRoleBatch = parts[0] === 'register_missing_actor' && Array.isArray(args.roles) && args.roles.length > 0;
  const namesSeveral = parts[0] !== requested && !isRoleBatch && /[,;|]/.test(String(args.name || ''));
  if (parts.length > 1 || namesSeveral) {
    return { calls: [], error: { ok: false, code: 'FUSED_CALL', tool_name: toolName, operation: parts[0], error: FUSED_CALL_ERROR } };
  }
  const { roles, ...shared } = { ...args, operation: parts[0] };
  if (!isRoleBatch) return { calls: [{ ...args, operation: parts[0] }], error: null };
  const { name: _name, ...common } = shared;
  return { calls: roles.map((role) => ({ ...common, ...(typeof role === 'string' ? { name: role } : role), operation: parts[0] })), error: null };
}
