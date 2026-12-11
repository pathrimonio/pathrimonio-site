import { normalizeRoleCode } from '../../src/auth/permissionsConfig.js';

export class RemoteAuthError extends Error {
  constructor(message, { status = 401, code = 'invalid_token' } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const quote = (value) => `"${String(value).replace(/["\\]/g, (c) => `\\${c}`)}"`;

const STAFF_ROLE_CODES = new Set(['admin', 'collaborator']);

export function bearerToken(headers = {}) {
  const raw = headers.authorization || headers.Authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(String(raw).trim());
  return match ? match[1].trim() : '';
}

// Solo se llama después de que Supabase Auth validó el token; aquí no se verifica la firma.
export function decodeJwtPayload(token) {
  const part = String(token).split('.')[1];
  if (!part) return {};
  try {
    return JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch {
    return {};
  }
}

/**
 * Valida el token OAuth con Supabase Auth y arma la identidad RBAC del portal.
 * `supabase` es un cliente con la llave anon y el token del usuario, así que RLS también aplica.
 */
export async function resolveRemoteActor({ supabase, token, allowedClientIds = [] }) {
  if (!token) throw new RemoteAuthError('Falta el token de acceso.', { code: 'invalid_request' });

  const { data, error } = await supabase.auth.getUser(token);
  const authUser = data?.user;
  if (error || !authUser?.email) {
    throw new RemoteAuthError('El token de acceso no es válido o venció.');
  }

  const claims = decodeJwtPayload(token);
  const clientId = claims.client_id || null;
  if (allowedClientIds.length && !allowedClientIds.includes(clientId)) {
    throw new RemoteAuthError('Este token no fue emitido para el conector de PATHrimonio.');
  }

  const email = String(authUser.email).trim().toLowerCase();
  const { data: portalRow, error: portalError } = await supabase
    .from('portal_users')
    .select('id, email, name, role')
    .ilike('email', email)
    .maybeSingle();
  if (portalError) throw new Error(`No se pudo leer el perfil del portal: ${portalError.message}`);
  if (!portalRow) {
    throw new RemoteAuthError(`La cuenta ${email} no tiene perfil en el portal de PATHrimonio.`, { status: 403, code: 'insufficient_scope' });
  }

  const roleCode = normalizeRoleCode(portalRow.role || 'Usuario Registrado');
  if (roleCode === 'guest') {
    throw new RemoteAuthError('Las cuentas invitadas no pueden usar el conector.', { status: 403, code: 'insufficient_scope' });
  }
  const isStaff = STAFF_ROLE_CODES.has(roleCode);

  const memberships = new Map();
  const ownedProjectIds = new Set();
  if (!isStaff) {
    const [{ data: members, error: memberError }, { data: owned, error: ownedError }] = await Promise.all([
      supabase.from('project_members').select('project_id, role').eq('user_id', portalRow.id),
      supabase
        .from('projects')
        .select('id')
        .or(`owner_user_id.eq.${quote(portalRow.id)},owner_email.eq.${quote(email)},client.eq.${quote(email)}`)
    ]);
    if (memberError) throw new Error(`No se pudieron leer tus proyectos: ${memberError.message}`);
    if (ownedError) throw new Error(`No se pudieron leer tus proyectos: ${ownedError.message}`);
    for (const row of members || []) memberships.set(row.project_id, row.role);
    for (const row of owned || []) ownedProjectIds.add(row.id);
  }

  return {
    authUserId: authUser.id,
    portalUserId: portalRow.id,
    email,
    name: portalRow.name || email.split('@')[0],
    roleCode,
    isStaff,
    clientId,
    memberships,
    ownedProjectIds
  };
}
