// Nivel comprobado de tareas y planes a partir de lo leído de GitHub. No toca el estado declarado.
import { toFact } from '../repository/facts.js';
import { STALE_AFTER_DAYS, VERIFIED_LEVELS, VERIFIED_LEVEL_IDS, verifiedLevel } from './verifiedLevel.js';

export const NOT_SUBMITTED_LABEL = 'Entregada sin subir';
const DAY_MS = 24 * 60 * 60 * 1000;
const CHANGE_TYPES = ['pull_request_opened', 'merge', 'revert'];

const rank = (level) => VERIFIED_LEVEL_IDS.indexOf(level);
const short = (sha) => String(sha).slice(0, 7);
const time = (value) => Date.parse(value) || 0;
const newest = (events) => events.reduce((last, event) => (!last || time(event.occurred_at) >= time(last.occurred_at) ? event : last), null);

export function safeUrl(url) {
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

export function scopeOf(projectId, data) {
  const repositories = data.repositories.filter((repository) => String(repository.project_id) === String(projectId));
  const byId = new Map(repositories.map((repository) => [repository.id, repository]));
  return { repositories, byId, events: data.events.filter((event) => byId.has(event.repository_id)) };
}

export const isRecent = (repository, now) => now - Date.parse(repository.last_signal_at) <= STALE_AFTER_DAYS * DAY_MS;

/** Suma a los cambios las reversiones que los alcanzan y las señales de sus repositorios. */
function withRelated(scope, changes) {
  const ids = new Set(changes.map((event) => event.id));
  const merges = changes.filter((event) => event.type === 'merge');
  const reverts = scope.events.filter(
    (event) =>
      event.type === 'revert' &&
      !ids.has(event.id) &&
      merges.some((merge) => merge.repository_id === event.repository_id && event.commits.includes(merge.commits[0]))
  );
  const repositories = new Set(changes.map((event) => event.repository_id));
  const signals = scope.events.filter((event) => ['ci', 'deployment'].includes(event.type) && repositories.has(event.repository_id));
  return [...changes, ...reverts, ...signals];
}

export function evidenceOf(scope, events, links) {
  const name = (event) => scope.byId.get(event.repository_id).github_full_name;
  const item = (event, text) => {
    const link = event.type === 'merge' ? links.get(event.id) : null;
    return {
      id: event.id,
      key: `${event.type}-${event.id}`,
      text,
      repository: name(event),
      at: event.occurred_at,
      href: safeUrl(event.url),
      link: link ? { id: link.id, by: link.linked_by_name || 'el equipo', at: link.linked_at } : null
    };
  };

  const merges = events.filter((event) => event.type === 'merge');
  const covering = (type, merge, extra = () => true) =>
    newest(
      events.filter(
        (event) =>
          event.type === type && event.repository_id === merge.repository_id && event.commits.includes(merge.commits[0]) && extra(event)
      )
    );
  const signals = new Map();
  for (const merge of merges) {
    const ci = covering('ci', merge);
    if (ci) signals.set(ci.id, item(ci, ci.result === 'success' ? 'Ejecución de CI correcta' : 'Ejecución de CI con fallos'));
    const live = newest(
      events.filter((event) => event.type === 'deployment' && event.repository_id === merge.repository_id && event.environment === 'production' && event.result === 'success')
    );
    if (live?.commits.includes(merge.commits[0])) signals.set(live.id, item(live, 'Publicación en producción'));
  }

  const changes = events
    .filter((event) => CHANGE_TYPES.includes(event.type))
    .sort((a, b) => time(a.occurred_at) - time(b.occurred_at))
    .map((event) => {
      if (event.type === 'revert') return item(event, `Reversión del commit ${short(event.commits[0])}`);
      if (event.type === 'pull_request_opened') return item(event, `PR #${event.pr_number} abierto`);
      return item(event, event.pr_number ? `PR #${event.pr_number} fusionado` : `Commit ${short(event.commits[0])} en la rama principal`);
    });
  return [...changes, ...signals.values()];
}

function levelOf(scope, events, confirmation, now) {
  const merged = new Set(events.filter((event) => event.type === 'merge').map((event) => event.repository_id));
  const deploys = !merged.size || [...merged].some((id) => scope.byId.get(id).deploys);
  const facts = events.map((event) => toFact(event, scope.byId.get(event.repository_id).github_full_name));
  if (confirmation) facts.push(confirmation);
  const lastSignals = Object.fromEntries(scope.repositories.map((repo) => [repo.github_full_name, repo.last_signal_at]));
  return verifiedLevel(facts, { deploys, lastSignals, now });
}

/** Por qué no hay ningún cambio que mirar. No es lo mismo que comprobar que no existe. */
export function withoutEvidence(scope, now) {
  const active = scope.repositories.filter((repository) => repository.active);
  if (!active.length) return 'El proyecto no tiene un repositorio registrado, así que no hay dónde comprobarlo.';
  const silent = active.filter((repository) => !isRecent(repository, now));
  if (silent.length) {
    return `Sin señales recientes de ${silent.map((repository) => repository.github_full_name).join(', ')}: no se puede asegurar que falte.`;
  }
  return '';
}

const reviewOf = (task) => {
  const review = task.result_details?.review;
  return task.status === 'done' && review?.verdict === 'approved' ? review : null;
};

/** Los cambios que citan la tarea o le enlazó una persona, con las reversiones y señales que los acompañan. */
export function changesOfTask(task, data) {
  const scope = scopeOf(task.project_id, data);
  const links = new Map(
    data.links.filter((link) => link.task_id === task.id && !link.removed_at).map((link) => [link.event_id, link])
  );
  const changes = scope.events.filter(
    (event) => (CHANGE_TYPES.includes(event.type) && event.task_ids.includes(task.id)) || (event.type === 'merge' && links.has(event.id))
  );
  return { scope, links, changes, events: withRelated(scope, changes) };
}

export function changesOfPlan(plan, data) {
  const scope = scopeOf(plan.project_id, data);
  const changes = scope.events.filter((event) => CHANGE_TYPES.includes(event.type) && event.plan_ids.includes(plan.id));
  return { scope, links: new Map(), changes, events: withRelated(scope, changes) };
}

/** Devuelve null mientras no haya datos de GitHub: no saber no es «Sin prueba». */
export function taskVerification(task, data, { now = Date.now() } = {}) {
  if (data?.status !== 'ready') return null;
  const { scope, links, changes, events } = changesOfTask(task, data);
  const review = reviewOf(task);
  // La confirmación sale de la revisión de una persona; lo que informa el agente no entra en el cálculo.
  const confirmation = review ? { type: 'confirmation', source: 'person', at: review.at } : null;
  const result = levelOf(scope, events, confirmation, now);

  let { label, reason } = result;
  let notSubmitted = false;
  if (!changes.length) {
    const blind = withoutEvidence(scope, now);
    const files = task.result_files?.length || 0;
    if (blind) reason = blind;
    else if (task.status === 'done' && files) {
      notSubmitted = true;
      label = NOT_SUBMITTED_LABEL;
      reason = `Declara ${files === 1 ? '1 archivo' : `${files} archivos`} y GitHub no tiene ningún cambio que la cite. Puede estar sin subir, o haberse subido sin citar ${task.id}: si es así, enlázalo a mano.`;
    } else if (task.status === 'done') {
      reason = 'No declara archivos y ningún cambio del repositorio la cita.';
    }
  }
  if (review && result.level !== 'confirmed') reason = `${reason} La aprobó ${review.by || 'una persona'}, pero eso no sustituye la prueba del repositorio.`;

  const planChanges =
    !task.plan_id || changes.length
      ? 0
      : scope.events.filter((event) => event.type === 'merge' && event.plan_ids.includes(task.plan_id) && !event.task_ids.length).length;

  return {
    level: result.level,
    label,
    reason,
    notSubmitted,
    checks: result.checks,
    stale: result.stale,
    confirmedBy: result.level === 'confirmed' ? review?.by || null : null,
    planNote: planChanges
      ? `Hay ${planChanges === 1 ? '1 cambio del plan sin tarea concreta: no cuenta' : `${planChanges} cambios del plan sin tarea concreta: no cuentan`} para esta tarea.`
      : '',
    evidence: evidenceOf(scope, events, links)
  };
}

/** El plan está tan comprobado como su tarea menos comprobada; sin tareas, lo que diga lo que cita su código. */
export function planVerification(plan, tasks = [], data, { now = Date.now() } = {}) {
  if (data?.status !== 'ready') return null;
  const own = tasks.filter((task) => task.plan_id === plan.id && task.status !== 'cancelled');

  if (own.length) {
    const results = own.map((task) => ({ task, ...taskVerification(task, data, { now }) }));
    const weakest = results.reduce((low, item) => (rank(item.level) < rank(low.level) ? item : low));
    const proven = results.filter((item) => item.level !== 'none').length;
    return {
      level: weakest.level,
      label: VERIFIED_LEVELS[weakest.level],
      reason: `La tarea menos comprobada es «${weakest.task.title}»: ${weakest.reason}`,
      summary: `${proven} de ${own.length} ${own.length === 1 ? 'tarea' : 'tareas'} con prueba en el repositorio`,
      evidence: []
    };
  }

  const { scope, changes, events } = changesOfPlan(plan, data);
  const result = levelOf(scope, events, null, now);
  return {
    level: result.level,
    label: result.label,
    reason: changes.length ? result.reason : withoutEvidence(scope, now) || 'Ningún cambio del repositorio cita el código del plan.',
    summary: '',
    checks: result.checks,
    evidence: evidenceOf(scope, events, new Map())
  };
}

/** Busca el merge que una persona quiere enlazar, por número de PR («12», «#12») o por commit (7 a 40 caracteres). */
export function findMerge(input, data, projectId, repositoryId = null) {
  const text = String(input ?? '').trim().toLowerCase();
  const number = /^#?(\d{1,6})$/.exec(text)?.[1];
  const sha = /^[0-9a-f]{7,40}$/.test(text) && !number ? text : null;
  if (!number && !sha) return { error: 'Escribe el número del PR (por ejemplo, #12) o al menos 7 caracteres del commit.' };

  const scope = scopeOf(projectId, data);
  if (!scope.repositories.length) return { error: 'Este proyecto no tiene un repositorio registrado.' };
  const matches = scope.events.filter(
    (event) =>
      event.type === 'merge' &&
      (!repositoryId || event.repository_id === repositoryId) &&
      (number ? event.pr_number === Number(number) : event.commits[0].startsWith(sha))
  );
  if (!matches.length) return { error: 'No hay ningún cambio fusionado registrado con ese dato en este proyecto.' };
  if (matches.length > 1) return { error: 'Coinciden varios cambios: elige el repositorio o escribe el commit completo.' };
  return { event: matches[0] };
}
