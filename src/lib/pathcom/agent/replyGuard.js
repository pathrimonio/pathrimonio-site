import { appliedOperations, isAppliedChange } from '../workspaceChanges.js';

export const SYSTEM_NOTICE = 'Aviso del sistema:';

// Frases con que el modelo da por hecho un cambio («He eliminado…», «ha sido procesada», «He consolidado…»).
const APPLIED_VERBS =
  'eliminad|borrad|retirad|movid|trasladad|migrad|depurad|aplicad|actualizad|cread|registrad|vinculad|enlazad|limpiad|guardad|corregid|consolidad|reorganizad|agrupad|integrad|unificad|fusionad|renombrad|reasignad|procesad|ejecutad|completad|marcad';
const CLAIMS_APPLIED_CHANGE = new RegExp(
  [
    `\\b(he|hemos)\\s+(${APPLIED_VERBS.replace(/d(?=\||$)/g, 'do')})\\b`,
    `\\b(he|hemos)\\s+iniciado\\s+la\\s+(reorganizaci|consolidaci|agrupaci|migraci)`,
    `\\b(he|hemos)\\s+procedido\\s+(a|con)\\s+(la\\s+)?(${APPLIED_VERBS.replace(/[aio]d(?=\||$)/g, '')})\\w*`,
    `\\b(ha|han)\\s+(quedado|sido)\\s+(\\w+\\s+)?(${APPLIED_VERBS})\\w*`,
    `\\b(ahora|ya)\\s+(cuelgan|dependen|quedan|est[aá]n)\\s+(vinculad|agrupad|integrad|como subproceso)`
  ].join('|'),
  'i'
);
const REFERS_TO_THE_PAST = /\b(antes|anterior(es|mente)?|previamente|hace\s+un\s+momento|en\s+su\s+momento)\b/i;

// Un cambio real no respalda cualquier afirmación: registrar un rol no prueba que se haya vinculado o retirado algo.
const CLAIM_SUPPORT = [
  [/(elimin|borr|retir|depur|limpi|marc)/i, ['delete_flow', 'move_flow', 'cleanup_redundant_tables', 'merge_duplicate_actors', 'forget_memory', 'create_flow', 'reassign_role']],
  [/(unific|consolid|fusion|agrup)/i, ['merge_duplicate_actors', 'group_subprocesses', 'cleanup_redundant_tables']],
  [/(vincul|enlaz|reasign)/i, ['bind_data_to_interface', 'apply_data_model_fix', 'group_subprocesses', 'create_flow', 'reassign_role', 'merge_duplicate_actors', 'cleanup_redundant_tables', 'move_flow']]
];

// El modelo a veces imita la confirmación del control de riesgo sin que ninguna herramienta la haya pedido.
const ASKS_FOR_CONFIRMATION = new RegExp(
  [
    `\\b(responde|responda|dime|di|escribe|escr[ií]beme|env[ií]a|contesta)\\b[^.\\n]{0,25}?["«“']?\\s*confirmo`,
    `pendientes?\\s+de\\s+(tu\\s+)?confirmaci[oó]n`,
    `(espero|esperando|necesito|a\\s+la\\s+espera\\s+de)\\s+(tu|su)\\s+confirmaci[oó]n`,
    `¿\\s*(me\\s+)?confirmas\\s*(\\?|que\\s+(proced|lo\\b|los\\b|la\\b|las\\b|apli|ejecut|elimin|borr|muev|unifi|registr|cambi|actuali)|(el|la|los|las|este|esta|estos|estas)\\s+(cambio|ejecuci|unificaci|limpieza|eliminaci|saneamiento|operaci|acci))`,
    `\\b(he|hemos)\\s+(preparado|dejado\\s+(listo|preparado))\\s+(el|los|la|las|este|estos|tu|tus)\\s+(cambio|limpieza|unificaci|eliminaci|ejecuci)`
  ].join('|'),
  'i'
);
const DENIES_PENDING = /\b(no\s+(hay|tienes|tengo|existen?|qued|dej)|ning[uú]n)/i;

