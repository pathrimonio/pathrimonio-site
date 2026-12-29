import { PLAN_STATUSES, joinParts } from '../plans/planModel.js';

export const STATUS_FOCUSES = ['general', 'pending', 'changes'];

const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3, alta: 1, media: 2, baja: 3 };
const OPEN_PLAN_STATUSES = ['draft', 'in_review', 'approved', 'in_progress'];
// Sincronizaciones, fichas y trámites del portal: son registro interno, no avances que alguien quiera oír.
const ROUTINE_CHANGE = /^(mcp_|sync|agent_check|development_plan|project_release|update_|review_|submit_|commit$|config$)/;
const MAX_LISTED = 5;

const normalize = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function trimSentence(text, max = 150) {
  const clean = String(text ?? '')
    .replace(/\s*\((?:PR|TASK|PLAN|commit)\b[^)]*\)/gi, '')
    .replace(/^TASK-\w+ · /, '')
    .replace(/^(?:PR #\d+ (?:publicado|unido)|Publicado el PR #\d+)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentence = clean.match(/^.+?[.!?](?=\s|$)/)?.[0] || clean;
  if (sentence.length <= max) return sentence.replace(/[.\s]+$/, '');
  const slice = sentence.slice(0, max);
  const openParen = slice.lastIndexOf('(');
  const cut = openParen > max / 2 && !slice.includes(')', openParen) ? slice.slice(0, openParen).trimEnd() : slice;
  if (cut !== slice) return cut;
  const clause = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(';'));
  if (clause > max / 2) return cut.slice(0, clause);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : max).replace(/[,;:\s]+$/, '')}…`;
}

// Las historias guardan texto libre: «Aprobado por PO» acepta el diseño, no dice que ya esté programado.
export function storyStage(status) {
  const s = normalize(status);
  if (/implementad|aplicad|completad|terminad|\bhech[oa]\b|\bdone\b/.test(s)) return 'done';
  if (/progres|curso/.test(s)) return 'in_progress';
  if (/rechaz|obsolet|cancel|deprec/.test(s)) return 'discarded';
  return 'pending';
}

const byPriority = (a, b) =>
  (PRIORITY_RANK[normalize(a.priority)] ?? 2) - (PRIORITY_RANK[normalize(b.priority)] ?? 2) ||
  String(a.title).localeCompare(String(b.title), 'es', { numeric: true });

const ofProject = (rows, projectId) =>
  Array.isArray(rows)
    ? rows.filter((r) => String(r.project_id ?? r.projectId ?? r.target_id ?? '') === String(projectId))
    : null;

function buildStories(rows) {
  if (!rows) return null;
  const items = rows
    .map((s) => ({ id: s.id, title: trimSentence(s.action || s.title, 120), priority: s.priority || null, stage: storyStage(s.status) }))
    .filter((s) => s.stage !== 'discarded');
  const inStage = (stage) => items.filter((s) => s.stage === stage).sort(byPriority);
  const listed = (stage) => inStage(stage).slice(0, MAX_LISTED).map(({ id, title, priority }) => ({ id, title, priority }));
  return {
    total: items.length,
    done: inStage('done').length,
    in_progress: inStage('in_progress').length,
    pending: inStage('pending').length,
    in_progress_items: listed('in_progress'),
    pending_items: listed('pending')
  };
}

function buildTasks(rows) {
  if (!rows) return null;
  const inStatus = (status) => rows.filter((t) => t.status === status).sort(byPriority);
  return {
    total: rows.filter((t) => t.status !== 'cancelled').length,
    done: inStatus('done').length,
    in_progress: inStatus('in_progress').map((t) => t.title),
    queued: inStatus('queued').map((t) => t.title),
    failed: inStatus('failed').map((t) => t.title)
  };
}

/** Resumen de un solo proyecto a partir de las filas del portal. Una lista `null` significa que no se pudo leer. */
export function buildProjectStatus(project, sources = {}) {
  const rowsOf = (key) => ofProject(sources[key], project.id);
  const interfaces = rowsOf('interfaces');
  const flows = rowsOf('flows');
  const plans = rowsOf('plans');
  const changes = rowsOf('changes');
  const inbox = rowsOf('inbox');
  return {
    project: {
      id: project.id,
      name: project.short_name || project.shortName || project.name,
      declared_status: project.status || null,
      version: project.version || null,
      summary: project.subtitle || project.description || null
    },
    stories: buildStories(rowsOf('stories')),
    tasks: buildTasks(rowsOf('tasks')),
    open_plans: plans
      ? plans.filter((p) => OPEN_PLAN_STATUSES.includes(p.status)).map((p) => ({ title: p.title, status: PLAN_STATUSES[p.status] }))
      : null,
    recent_changes: changes
      ? changes
          .filter((c) => c.summary && !ROUTINE_CHANGE.test(String(c.action_type || '')))
          .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
          .slice(0, MAX_LISTED)
          .map((c) => ({ at: c.created_at, summary: String(c.summary).slice(0, 320) }))
      : null,
    screens: interfaces
      ? { total: interfaces.length, in_review: interfaces.filter((i) => /revision|review/.test(normalize(i.status))).length }
      : null,
    flows: flows ? { total: flows.length, draft: flows.filter((f) => f.status === 'draft').length } : null,
    inbox: inbox
      ? {
          open: inbox.filter((i) => i.status === 'open').length,
          items: inbox.filter((i) => i.status === 'open').slice(0, MAX_LISTED).map((i) => trimSentence(i.title, 110))
        }
      : null,
    unreadable: (sources.unreadable || []).slice()
  };
}

function formatDay(iso, timeZone) {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-PE', { timeZone, day: 'numeric', month: 'short' }).format(date).replace('.', '');
}

function storiesSentence(status) {
  const { stories, project } = status;
  if (!stories?.total) {
    const declared = project.declared_status ? ` figura como «${project.declared_status}» y` : '';
    return stories ? `${project.name}${declared} todavía no tiene historias de usuario registradas.` : `${project.name} figura como «${project.declared_status || 'sin estado'}».`;
  }
  if (!stories.done) {
    const open = [
      stories.in_progress && `${plural(stories.in_progress, 'historia', 'historias')} en curso`,
      stories.pending && plural(stories.pending, 'historia pendiente', 'historias pendientes')
    ].filter(Boolean);
    return `${project.name} figura como «${project.declared_status || 'sin estado'}», con ${joinParts(open)}.`;
  }
  const rest = [
    stories.in_progress && `${stories.in_progress} en curso`,
    stories.pending && plural(stories.pending, 'pendiente', 'pendientes')
  ].filter(Boolean);
  const pct = Math.round((stories.done / stories.total) * 100);
  return `${project.name} tiene ${stories.done} de ${plural(stories.total, 'historia implementada', 'historias implementadas')} (${pct}%)${
    rest.length ? `, con ${joinParts(rest)}` : ''
  }.`;
}

const withRemainder = (titles, max, noun, total = titles.length) => {
  const shown = titles.slice(0, max).map((t) => `«${trimSentence(t, 110)}»`);
  const left = total - shown.length;
  return joinParts([...shown, ...(left > 0 ? [`${left} ${noun(left)} más`] : [])]);
};

const taskNoun = (n) => (n === 1 ? 'tarea' : 'tareas');
const storyNoun = (n) => (n === 1 ? 'historia' : 'historias');

function workLines({ tasks, stories }, max) {
  const lines = [];
  if (tasks?.in_progress?.length) lines.push(`• En curso: ${withRemainder(tasks.in_progress, max, taskNoun)}.`);
  else if (stories?.in_progress) {
    const titles = stories.in_progress_items.map((s) => s.title);
    lines.push(`• En curso: ${withRemainder(titles, max, storyNoun, stories.in_progress)}.`);
  }
  if (tasks?.queued?.length) lines.push(`• Lo que sigue: ${withRemainder(tasks.queued, max, taskNoun)}.`);
  if (tasks?.failed?.length) lines.push(`• Quedó sin terminar: ${withRemainder(tasks.failed, max, taskNoun)}.`);
  return lines;
}

function reviewLine({ screens, inbox }) {
  const parts = [
    screens?.in_review && `${plural(screens.in_review, 'pantalla', 'pantallas')} en revisión`,
    inbox?.open && `${plural(inbox.open, 'mensaje abierto', 'mensajes abiertos')} en el buzón`
  ].filter(Boolean);
  return parts.length ? `• Por revisar: ${joinParts(parts)}.` : null;
}

const changeText = (change, timeZone) => {
  const day = formatDay(change.at, timeZone);
  return `${day ? `${day}: ` : ''}${trimSentence(change.summary)}`;
};

const unreadableLine = ({ unreadable }) => (unreadable.length ? `No pude leer ahora: ${joinParts(unreadable)}.` : null);

/** Redacta el estado para una persona: se usa tal cual cuando el modelo no responde. */
export function describeProjectStatus(status, { focus = 'general', timeZone = 'America/Lima' } = {}) {
  const { stories, inbox, recent_changes: changes, project } = status;
  let head;
  let lines;

  if (focus === 'changes') {
    head = changes?.length ? `Esto es lo último registrado en ${project.name}:` : `No encuentro cambios recientes registrados en ${project.name}.`;
    lines = (changes || []).map((c) => `• ${changeText(c, timeZone)}.`);
  } else if (focus === 'pending') {
    const pendingStories = (stories?.pending_items || []).map((s) => s.title);
    lines = [
      ...workLines(status, 3),
      pendingStories.length
        ? `• Historias pendientes (${stories.pending}): ${withRemainder(
            pendingStories,
            2,
            storyNoun,
            stories.pending
          )}.`
        : null,
      inbox?.items?.length ? `• Buzón: ${withRemainder(inbox.items, 2, (n) => (n === 1 ? 'mensaje' : 'mensajes'))}.` : null
    ];
    head = lines.some(Boolean) ? `Esto es lo que falta en ${project.name}:` : `No veo nada pendiente registrado en ${project.name}.`;
  } else {
    head = storiesSentence(status);
    lines = [
      ...workLines(status, 1),
      changes?.length ? `• Último cambio, ${changeText(changes[0], timeZone)}.` : null,
      reviewLine(status)
    ];
  }

  const body = lines.filter(Boolean);
  return [head, body.length ? body.join('\n') : null, unreadableLine(status)].filter(Boolean).join('\n\n').replace(/\.{2,}/g, '.').replace(/…\./g, '…');
}

export function describePortfolio(statuses) {
  const lines = statuses.map((status) => {
    const { stories, tasks, project } = status;
    const parts = [
      stories?.total ? `${stories.done} de ${stories.total} historias implementadas` : `«${project.declared_status || 'sin estado'}»`,
      tasks?.in_progress?.length && `${plural(tasks.in_progress.length, 'tarea', 'tareas')} en curso`,
      tasks?.queued?.length && `${tasks.queued.length} en cola`
    ].filter(Boolean);
    return `• ${project.name}: ${parts.join(', ')}.`;
  });
  return `No hay un proyecto elegido. Así van ${statuses.length === 1 ? 'el que tienes' : `los ${statuses.length} que tienes`}:\n\n${lines.join('\n')}\n\n¿De cuál quieres el detalle?`;
}

function projectAliases(project) {
  const names = [project.id, project.short_name, project.shortName, project.name, String(project.name || '').split(/\s+[—(-]/)[0]];
  return [...new Set(names.map(normalize).filter((n) => n.length >= 3))];
}

/** Proyecto que el texto nombra. Compara palabras completas: «smatad» no es «smat». */
export function findProjectInText(projects = [], text = '') {
  const haystack = ` ${normalize(text)} `;
  let best = null;
  for (const project of projects) {
    for (const alias of projectAliases(project)) {
      if (haystack.includes(` ${alias} `) && (!best || alias.length > best.alias.length)) best = { project, alias };
    }
  }
  return best?.project || null;
}

// Sin tilde, «que» también une frases («el botón que falta»): solo cuenta cuando abre la pregunta.
const WHAT = String.raw`(?:\bqué|(?:^|[¿?,.;:]\s*|\by\s+|\bdime\s+|\bsaber\s+)que)\s+`;
const PENDING_QUESTION = new RegExp(
  [
    `${WHAT}(?:nos\\s+|me\\s+)?(?:falta|queda|sigue|viene|hay\\s+(?:pendiente|por\\s+hacer))`,
    String.raw`\b(?:lo|los|las|tareas?|historias?)\s+pendientes?\b|\bpendientes\s+(?:del|de)\b`,
    String.raw`\btareas\s+(?:para|de)\s+(?:los\s+)?agentes?\b|\bpr[oó]ximos\s+pasos\b|^[¿\s]*y\s+las\s+tareas\b`
  ].join('|'),
  'i'
);
const CHANGES_QUESTION = new RegExp(
  [
    String.raw`(?:^|[^\p{L}])(?:[uú]ltim[oa]s?|recientes?)\s+(?:cambios?|avances?|publicaci[oó]n|publicaciones)\b|\bcambios?\s+recientes?\b|\bnovedades\b`,
    `${WHAT}(?:se\\s+(?:hizo|ha\\s+hecho|public[oó])|hay\\s+de\\s+nuevo|cambi[oó]|avances?)`
  ].join('|'),
  'iu'
);
// «cómo va a funcionar» pregunta por un diseño, no por el estado.
const GENERAL_QUESTION = new RegExp(
  [
    String.raw`\bc[oó]mo\s+(?:va|van|vamos|anda|avanza|marcha|sigue)\b(?!\s+a\b)`,
    String.raw`\bc[oó]mo\s+est[aá]\s+(?:el|mi|este|nuestro)\s+(?:proyecto|desarrollo|software|avance)\b`,
    String.raw`\bqu[eé]\s+tal\s+(?:va|el\s+proyecto)\b`,
    String.raw`\ben\s+qu[eé]\s+(?:va|vamos|estamos|estado|quedamos|qued[oó])(?![a-z])`,
    String.raw`\b(?:estado|resumen|avances?|progreso|situaci[oó]n)\s+(?:actual\s+)?(?:del|de\s+(?:este|mi|nuestro))\s+(?:proyecto|desarrollo|software)\b`,
    String.raw`\b(?:cu[eé]ntame|h[aá]blame|inf[oó]rmame)\b.*\b(?:proyecto|desarrollo)\b`
  ].join('|'),
  'i'
);

/** Enfoque de una pregunta por el estado del proyecto, o null si el mensaje pide otra cosa. */
export function parseStatusQuestion(text = '') {
  if (PENDING_QUESTION.test(text)) return 'pending';
  if (CHANGES_QUESTION.test(text)) return 'changes';
  return GENERAL_QUESTION.test(text) ? 'general' : null;
}
