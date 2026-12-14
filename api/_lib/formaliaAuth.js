import { resolveServerActor } from './pathcomStore.js';
import { isPathcomStaffRole } from '../../src/lib/pathcom/rbacPolicy.js';

/**
 * FORMALIA ya no atiende visitantes anónimos: cada turno de IA gasta la clave del servidor y la identidad
 * que mandaba el navegador (user_id, user_email) se podía inventar. Ahora la identidad sale solo del token
 * de Supabase. Devuelve el actor, o null después de responder 401.
 */
export async function requireSignedInActor(req, res, { resolveActor = resolveServerActor, label = 'FORMALIA' } = {}) {
  let actor = null;
  try {
    actor = await resolveActor(req);
  } catch {
    actor = null;
  }
  if (!actor?.authenticated || !(actor.userId || actor.userEmail)) {
    res.setHeader?.('Cache-Control', 'no-store');
    res.status(401).json({ error: `Inicia sesión para usar ${label}.`, code: 'AUTH_REQUIRED' });
    return null;
  }
  return actor;
}

/** Un lienzo es de quien lo creó; el equipo lo puede ver todo. Un lienzo anónimo antiguo se puede reclamar. */
export function canUseFormaliaSession(actor, session) {
  if (!session) return true;
  if (isPathcomStaffRole(actor?.roleCode)) return true;
  const ownerId = session.user_id ? String(session.user_id) : '';
  const ownerEmail = session.user_email ? String(session.user_email).trim().toLowerCase() : '';
  if (!ownerId && !ownerEmail) return true;
  if (ownerId && actor?.userId && ownerId === String(actor.userId)) return true;
  if (ownerEmail && actor?.userEmail && ownerEmail === String(actor.userEmail).trim().toLowerCase()) return true;
  return false;
}

export function rejectForeignSession(res) {
  return res.status(403).json({ error: 'Este lienzo de FORMALIA pertenece a otra cuenta.', code: 'FORMALIA_FORBIDDEN' });
}