const plain = (text) => text.replace(/[*`]/g, '');
const splitSentences = (line) => line.split(/(?<=[.!?][*»"”)]*)\s+/);

function dropSentences(text, shouldDrop) {
  return text
    .split('\n')
    .map((line) => {
      const sentences = splitSentences(line);
      const kept = sentences.filter((s) => !shouldDrop(plain(s)));
      if (kept.length === sentences.length) return line;
      const rest = kept.join(' ');
      return /\p{L}/u.test(rest) ? rest : null;
    })
    .filter((line) => line !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const someSentence = (text, test) => text.split('\n').some((line) => splitSentences(line).some((s) => test(plain(s))));

function unsupportedClaimTest(toolExecutions) {
  // «Ya estaba aplicado» respalda la afirmación: el estado pedido existe y quedó verificado al releer.
  if (toolExecutions.some((t) => t.ok && t.data?.already_applied)) return () => false;
  const applied = new Set(toolExecutions.flatMap(appliedOperations));
  return (sentence) => {
    const claim = CLAIMS_APPLIED_CHANGE.exec(sentence)?.[0];
    if (!claim || REFERS_TO_THE_PAST.test(sentence)) return false;
    if (!applied.size) return true;
    const support = CLAIM_SUPPORT.find(([verb]) => verb.test(claim));
    return Boolean(support) && !support[1].some((operation) => applied.has(operation));
  };
}

const asksForConfirmation = (sentence) => ASKS_FOR_CONFIRMATION.test(sentence) && !DENIES_PENDING.test(sentence);

const knowsPending = (toolExecutions) =>
  toolExecutions.some(
    (t) => t.pending_confirmation || t.code === 'AMBIGUOUS_DECISION' || (t.data?.decisions || []).some((d) => d.status === 'pending_confirmation')
  );

/** Qué contradice la respuesta: un cambio que nadie aplicó o un «confirmo» que no confirmaría nada. */
export function findReplyProblem(text, toolExecutions = [], pendingDecisions = []) {
  const body = String(text || '');
  if (someSentence(body, unsupportedClaimTest(toolExecutions))) return 'claims_unapplied';
  if (!knowsPending(toolExecutions) && !pendingDecisions.length && someSentence(body, asksForConfirmation)) return 'asks_confirmation';
  return null;
}

const CORRECTIONS = {
  asks_confirmation:
    'Tu respuesta pide una confirmación o da por preparado un cambio, pero ninguna herramienta dejó nada pendiente: si la persona responde «confirmo», no pasará nada. ' +
    'Si la persona ya pidió ese cambio, llama ahora a la herramienta que lo prepara (por ejemplo merge_duplicate_actors, reassign_role, delete_flow, move_flow o group_subprocesses). ' +
    'Si no lo ha pedido, pregúntale si quiere que lo prepares. Si no tienes herramienta para hacerlo, dilo con claridad y explica dónde hacerlo en el portal.',
  claims_unapplied:
    'Tu respuesta afirma un cambio que ninguna herramienta de este turno aplicó. ' +
    'Si la persona lo pidió, llama ahora a la herramienta que lo hace. Si solo preguntó algo, responde su pregunta sin afirmar cambios. ' +
    'Si te refieres a algo de un turno anterior, dilo así («antes se registró…»).'
};

export const buildCorrectionMessage = (problem) =>
  `(Control automático del portal, no es un mensaje de la persona) ${CORRECTIONS[problem]} Responde de nuevo a su último mensaje, sin mencionar este control.`;

const describeDecision = (d) => `${d.id} (${d.change_label} «${d.target_label || ''}»)`;

/** Última barrera si el modelo insiste: la respuesta nunca se muestra contradiciéndose. */
export function guardUnappliedClaims(text, toolExecutions = [], pendingDecisions = []) {
  const isUnsupported = unsupportedClaimTest(toolExecutions);
  const pending = toolExecutions.some((t) => t.pending_confirmation);

  if (someSentence(text, isUnsupported)) {
    const applied = toolExecutions.filter(isAppliedChange);
    if (!applied.length) {
      const failures = toolExecutions.filter((t) => !t.ok && t.error).map((t) => `• ${t.error}`);
      return [
        `${SYSTEM_NOTICE} en este turno no se aplicó ningún cambio en el portal. Descarté la respuesta del asistente porque afirmaba un cambio que ninguna herramienta ejecutó.`,
        pending ? 'El cambio sigue esperando tu confirmación.' : 'Vuelve a pedirlo para que se ejecute con la herramienta correspondiente.',
        ...failures
      ].join('\n');
    }
    const rest = guardUnappliedClaims(dropSentences(text, isUnsupported), toolExecutions, pendingDecisions);
    const done = applied.map((t) => `• ${t.summary}`).join('\n');
    return [rest, `${SYSTEM_NOTICE} quité de la respuesta lo que ninguna herramienta hizo. Lo que sí se aplicó:\n${done}`].filter(Boolean).join('\n\n');
  }

  if (!knowsPending(toolExecutions) && someSentence(text, asksForConfirmation)) {
    if (pendingDecisions.length) {
      const unnamed = pendingDecisions.filter((d) => !text.includes(d.id));
      return unnamed.length ? `${text}\n\n${SYSTEM_NOTICE} esperando tu confirmación está ${unnamed.map(describeDecision).join('; ')}.` : text;
    }
    return [dropSentences(text, asksForConfirmation), `${SYSTEM_NOTICE} esto es solo una propuesta; todavía no preparé ningún cambio. Dime qué quieres que haga y lo dejo listo para confirmar.`]
      .filter(Boolean)
      .join('\n\n');
  }
  return text;
}

/** Los avisos son para la persona: si vuelven al modelo como historial, los copia en su siguiente respuesta. */
export function stripSystemNotices(text) {
  const kept = String(text || '')
    .split(/\n{2,}/)
    .filter((block) => !block.trimStart().startsWith(SYSTEM_NOTICE))
    .join('\n\n')
    .trim();
  return kept || '(El portal descartó esa respuesta: no se aplicó ningún cambio.)';
}
