import { limaDateKey } from './complaintDeadline.js';

// La lista no lleva nombre, documento, dirección, teléfono ni correo del consumidor: solo el detalle de
// una hoja abierta por un administrador los muestra.
export const COMPLAINT_LIST_COLUMNS = 'complaint_code, record_type, service_type, status, created_at, responded_at';

export const COMPLAINT_DETAIL_COLUMNS = [
  'complaint_code', 'record_type', 'consumer_name', 'document_type', 'document_number', 'address', 'phone', 'email',
  'is_minor', 'guardian_name', 'service_type', 'claimed_amount', 'service_description', 'detail', 'consumer_request',
  'privacy_policy_version', 'accepted_at', 'status', 'created_at', 'response_text', 'responded_at', 'responded_by_email'
].join(', ');

export const RESPONSE_MAX_LENGTH = 4000;
export const EDITABLE_STATUSES = ['en_revision', 'respondido'];

/**
 * Valida lo que el administrador registra y arma el cambio para Supabase. respondedOn es el día (YYYY-MM-DD,
 * hora de Lima) en que se dio la respuesta al consumidor, que puede ser anterior a hoy.
 */
export function buildComplaintResponsePatch({ status, responseText = '', respondedOn = null, createdAt, now = new Date() }) {
  if (!EDITABLE_STATUSES.includes(status)) return { error: 'Elige un estado válido.' };
  const text = String(responseText || '').trim();
  if (text.length > RESPONSE_MAX_LENGTH) return { error: `La respuesta no puede pasar de ${RESPONSE_MAX_LENGTH} caracteres.` };

  if (status === 'en_revision') {
    return { patch: { status, response_text: text || null, responded_at: null } };
  }

  if (!text) return { error: 'Escribe la respuesta que se dio al consumidor.' };
  const todayKey = limaDateKey(now);
  const dayKey = limaDateKey(respondedOn || todayKey);
  if (!dayKey) return { error: 'La fecha de respuesta no es válida.' };
  if (dayKey > todayKey) return { error: 'La fecha de respuesta no puede estar en el futuro.' };
  const filedKey = limaDateKey(createdAt);
  if (filedKey && dayKey < filedKey) return { error: 'La fecha de respuesta no puede ser anterior a la hoja.' };

  const respondedAt = dayKey === todayKey ? new Date(now).toISOString() : `${dayKey}T12:00:00-05:00`;
  return { patch: { status, response_text: text, responded_at: respondedAt } };
}
