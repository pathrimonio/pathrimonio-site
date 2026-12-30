const ASKS_FOR_RISK =
  /(qu[eé]\s+(pasa(r[ií]a)?|riesgos?|impactos?|afecta)|riesgos?\s+(de|al|si|que)\b|impacto\s+(de|al|si)\b|eval[uú]a(r|me)?\s+(el\s+)?(riesgo|impacto|cambio)|analiza(r)?\s+(el\s+)?(riesgo|impacto))/i;

const VERBS = [
  ['drop', /(elimin|borr|quit|retir|\bdrop\b|suprim)/i],
  ['rename', /(renombr|cambi\w*\s+(el\s+)?nombre)/i],
  ['type', /(cambi\w*\s+(el\s+)?tipo|convert\w*\s+a\s+)/i],
  ['permissions', /(permis|privilegi|nivel\s+de\s+acceso)/i]
];

const OBJECTS = [
  ['column', /\b(columna|campo|atributo)s?\b/i],
  ['table', /\b(tabla|entidad)s?\b/i],
  ['actor', /\b(rol|roles|actor|actores|perfil)\b/i],
  ['interface', /\b(interfaz|interfaces|pantallas?|vistas?)\b/i],
  ['rule', /\b(regla)s?\b/i],
  ['flow', /\b(proceso|flujo)s?\b/i],
  ['story', /\b(historia)s?\b/i]
];

const CHANGE_BY_VERB_OBJECT = {
  'drop:column': 'data.drop_column',
  'drop:table': 'data.drop_table',
  'drop:actor': 'actor.delete',
  'drop:interface': 'interface.delete',
  'drop:rule': 'rule.delete',
  'drop:flow': 'flow.delete',
  'drop:story': 'story.delete',
  'rename:column': 'data.rename',
  'rename:table': 'data.rename',
  'rename:actor': 'actor.rename',
  'type:column': 'data.change_type',
  'permissions:actor': 'actor.permissions'
};

const QUOTED = /[«"“']([^»"”']{2,80})[»"”']/;
const DOTTED = /\b([a-z_][\w]*\.[a-z_][\w]*)\b/i;
const ARTICLES = /^(el|la|los|las|un|una|de|del|al)\s+/i;

function nameAfter(text, pattern) {
  const match = text.match(pattern);
  if (!match) return null;
  let rest = text.slice(match.index + match[0].length).trim();
  while (ARTICLES.test(rest)) rest = rest.replace(ARTICLES, '');
  rest = rest.split(/[?¿!,.;]|\s+(en|del|de la|para|y|que|si)\s+/i)[0].trim();
  return rest ? rest.split(/\s+/).slice(0, 4).join(' ') : null;
}

const IMPERATIVE_START = /^(?:pathcom,?\s*)?(?:por\s+favor\s+)?(elimina|borra|quita|retira|renombra|cambia|suprime)\b/i;
// Lotes y limpiezas ("elimina las tablas duplicadas") ya tienen su herramienta con plan de migración.
const BULK_WORDS = /(redundan|duplicad|repetid|sobrant|todas?\s+las|todos\s+los|obsolet)/i;

/**
 * Traduce "¿qué riesgos tiene borrar la columna email de clientes?" a argumentos de assess_change.
 * Con `imperative`, también órdenes directas sobre una entidad concreta ("elimina el rol Cajero").
 */
export function parseChangeProposalText(text, { projectId = null, imperative = false } = {}) {
  const raw = String(text || '').trim();
  const asksForRisk = ASKS_FOR_RISK.test(raw);
  if (!asksForRisk && !(imperative && IMPERATIVE_START.test(raw) && !BULK_WORDS.test(raw))) return null;

  const verb = VERBS.find(([, re]) => re.test(raw))?.[0] || null;
  const object = OBJECTS.find(([, re]) => re.test(raw))?.[0] || (DOTTED.test(raw) ? 'column' : null);
  const changeType = (verb && object && CHANGE_BY_VERB_OBJECT[`${verb}:${object}`]) || 'other';
  if (!asksForRisk && changeType === 'other') return null;

  const args = { change_type: changeType, description: raw, project_id: projectId };
  const quoted = raw.match(QUOTED)?.[1]?.trim();
  const dotted = raw.match(DOTTED)?.[1];
  const columnOfTable = raw.match(/(?:columna|campo|atributo)\s+[«"']?(\w+)[»"']?\s+(?:de|en)\s+(?:la\s+)?(?:tabla\s+)?[«"']?([\w.]+)/i);

  if (object === 'column') {
    if (columnOfTable) {
      args.attribute = columnOfTable[1];
      args.table_name = columnOfTable[2];
    } else if (dotted) {
      [args.table_name, args.attribute] = dotted.split('.');
    }
    args.target = args.table_name && args.attribute ? `${args.table_name}.${args.attribute}` : quoted || nameAfter(raw, OBJECTS[0][1]);
  } else if (object) {
    const pattern = OBJECTS.find(([id]) => id === object)[1];
    args.target = quoted || nameAfter(raw, pattern);
    if (object === 'table') args.table_name = args.target;
  } else if (quoted) {
    args.target = quoted;
  }
  return args;
}

export function parseRiskConfirmation(text) {
  const raw = String(text || '').trim();
  if (raw.length > 60) return null;
  const decisionId = raw.match(/\bDEC-[A-Z0-9]+\b/i)?.[0]?.toUpperCase() || null;
  const body = raw.replace(/\bDEC-[A-Z0-9]+\b/i, '').trim();
  if (/^(no[,\s]+)?(cancela(r|lo)?|descarta(r|lo)?|no\s+lo\s+apliques|mejor\s+no|anula(r|lo)?)\b/i.test(body)) {
    return { operation: 'cancel_change', decisionId };
  }
  if (/^(s[ií][,\s]+)?(lo\s+)?confirmo\s+(todos?|todas|ambos|ambas|(los|las)\s+(dos|tres))(\s+los\s+cambios)?[\s.!]*$/i.test(body)) {
    return { operation: 'confirm_change', decisionId, all: !decisionId };
  }
  if (/^(s[ií][,\s]+)?(confirmo|confirmado|confirmar|lo\s+confirmo|confirma(lo)?|adelante|procede|apl[ií]ca(lo)?|hazlo)\b[\s.!]*(el\s+cambio)?[\s.!]*$/i.test(body)) {
    return { operation: 'confirm_change', decisionId };
  }
  return null;
}
