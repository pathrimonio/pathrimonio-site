export const STEP_TEXT_DETAILS = ['description', 'duration', 'system_action'];
export const STEP_LIST_DETAILS = ['business_rules', 'exceptions', 'systems', 'data_fields'];
export const CONTEXT_DETAILS = ['objective', 'trigger_event', 'expected_outcome'];

export const NOTE_KINDS = {
  regla: 'Regla o condición',
  dato: 'Dato o cifra',
  plazo: 'Plazo o frecuencia',
  dolor: 'Problema actual',
  meta: 'Meta',
  requisito: 'Requisito del software',
  pendiente: 'Por definir'
};

export const NOTE_KIND_PLURALS = {
  regla: 'Reglas o condiciones',
  dato: 'Datos o cifras',
  plazo: 'Plazos o frecuencias',
  dolor: 'Problemas actuales',
  meta: 'Metas',
  requisito: 'Requisitos del software',
  pendiente: 'Temas por definir'
};

export const cleanText = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

export const foldText = (value) =>
  cleanText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function cleanList(value) {
  const seen = new Set();
  return (Array.isArray(value) ? value : value ? [value] : [])
    .map((item) => cleanText(typeof item === 'object' && item ? item.text || item.name || '' : item))
    .filter((item) => {
      const key = foldText(item);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Solo devuelve los campos presentes: un campo ausente significa «sin cambios», no «vaciar». */
export function pickStepDetails(source = {}) {
  const picked = {};
  for (const key of STEP_TEXT_DETAILS) {
    if (source?.[key] !== undefined) picked[key] = cleanText(source[key]) || null;
  }
  for (const key of STEP_LIST_DETAILS) {
    if (source?.[key] !== undefined && source[key] !== null) picked[key] = cleanList(source[key]);
  }
  return picked;
}

export function applyStepDetails(step, source) {
  for (const [key, value] of Object.entries(pickStepDetails(source))) {
    if (value === null || (Array.isArray(value) && value.length === 0)) delete step[key];
    else step[key] = value;
  }
  return step;
}

export function stableHash(text) {
  let hash = 5381;
  for (const char of foldText(text)) hash = ((hash * 33) ^ char.codePointAt(0)) >>> 0;
  return hash.toString(36);
}

export function normalizeNote(note = {}) {
  const text = cleanText(note?.text);
  if (!text) return null;
  return {
    id: cleanText(note.id) || `note_${stableHash(text)}`,
    kind: NOTE_KINDS[note.kind] ? note.kind : 'dato',
    text,
    ...(note.step_id ? { step_id: String(note.step_id) } : {})
  };
}

const KIND_PATTERNS = [
  ['regla', /\bhasta (s\/|\$|us\$)|\b(solo|siempre que|nunca|obligatori|no se puede|no puede|no pueden|debe|deben|salvo|excepto|a menos que|maximo|minimo|como mucho|al menos|tope|limite)\b/],
  ['plazo', /\b(\d+|un|una|dos|tres|cuatro|cinco|media)\s*(minutos?|min|horas?|hrs?|dias?|semanas?|mes|meses|anos?)\b|\b(cada|todos los)\s+(dia|dias|semana|mes|lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b|\b(a las|hasta las|antes de las)\s+\d/],
  ['dolor', /\b(se pierde|se pierden|demora|demoran|nos cuesta|problema|se equivocan|errores?|duplicad|se olvidan?)\b/],
  ['dato', /(s\/\.?|us\$|\$|€)\s*\d|\b\d+([.,]\d+)?\s*(%|soles|dolares|euros|pedidos?|clientes?|ordenes|personas?|usuarios?|unidades|sucursales|sedes|tiendas|productos?|veces)/]
];

/** «Solo se da crédito hasta S/ 500» describe una condición: se registra como regla, no como un paso más. */
export const isStandaloneDetail = (sentence) =>
  /^(?:y\s+|pero\s+)?(?:solo|siempre|nunca|no se|no pued|maximo|minimo|como maximo|demora\w*|tarda\w*|dura|todos los|cada|(?:los|el) (?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?))\b/.test(foldText(sentence)) &&
  KIND_PATTERNS.some(([, pattern]) => pattern.test(foldText(sentence)));

const NUMBER_PATTERN = /\d+(?:[.,]\d+)?/g;
const STOP_WORDS = new Set(['para', 'como', 'cuando', 'donde', 'desde', 'hasta', 'entre', 'sobre', 'tiene', 'tienen', 'este', 'esta', 'esos', 'esas', 'luego', 'despues', 'entonces', 'tambien', 'porque', 'pero', 'todo', 'todos', 'cada', 'solo', 'siempre', 'debe', 'deben', 'puede', 'pueden']);

const splitSentences = (text) =>
  String(text || '')
    .split(/(?:[\n;!?]+|\.(?=\s|$))/)
    .map(cleanText)
    .filter((sentence) => sentence.split(' ').length >= 3);

const keywordsOf = (sentence) => foldText(sentence).split(/[^a-z0-9ñ]+/).filter((word) => word.length >= 4 && !STOP_WORDS.has(word));

const isQuestionOrCommand = (sentence) => /^(?:¿|que |cual |cuales |como |cuanto |puedes |quita|elimina|borra|cambia|renombra)/.test(foldText(sentence));

function graphTexts(graph) {
  const context = graph?.business_context || {};
  return [
    ...(graph?.steps || []).flatMap((step) => [
      step.label,
      ...STEP_TEXT_DETAILS.map((key) => step[key]),
      ...STEP_LIST_DETAILS.flatMap((key) => step[key] || []),
      ...(step.artifacts || [])
    ]),
    ...(graph?.transitions || []).map((t) => t.condition),
    ...(graph?.notes || []).map((note) => note.text),
    ...CONTEXT_DETAILS.map((key) => context[key])
  ]
    .map(foldText)
    .filter(Boolean);
}

function isCovered(sentence, texts) {
  const numbers = foldText(sentence).match(NUMBER_PATTERN) || [];
  const words = keywordsOf(sentence);
  return texts.some((text) => {
    const textNumbers = new Set(text.match(NUMBER_PATTERN) || []);
    if (!numbers.every((n) => textNumbers.has(n))) return false;
    const hits = words.filter((word) => text.includes(word)).length;
    return words.length === 0 ? numbers.length > 0 : hits / words.length >= 0.5;
  });
}

/** Notas de un mismo tipo para lo que el usuario pidió y todavía no aparece en el grafo. */
export function uncoveredNotePatches(kind, sentences, graph) {
  const texts = graphTexts(graph);
  return sentences.filter((text) => !isCovered(text, texts)).map((text) => ({ op: 'add_note', note: normalizeNote({ kind, text }) }));
}

/**
 * El modelo puede resumir de más. Toda frase del usuario con una condición, un plazo, una cifra o un problema
 * que no haya quedado en el grafo se conserva como nota literal, para que ningún detalle se pierda en silencio.
 */
export function missingDetailPatches(userMessage, graph) {
  const texts = graphTexts(graph);
  const patches = [];
  for (const sentence of splitSentences(userMessage)) {
    if (isQuestionOrCommand(sentence)) continue;
    const folded = foldText(sentence);
    const kind = KIND_PATTERNS.find(([, pattern]) => pattern.test(folded))?.[0];
    if (!kind || isCovered(sentence, texts)) continue;
    patches.push({ op: 'add_note', note: normalizeNote({ kind, text: sentence }) });
  }
  return patches;
}
