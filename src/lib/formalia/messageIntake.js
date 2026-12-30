import { cleanText, foldText } from './stepDetails.js';

const TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?`;
const DATE = String.raw`\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}`;

// WhatsApp Web y iPhone copian «[6:12 p.m., 23/12/2026] Ana: »; Android exporta «23/12/2026, 6:12 p. m. - Ana: ».
const CHAT_HEADER = new RegExp(
  String.raw`\[\s*(?:${TIME},?\s*${DATE}|${DATE},?\s*${TIME})\s*\]\s*([^:\n\[\]]{1,60}):\s*` +
    String.raw`|(?:^|\n)\s*${DATE},?\s*${TIME}\s*-\s*([^:\n]{1,60}):\s*`,
  'gi'
);

function parseChatLog(text) {
  const headers = [...text.matchAll(CHAT_HEADER)];
  if (headers.length === 0) return null;
  return {
    intro: cleanText(text.slice(0, headers[0].index)),
    messages: headers
      .map((header, i) => ({
        author: cleanText(header[1] || header[2]),
        text: text.slice(header.index + header[0].length, headers[i + 1]?.index ?? text.length).trim()
      }))
      .filter((message) => message.text)
  };
}

// Todo se compara sin tildes ni mayúsculas (foldText).
const ASK =
  '(?:me |nos |la ia |el sistema |la app )?(?:debe|deben|deberia|deberian)\\b' +
  '|(?:hay que |falta |faltan )' +
  '|(?:incluir|agregar|anadir|poner|dejar|mejorar|modificar|cambiar|quitar|corregir|arreglar|mostrar|permitir|decirle|decirles|separar|simplificar|reducir)\\b' +
  '|que (?:diga|muestre|salga|aparezca|permita|se vea)\\b' +
  '|(?:ahora |tampoco |todavia |aun )?no (?:esta|estan|es|se|funciona|funcionan|aparece|aparecen|carga|considera|consideran|deja|permite|muestra)\\b' +
  '|ahora se\\b|demasiad[ao]s?\\b|(?:mas|mayor|menos) [a-z]+';
const SUBJECT = '(?:(?:y|pero|tambien|ademas)\\s+)*(?:en (?:el |la |los |las )?[a-z]+ )?(?:(?:el|la|los|las) (?:[a-z]+ ){1,3})?';
const ASK_AT_START = new RegExp(`^${SUBJECT}(?:${ASK})`);

const APP_WORDS =
  /\b(boton|botones|pantallas?|etiquetas?|navegacion|interfaz|app|aplicacion|pagina|telefono|celular|movil|menu|iconos?|colores|intuitiv[oa]s?|accesibilidad|visualizacion|contrasena|formulario|checks?|imagenes|mapa|buscador|busqueda)\b/;
const CANVAS_WORDS = /\b(pasos?|rol|roles|carril|carriles|subprocesos?|procesos?|flujos?|lienzos?|diagramas?|actividad|actividades)\b/;
const LIST_OPENER = /\b(puntos?|cambios?|mejoras?|observaciones|pedidos|mensajes|comentarios|correcciones)\b.{0,20}:?$/;

const isAsk = (text) => ASK_AT_START.test(foldText(text));
const wordCount = (text) => cleanText(text).split(' ').filter(Boolean).length;

function tidyRequest(text) {
  const clean = cleanText(text)
    .replace(/^(?:(?:y|pero|tambi[eé]n|adem[aá]s)\s+)+/i, '')
    .replace(/[\s.,;:…-]+$/, '');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Un mensaje suele traer varios pedidos separados por comas: se corta donde empieza otro, no en cada coma. */
export function splitRequests(text) {
  const requests = [];
  for (const sentence of String(text || '').split(/[\n;]+|\.(?=\s|$)/)) {
    let current = '';
    for (const part of sentence.split(/,\s*/).filter((p) => p.trim())) {
      if (current && isAsk(part) && isAsk(current) && wordCount(current) >= 4) {
        requests.push(current);
        current = part;
      } else {
        current = current ? `${current}, ${part}` : part;
      }
    }
    if (current) requests.push(current);
  }
  return requests.map(tidyRequest).filter((request) => wordCount(request) >= 3);
}

const mentionsAsk = (text) => String(text).split(/[\n;,]+|\.(?=\s|$)/).some(isAsk);

/**
 * Separa lo que el usuario cuenta de su proceso de los pedidos de mejora sobre una app. Sin esto, un chat pegado
 * acaba convertido en pasos llamados «23/12/2026] Ana: no está intuitivo».
 */
export function readUserMessage(rawText) {
  const text = String(rawText || '').trim();
  const chat = parseChatLog(text);

  if (!chat) {
    const requests = splitRequests(text);
    const asks = requests.filter(isAsk);
    const folded = foldText(text);
    const isRequestList =
      asks.length >= 2 && asks.length / requests.length >= 0.6 && APP_WORDS.test(folded) && !CANVAS_WORDS.test(folded);
    return isRequestList ? { text, narrative: '', requests } : { text, narrative: text, requests: [] };
  }

  const several = new Set(chat.messages.map((m) => m.author)).size > 1;
  const lines = chat.messages.map((m) => (several ? `${m.author}: ${m.text}` : m.text));
  const asking = chat.messages.filter((m) => mentionsAsk(m.text));
  const isFeedback = asking.length / chat.messages.length >= 0.5;
  const intro = isFeedback && LIST_OPENER.test(foldText(chat.intro)) ? '' : chat.intro;
  return {
    text: [chat.intro, ...lines].filter(Boolean).join('\n'),
    narrative: [intro, ...(isFeedback ? [] : chat.messages.map((m) => m.text))].filter(Boolean).join('\n'),
    requests: isFeedback ? chat.messages.flatMap((m) => splitRequests(m.text)) : []
  };
}

/** Texto corto para el historial: un chat pegado entero no sirve como nombre de versión. */
export function summarizeUserMessage(rawText) {
  const { text, requests } = readUserMessage(rawText);
  if (requests.length > 1) return `${requests.length} pedidos de mejora`;
  const clean = cleanText(text);
  if (clean.length <= 160) return clean;
  return `${clean.slice(0, 157).replace(/\s+\S*$/, '')}…`;
}
