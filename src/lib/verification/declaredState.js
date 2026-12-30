export const DECLARED_STATES = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  done: 'Hecho',
  discarded: 'Descartado',
  unknown: 'Sin clasificar'
};

export const DECLARED_KINDS = ['task', 'plan', 'story', 'flow', 'rule', 'data_model', 'interface'];

// Aprobar es aceptar el diseño, no haberlo programado: por eso lo aprobado sigue pendiente y se marca aparte.
const PENDING = { state: 'pending', approved: false };
const APPROVED = { state: 'pending', approved: true };
const IN_PROGRESS = { state: 'in_progress', approved: false };
const DONE = { state: 'done', approved: false };
const DISCARDED = { state: 'discarded', approved: false };

// Historias, tablas e interfaces guardan texto libre, escrito por personas, agentes e importaciones.
const FREE_TEXT = {
  pendiente: PENDING,
  borrador: PENDING,
  draft: PENDING,
  propuesto: PENDING,
  'en diseno': PENDING,
  'en revision': PENDING,
  'under review': PENDING,
  aprobado: APPROVED,
  approved: APPROVED,
  'aprobado por po': APPROVED,
  'aprobado por cliente': APPROVED,
  'aprobado por arquitectura': APPROVED,
  'en progreso': IN_PROGRESS,
  'en curso': IN_PROGRESS,
  implementado: DONE,
  aplicado: DONE,
  'aprobado / implementado': DONE,
  rechazado: DISCARDED,
  obsoleto: DISCARDED,
  deprecado: DISCARDED
};

const STATUS_MAPS = {
  // Una tarea fallida deja el trabajo sin hacer: se puede volver a encolar.
  task: { queued: PENDING, in_progress: IN_PROGRESS, done: DONE, failed: PENDING, cancelled: DISCARDED },
  plan: {
    draft: PENDING,
    in_review: PENDING,
    approved: APPROVED,
    in_progress: IN_PROGRESS,
    done: DONE,
    cancelled: DISCARDED
  },
  flow: { draft: PENDING, validated: APPROVED, implemented: DONE, obsolete: DISCARDED },
  rule: { draft: PENDING, active: DONE, deprecated: DISCARDED },
  story: FREE_TEXT,
  data_model: FREE_TEXT,
  interface: FREE_TEXT
};

const normalizeStatus = (status) =>
  String(status ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const masculine = (status) => status.replace(/(ad|id|uest|let)a\b/g, '$1o');

/** Traduce el estado guardado a un vocabulario común sin modificarlo; `raw` conserva el texto original. */
export function declaredState(kind, status) {
  const map = STATUS_MAPS[kind];
  if (!map) throw new Error(`Tipo de elemento desconocido: ${kind}`);
  const key = normalizeStatus(status);
  const lookup = map === FREE_TEXT ? masculine(key) : key;
  const { state, approved } = Object.hasOwn(map, lookup) ? map[lookup] : { state: 'unknown', approved: false };
  return { state, label: DECLARED_STATES[state], approved, raw: status ?? null };
}
