const LABELED_LINE = /^([^:.\n]{3,28}): (.+)$/;
const LIST_LABELS = new Set(['Sistemas', 'Datos', 'Documentos', 'Reglas', 'Excepciones', 'Notas', 'Entidades', 'Integraciones']);
const PLURALS = { Requisito: 'Requisitos', Nota: 'Notas', Detalle: 'Detalles' };

// Texto de relleno que escribe la importación cuando el lienzo no dice para qué sirve el proceso.
const FILLER = /^(Proceso (de .+ )?mapeado en Formalia\.|Implementa el proceso «.+» mapeado en Formalia\.)$/;

/**
 * Los textos de un proceso se guardan como líneas «Etiqueta: valor». Aquí se separan para mostrarlas como datos,
 * juntando las que repiten etiqueta (cada requisito ocupa su propia línea).
 */
export function parseFlowText(text) {
  const plain = [];
  const groups = new Map();
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line || FILLER.test(line)) continue;
    const match = LABELED_LINE.exec(line);
    if (!match) {
      plain.push(line);
      continue;
    }
    const [, label, value] = match;
    const values = LIST_LABELS.has(label) ? value.replace(/\.$/, '').split(label === 'Entidades' || label === 'Integraciones' ? ', ' : ' · ') : [value];
    groups.set(label, [...(groups.get(label) || []), ...values]);
  }
  return {
    plain,
    fields: [...groups].map(([label, values]) => ({ label: values.length > 1 ? PLURALS[label] || label : label, values }))
  };
}
