import { isPathcomStaffRole } from '../pathcom/rbacPolicy.js';

const lower = (value) => String(value || '').trim().toLowerCase();

export function ownsFormaliaSession(session, actor) {
  if (!session || !actor?.authenticated) return false;
  if (actor.userId && session.user_id && session.user_id === actor.userId) return true;
  return Boolean(actor.userEmail && session.user_email && lower(session.user_email) === lower(actor.userEmail));
}

const isUnowned = (session) => !session?.user_id && !session?.user_email;

/**
 * Permisos de /api/v1/formalia/archive. Staff (colaborador o admin) revisa todos los lienzos en preventa;
 * el resto solo ve y cambia los suyos. Un lienzo anónimo puede pasar a la cuenta de quien lo guarda,
 * pero solo staff puede borrarlo.
 */
export function authorizeFormaliaArchive({ method, actor = null, session = null }) {
  if (!actor?.authenticated) return { ok: false, status: 401, error: 'Inicia sesión para ver o cambiar lienzos de Formalia.' };
  const staff = isPathcomStaffRole(actor.roleCode);
  if (method === 'GET') return { ok: true, scope: staff ? 'all' : 'mine' };
  if (staff) return { ok: true };
  if (method === 'PATCH') {
    if (!session || isUnowned(session) || ownsFormaliaSession(session, actor)) return { ok: true };
    return { ok: false, status: 403, error: 'Ese lienzo pertenece a otra cuenta.' };
  }
  if (method === 'DELETE') {
    if (session && ownsFormaliaSession(session, actor)) return { ok: true };
    return { ok: false, status: 403, error: 'Solo puedes borrar tus propios lienzos.' };
  }
  return { ok: false, status: 405, error: 'Method not allowed' };
}

/** Quien no es staff no puede asignar un lienzo a otra cuenta: el dueño siempre es quien hace la petición. */
export function ownerFieldsFor(actor, body = {}) {
  if (isPathcomStaffRole(actor?.roleCode)) {
    return {
      ...(body.user_id ? { user_id: body.user_id } : {}),
      ...(body.user_email ? { user_email: body.user_email } : {}),
      ...(body.user_name ? { user_name: body.user_name } : {})
    };
  }
  return {
    ...(actor.userId ? { user_id: actor.userId } : {}),
    ...(actor.userEmail ? { user_email: actor.userEmail } : {}),
    ...(actor.userName ? { user_name: actor.userName } : {})
  };
}
