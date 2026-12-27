export const NARRATION_STORAGE_KEY = 'pathcom_narration_v1';
export const DEFAULT_NARRATION_SETTINGS = { autoplay: false, voiceURI: null, rate: 1 };
export const NARRATION_RATES = [0.85, 1, 1.15, 1.3];

// Chrome corta en silencio los enunciados de más de ~15 s: se narra por frases.
const MAX_CHUNK_CHARS = 220;
const MAX_NARRATED_CHARS = 2400;

const SPOKEN_SYMBOLS = [
  [/→/g, ', '],
  [/·/g, ', '],
  [/\s*\/\s*100\b/g, ' sobre 100'],
  [/%/g, ' por ciento'],
  [/«|»|"|“|”/g, ''],
  [/\[([^\]]+)\]\(([^)]+)\)/g, '$1'],
  [/https?:\/\/\S+/g, 'enlace'],
  // Un nombre técnico como agent_tasks se lee como dos palabras, no pegado.
  [/(?<=[\p{L}\p{N}])_+(?=[\p{L}\p{N}])/gu, ' '],
  [/[*_`#>|]+/g, ''],
  [/^\s*[-•]\s*/gm, ''],
  [/\[(Crítico|Alto|Medio|Bajo)\]/gi, 'Riesgo $1:'],
  [/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '']
];

/** Texto de una respuesta listo para la voz: sin markdown, símbolos ni emojis, y con un tope razonable. */
export function toSpeechText(text, maxChars = MAX_NARRATED_CHARS) {
  let out = String(text || '');
  for (const [pattern, replacement] of SPOKEN_SYMBOLS) out = out.replace(pattern, replacement);
  out = out
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (/[.!?:;]$/.test(line) ? line : `${line}.`))
    .join(' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/([,.;:]){2,}/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (out.length > maxChars) {
    const cut = out.slice(0, maxChars);
    out = `${cut.slice(0, Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(' ')))}. El resto está en pantalla.`;
  }
  return out;
}

export function splitForSpeech(text, maxChars = MAX_CHUNK_CHARS) {
  const sentences = String(text || '').match(/[^.!?;:]+[.!?;:]*\s*/g) || [];
  const chunks = [];
  let current = '';
  const pushWords = (sentence) => {
    for (const word of sentence.split(/\s+/).filter(Boolean)) {
      if ((current + ' ' + word).trim().length > maxChars && current) {
        chunks.push(current.trim());
        current = word;
      } else {
        current = `${current} ${word}`.trim();
      }
    }
  };
  for (const sentence of sentences) {
    const joined = current && !/\s$/.test(current) ? `${current} ${sentence}` : current + sentence;
    if (joined.trim().length <= maxChars) current = joined;
    else {
      if (current.trim()) chunks.push(current.trim());
      current = '';
      if (sentence.length > maxChars) pushWords(sentence);
      else current = sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

const PREFERRED_LOCALES = ['es-PE', 'es-419', 'es-MX', 'es-US', 'es-CO', 'es-AR', 'es-CL', 'es-ES'];

const voiceScore = (voice) => {
  const lang = String(voice.lang || '').replace('_', '-');
  const localeRank = PREFERRED_LOCALES.indexOf(lang);
  const natural = /natural|neural|online|google/i.test(voice.name) ? 0 : 10;
  return (localeRank === -1 ? PREFERRED_LOCALES.length : localeRank) + natural;
};

export const isSpanishVoice = (voice) => /^es([-_]|$)/i.test(String(voice?.lang || ''));

/** La voz guardada si sigue instalada; si no, la mejor voz en español disponible. */
export function pickVoice(voices = [], preferredURI = null) {
  const saved = preferredURI && voices.find((v) => v.voiceURI === preferredURI);
  if (saved) return saved;
  const spanish = voices.filter(isSpanishVoice);
  return spanish.sort((a, b) => voiceScore(a) - voiceScore(b))[0] || null;
}

export function readNarrationSettings(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem(NARRATION_STORAGE_KEY) || '{}');
    return {
      ...DEFAULT_NARRATION_SETTINGS,
      ...parsed,
      rate: NARRATION_RATES.includes(parsed.rate) ? parsed.rate : DEFAULT_NARRATION_SETTINGS.rate
    };
  } catch {
    return { ...DEFAULT_NARRATION_SETTINGS };
  }
}

export function writeNarrationSettings(settings, storage = globalThis.localStorage) {
  try {
    storage?.setItem(NARRATION_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento la preferencia dura solo esta visita.
  }
}
