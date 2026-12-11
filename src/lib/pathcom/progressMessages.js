// El chat no recibe eventos parciales del servidor: el avance se estima por tiempo transcurrido y por lo que
// pidió el usuario, así que los textos describen lo probable sin afirmar resultados.
export const PROGRESS_STAGES = [
  {
    id: 'received',
    untilMs: 1800,
    messages: ['Mensaje recibido.', 'Recibido, ya lo estoy leyendo.', 'Entendido, empiezo a trabajar.']
  },
  {
    id: 'thinking',
    untilMs: 7000,
    messages: [
      'Analizando lo que me pides…',
      'Pensando cómo resolverlo…',
      'Revisando el contexto del proyecto…',
      'Consultando lo que recuerdo de este proyecto…'
    ]
  },
  {
    id: 'working',
    untilMs: 22000,
    messages: ['Trabajando en tu pedido…', 'Cruzando datos del portal…', 'Preparando la respuesta…']
  },
  {
    id: 'long',
    untilMs: Infinity,
    messages: [
      'Está tomando más de lo normal; sigo trabajando.',
      'Es un pedido grande: sigo en ello.',
      'Ordenando el resultado, ya casi…'
    ]
  }
];

const TOPIC_MESSAGES = [
  [/\b(flujos?|procesos?|reglas?)\b/, ['Revisando los procesos y flujos del proyecto…', 'Armando los pasos y decisiones del flujo…', 'Enlazando roles, pantallas y tablas…']],
  [/(c[oó]digo|repositorio|\brepo\b|archivos?)/, ['Leyendo el código del repositorio…', 'Buscando en los archivos del proyecto…']],
  [/(tablas?|modelo\s+de\s+datos|entidades|esquema)/, ['Revisando el modelo de datos…', 'Comparando tablas y relaciones…']],
  [/\broles?\b/, ['Revisando los roles del proyecto…']],
  [/(registr|avance|anota)/, ['Preparando el registro de tu avance…']],
  [/(formalia|lienzo|diagrama)/, ['Consultando los lienzos y diagramas…']],
  [/(riesgo|elimin|borra|quita|cambia)/, ['Evaluando el riesgo del cambio…', 'Revisando qué partes se verían afectadas…']],
  [/(interfaz|interfaces|pantallas?|vistas?)/, ['Revisando las pantallas del proyecto…']]
];

/** Mensajes por etapa para un pedido concreto: los del tema se suman a la etapa de trabajo. */
export function buildProgressPlan(prompt = '') {
  const lower = String(prompt || '').toLowerCase();
  const topical = TOPIC_MESSAGES.filter(([pattern]) => pattern.test(lower)).flatMap(([, messages]) => messages);
  return PROGRESS_STAGES.map((stage) =>
    stage.id === 'working' && topical.length ? { ...stage, messages: [...topical, ...stage.messages] } : stage
  );
}

export function stageAt(plan, elapsedMs) {
  return plan.find((stage) => elapsedMs < stage.untilMs) || plan[plan.length - 1];
}

/** Elige un mensaje al azar de la etapa actual sin repetir el que ya se muestra. */
export function pickProgressMessage(plan, elapsedMs, previous = null, random = Math.random) {
  const options = stageAt(plan, elapsedMs).messages;
  const fresh = options.length > 1 ? options.filter((m) => m !== previous) : options;
  return fresh[Math.floor(random() * fresh.length) % fresh.length];
}
