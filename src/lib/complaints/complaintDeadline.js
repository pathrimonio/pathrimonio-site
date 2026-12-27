// Plazo de respuesta del Libro de Reclamaciones, contado en días hábiles de Perú.

export const COMPLAINT_RESPONSE_BUSINESS_DAYS = 15;
export const DUE_SOON_BUSINESS_DAYS = 3;

// Negocio: feriados nacionales de Perú (YYYY-MM-DD) que no cuentan para el plazo. Queda vacía hasta
// que el equipo confirme la lista oficial de cada año; mientras tanto el plazo solo salta fines de semana.
export const PERU_HOLIDAYS = [];

export const COMPLAINT_STATUSES = [
  { id: 'registrado', label: 'Registrado' },
  { id: 'en_revision', label: 'En revisión' },
  { id: 'respondido', label: 'Respondido' }
];

// Perú no usa horario de verano: Lima está en UTC−5 todo el año.
const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Día calendario en Lima (YYYY-MM-DD) de una fecha ISO, un Date o una clave ya calculada. */
export function limaDateKey(input) {
  if (typeof input === 'string' && DATE_KEY.test(input)) return input;
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getTime() - LIMA_OFFSET_MS).toISOString().slice(0, 10);
}

const keyToUtc = (key) => Date.parse(`${key}T00:00:00Z`);
const utcToKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const nextKey = (key) => utcToKey(keyToUtc(key) + DAY_MS);

function holidaySet(holidays) {
  return holidays instanceof Set ? holidays : new Set(holidays || []);
}

export function isBusinessDay(key, holidays = PERU_HOLIDAYS) {
  const weekday = new Date(keyToUtc(key)).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidaySet(holidays).has(key);
}

/** Avanza n días hábiles desde el día siguiente a startKey. */
export function addBusinessDays(startKey, businessDays, holidays = PERU_HOLIDAYS) {
  const set = holidaySet(holidays);
  let key = startKey;
  let counted = 0;
  while (counted < businessDays) {
    key = nextKey(key);
    if (isBusinessDay(key, set)) counted += 1;
  }
  return key;
}

/** Días hábiles en el tramo (fromKey, toKey]: el primer día no cuenta y el último sí. */
export function countBusinessDaysBetween(fromKey, toKey, holidays = PERU_HOLIDAYS) {
  const set = holidaySet(holidays);
  let count = 0;
  for (let key = nextKey(fromKey); key <= toKey; key = nextKey(key)) {
    if (isBusinessDay(key, set)) count += 1;
  }
  return count;
}

// Negocio: el plazo corre desde el día hábil siguiente a la presentación, así que vence al cumplirse
// el día hábil número 15 contado desde el día siguiente.
export function complaintDueDate(createdAt, { holidays = PERU_HOLIDAYS, businessDays = COMPLAINT_RESPONSE_BUSINESS_DAYS } = {}) {
  const filedKey = limaDateKey(createdAt);
  return filedKey ? addBusinessDays(filedKey, businessDays, holidays) : null;
}

/**
 * Días hábiles que quedan hasta el vencimiento: 0 es "vence hoy" y un número negativo son los días hábiles
 * de atraso (al menos -1 en cuanto pasa la fecha, aunque el día siguiente sea fin de semana).
 */
export function businessDaysRemaining(createdAt, now = new Date(), options = {}) {
  const holidays = options.holidays || PERU_HOLIDAYS;
  const dueKey = complaintDueDate(createdAt, options);
  const todayKey = limaDateKey(now);
  if (!dueKey || !todayKey) return null;
  if (todayKey <= dueKey) return countBusinessDaysBetween(todayKey, dueKey, holidays);
  return -Math.max(1, countBusinessDaysBetween(dueKey, todayKey, holidays));
}

export function isComplaintAnswered(complaint) {
  return complaint?.status === 'respondido';
}

/** Estado del plazo de una hoja: answered, overdue, due_soon u on_time. */
export function complaintUrgency(complaint, now = new Date(), options = {}) {
  const dueDate = complaintDueDate(complaint?.created_at, options);
  const remaining = businessDaysRemaining(complaint?.created_at, now, options);
  if (isComplaintAnswered(complaint)) return { level: 'answered', dueDate, remaining };
  if (remaining === null) return { level: 'on_time', dueDate, remaining };
  if (remaining < 0) return { level: 'overdue', dueDate, remaining };
  if (remaining <= DUE_SOON_BUSINESS_DAYS) return { level: 'due_soon', dueDate, remaining };
  return { level: 'on_time', dueDate, remaining };
}

/** Sin responder primero, de la más vencida a la de más plazo; las respondidas al final, la más reciente arriba. */
export function sortComplaintsByUrgency(complaints = [], now = new Date(), options = {}) {
  const decorated = complaints.map((complaint) => ({ complaint, urgency: complaintUrgency(complaint, now, options) }));
  decorated.sort((a, b) => {
    const aAnswered = a.urgency.level === 'answered';
    const bAnswered = b.urgency.level === 'answered';
    if (aAnswered !== bAnswered) return aAnswered ? 1 : -1;
    if (aAnswered) return String(b.complaint.responded_at || '').localeCompare(String(a.complaint.responded_at || ''));
    const byRemaining = (a.urgency.remaining ?? Infinity) - (b.urgency.remaining ?? Infinity);
    return byRemaining || String(a.complaint.created_at || '').localeCompare(String(b.complaint.created_at || ''));
  });
  return decorated.map(({ complaint, urgency }) => ({ ...complaint, urgency }));
}

/** Cifras para el menú y el aviso: hojas sin responder, vencidas y por vencer en 3 días hábiles o menos. */
export function summarizeComplaints(complaints = [], now = new Date(), options = {}) {
  const summary = { pending: 0, overdue: 0, dueSoon: 0, nextDueCode: null, nextRemaining: null };
  for (const complaint of sortComplaintsByUrgency(complaints, now, options)) {
    const { level, remaining } = complaint.urgency;
    if (level === 'answered') continue;
    summary.pending += 1;
    if (level === 'overdue') summary.overdue += 1;
    if (level === 'due_soon') summary.dueSoon += 1;
    if (summary.nextDueCode === null) {
      summary.nextDueCode = complaint.complaint_code;
      summary.nextRemaining = remaining;
    }
  }
  return summary;
}

export function describeRemaining(remaining) {
  if (remaining === null || remaining === undefined) return 'Sin fecha';
  if (remaining < 0) return `Vencida hace ${-remaining} ${-remaining === 1 ? 'día hábil' : 'días hábiles'}`;
  if (remaining === 0) return 'Vence hoy';
  return `${remaining} ${remaining === 1 ? 'día hábil' : 'días hábiles'}`;
}
