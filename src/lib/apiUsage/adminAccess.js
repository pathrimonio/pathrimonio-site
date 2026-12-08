import { isPathcomStaffRole } from '../pathcom/rbacPolicy.js';

const BYOK_KEY_PREFIX = 'portal_byok_';
const BYOK_PROVIDERS = new Set(['gemini', 'openai', 'deepseek']);

/**
 * Permisos de /api/v1/admin/api-usage. Leer el consumo es de staff; probar claves (llama a los proveedores)
 * y cambiar topes es solo de admin; registrar un evento BYOK basta con tener sesión.
 */
export function authorizeApiUsageRequest({ method, action = null, actor = null }) {
  if (!actor?.authenticated) return { ok: false, status: 401, error: 'Inicia sesión para usar el panel de consumo de API.' };
  const role = actor.roleCode;
  if (method === 'POST' && action === 'record_event') return { ok: true };
  if (method === 'GET') {
    return isPathcomStaffRole(role)
      ? { ok: true }
      : { ok: false, status: 403, error: 'Solo administradores y colaboradores pueden ver el consumo de API.' };
  }
  if ((method === 'POST' && action === 'probe') || method === 'PATCH') {
    return role === 'admin'
      ? { ok: true }
      : { ok: false, status: 403, error: 'Solo un administrador puede probar claves o cambiar los topes.' };
  }
  return { ok: false, status: 400, error: 'Acción no soportada.' };
}

/**
 * Un evento enviado desde el navegador solo puede describir una clave BYOK del propio usuario: nunca
 * suplanta las claves del servidor ni a otro usuario.
 */
export function sanitizeClientUsageEvent(event = {}, actor = {}) {
  const provider = BYOK_PROVIDERS.has(event.provider) ? event.provider : 'gemini';
  const keyId = String(event.key_id || '');
  return {
    key_id: keyId.startsWith(BYOK_KEY_PREFIX) ? keyId.slice(0, 60) : `${BYOK_KEY_PREFIX}${provider}`,
    key_label: String(event.key_label || 'Portal Archifly BYOK').slice(0, 80),
    key_fingerprint: String(event.key_fingerprint || '').slice(0, 16),
    provider,
    model: String(event.model || 'unknown').slice(0, 80),
    source_module: 'archifly',
    scope: 'client_byok',
    http_status: Number(event.http_status) || 200,
    success: event.success !== undefined ? Boolean(event.success) : true,
    prompt_tokens: Math.max(0, Number(event.prompt_tokens) || 0),
    output_tokens: Math.max(0, Number(event.output_tokens) || 0),
    total_tokens: Math.max(0, Number(event.total_tokens) || 0),
    latency_ms: Math.max(0, Number(event.latency_ms) || 0),
    error_message: event.error_message ? String(event.error_message).slice(0, 200) : null,
    user_id: actor.userId || null,
    user_email: actor.userEmail || null,
    user_role: actor.roleCode || 'user'
  };
}
