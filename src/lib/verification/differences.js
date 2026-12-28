// Choques entre lo declarado y lo comprobado. Se calculan cada vez; lo único que se guarda es la decisión.
import { AGENT_TASK_STATUSES } from '../agentTasks/agentTaskModel.js';
import { joinNames } from '../narration/script.js';
import { PLAN_STATUSES } from '../plans/planModel.js';
import { ELEMENT_TYPES, anchorGaps, elementDifferences, elementStatusLabel } from './elements.js';
import { VERIFIED_LEVELS, VERIFIED_LEVEL_IDS } from './verifiedLevel.js';
import { changesOfPlan, changesOfTask, evidenceOf, isRecent, planVerification, scopeOf, taskVerification } from './workStatus.js';

export const DIFFERENCE_KINDS = {
  merged_open: 'Fusionado y aún sin cerrar',
  done_reverted: 'Hecho, pero revertido',
  done_ci_failed: 'Hecho, con la CI fallida',
  done_not_submitted: 'Entregada sin subir',
  cancelled_merged: 'Descartado con cambios fusionados',
  done_unreviewed: 'Por revisar',
  unplanned_merge: 'PR sin plan',
  anchor_missing: 'Hecho, pero el archivo desapareció',
  anchor_ci_failed: 'Anclado, con la CI fallida',
  anchor_published: 'Anclas publicadas y aún pendiente'
};

export const MIN_REASON_LENGTH = 10;

const TASK_CHOICES = ['queued', 'done', 'failed', 'cancelled'];
// Las mismas transiciones que admite la base, sin aprobar ni devolver: eso tiene su propia revisión.
const PLAN_CHOICES = {
  draft: ['in_review', 'cancelled'],
  in_review: ['cancelled'],
  approved: ['in_progress', 'cancelled'],
  in_progress: ['done', 'cancelled'],
  cancelled: ['draft'],
  done: []
};

export const statusLabel = (itemType, status) =>
  ELEMENT_TYPES[itemType]
    ? elementStatusLabel(itemType, status)
    : (itemType === 'plan' ? PLAN_STATUSES : AGENT_TASK_STATUSES)[status] || status;

const time = (value) => Date.parse(value) || 0;

function reading({ changes, events }) {
  const reverts = events.filter((event) => event.type === 'revert');
  const revertOf = (merge) =>
    reverts.find((revert) => revert.repository_id === merge.repository_id && revert.commits.includes(merge.commits[0]));
  const merges = changes.filter((event) => event.type === 'merge');
  const live = merges.filter((merge) => !revertOf(merge));
  // Revertido y sin otro cambio posterior que lo rehaga.
  const reverted = merges.some((merge) => {
    const revert = revertOf(merge);
    return revert && !live.some((other) => other.repository_id === merge.repository_id && time(other.occurred_at) >= time(revert.occurred_at));
  });
  return { live, reverted };
}

/** Con un repositorio callado no se sabe qué pasó después, así que no se afirma ninguna diferencia. */
const fresh = ({ scope, events }, now) => events.every((event) => isRecent(scope.byId.get(event.repository_id), now));

function determiningIds(kind, { changes, events }, links) {
  const ids = [...changes, ...events.filter((event) => event.type === 'revert')].map((event) => event.id);
  if (kind === 'done_ci_failed') {
    ids.push(...events.filter((event) => event.type === 'ci' && event.result === 'failure').map((event) => event.id));
  }
  return [...new Set([...ids, ...links.keys()])];
}

/** Una justificación vale mientras no cambien el estado, el nivel ni los hechos que sostienen la diferencia. */
export function justificationFor(difference, decisions) {
  return (
    decisions.find(
      (decision) =>
        decision.action === 'justified' &&
        decision.item_type === difference.itemType &&
        decision.item_id === difference.itemId &&
        decision.kind === difference.kind &&
        (decision.old_status ?? null) === (difference.declaredStatus ?? null) &&
        decision.verified_level === difference.level &&
        difference.determiningIds.every((id) => decision.event_ids.map(Number).includes(id)) &&
        (difference.fingerprint === undefined || (decision.anchor_fingerprint ?? '') === difference.fingerprint) &&
        !(time(difference.redeliveredAt) > time(decision.decided_at))
    ) || null
  );
}

function sentenceFor({ itemType, declaredLabel, levelLabel, kind, proposal, missing }) {
  const [subject, it] = itemType === 'plan' ? ['El plan', 'lo'] : ['La tarea', 'la'];
  const found = {
    merged_open: `GitHub muestra su trabajo como «${levelLabel}»`,
    done_reverted: 'su cambio fue revertido',
    done_ci_failed: 'sus últimas pruebas automáticas fallan',
    done_not_submitted: missing
      ? `GitHub no tiene ningún cambio de ${missing}`
      : `GitHub no tiene ningún cambio que ${it} cite`,
    cancelled_merged: 'tiene cambios fusionados',
    done_unreviewed: `ninguna persona ${it} revisó, aunque hay prueba («${levelLabel}»)`
  }[kind];
  const next = proposal
    ? `Se propone pasar${it} a «${proposal.label}».`
    : kind === 'done_unreviewed'
      ? `Se propone revisar${it}.`
      : `Se propone justificar${it}.`;
  return `${subject} figura «${declaredLabel}», pero ${found}. ${next}`;
}

function build(itemType, item, kind, verification, source, proposalStatus, missing = '') {
  const choices = itemType === 'task' ? TASK_CHOICES : PLAN_CHOICES[item.status] || [];
  const proposal = choices.includes(proposalStatus) && proposalStatus !== item.status ? proposalStatus : null;
  const difference = {
    key: `${itemType}:${item.id}:${kind}`,
    itemType,
    itemId: item.id,
    projectId: item.project_id,
    title: item.title,
    kind,
    missing,
    review: kind === 'done_unreviewed',
    declaredStatus: item.status,
    declaredLabel: statusLabel(itemType, item.status),
    level: verification.level,
    levelLabel: verification.label,
    proposal: proposal ? { status: proposal, label: statusLabel(itemType, proposal) } : null,
    choices: kind === 'done_unreviewed' ? [] : choices.filter((status) => status !== item.status).map((status) => ({ status, label: statusLabel(itemType, status) })),
    determiningIds: determiningIds(kind, source, source.links),
    evidence: evidenceOf(source.scope, source.events, source.links),
    redeliveredAt: itemType === 'task' ? item.completed_at : null
  };
  difference.eventIds = [...new Set([...difference.determiningIds, ...difference.evidence.map((entry) => entry.id)])];
  difference.sentence = sentenceFor(difference);
  return difference;
}

function taskDifference(task, data, now) {
  const verification = taskVerification(task, data, { now });
  const source = changesOfTask(task, data);
  const { live, reverted } = reading(source);
  const known = fresh(source, now) && !verification.stale;
  const make = (kind, proposal) => build('task', task, kind, verification, source, proposal);

  if (['queued', 'in_progress'].includes(task.status)) return known && live.length ? make('merged_open', 'done') : null;
  if (['cancelled', 'failed'].includes(task.status)) return known && live.length ? make('cancelled_merged', 'done') : null;
  if (task.status !== 'done') return null;
  if (verification.notSubmitted) return make('done_not_submitted', 'queued');
  if (!known) return null;
  if (reverted) return make('done_reverted', 'queued');
  if (verification.checks.testsFailed) return make('done_ci_failed', 'queued');
  const approved = task.result_details?.review?.verdict === 'approved';
  return live.length && !approved ? make('done_unreviewed', null) : null;
}

function planDifference(plan, tasks, data, now) {
  const own = tasks.filter((task) => task.plan_id === plan.id && task.status !== 'cancelled');
  const verification = planVerification(plan, tasks, data, { now });
  const parts = own.map((task) => ({ task, verification: taskVerification(task, data, { now }), source: changesOfTask(task, data) }));
  const direct = changesOfPlan(plan, data);

  const merge = (key) => {
    const byId = new Map([direct, ...parts.map((part) => part.source)].flatMap((source) => source[key].map((event) => [event.id, event])));
    return [...byId.values()];
  };
  const source = {
    scope: direct.scope,
    links: new Map(parts.flatMap((part) => [...part.source.links])),
    changes: merge('changes'),
    events: merge('events')
  };
  const { live, reverted } = reading(source);
  const known = fresh(source, now);
  const missing = parts.filter((part) => part.verification.notSubmitted).map((part) => `«${part.task.title}»`);
  const make = (kind, proposal) =>
    build('plan', plan, kind, verification, source, proposal, kind === 'done_not_submitted' ? joinNames(missing, 2) : '');

  if (['draft', 'in_review', 'approved', 'in_progress'].includes(plan.status)) {
    const next = { approved: 'in_progress', in_progress: 'done' }[plan.status];
    // Negocio: terminado es publicado; solo lo que no se despliega termina al entrar en el código.
    const publishes = live.some((change) => source.scope.byId.get(change.repository_id).deploys);
    const enough = plan.status === 'in_progress' && publishes ? 'published' : 'code';
    const reached = VERIFIED_LEVEL_IDS.indexOf(verification.level) >= VERIFIED_LEVEL_IDS.indexOf(enough);
    return known && reached ? make('merged_open', next) : null;
  }
  if (plan.status === 'cancelled') return known && live.length ? make('cancelled_merged', null) : null;
  if (plan.status !== 'done') return null;
  if (known && reverted) return make('done_reverted', null);
  if (known && (own.length ? parts.some((part) => part.verification.checks.testsFailed) : verification.checks.testsFailed)) {
    return make('done_ci_failed', null);
  }
  return missing.length ? make('done_not_submitted', null) : null;
}

function unplannedMerges(data, projectIds, decisions, now) {
  const linked = new Set(data.links.filter((link) => !link.removed_at).map((link) => link.event_id));
  const groups = [];
  for (const projectId of projectIds) {
    const scope = scopeOf(projectId, data);
    for (const repository of scope.repositories.filter((repo) => isRecent(repo, now))) {
      const events = scope.events.filter((event) => event.repository_id === repository.id);
      const reverted = new Set(events.filter((event) => event.type === 'revert').flatMap((event) => event.commits));
      const loose = events.filter(
        (event) =>
          event.type === 'merge' &&
          !event.plan_ids.length &&
          !event.task_ids.length &&
          !linked.has(event.id) &&
          !reverted.has(event.commits[0])
      );
      const pending = loose.filter(
        (event) =>
          !justificationFor(
            { itemType: 'change', itemId: String(event.id), kind: 'unplanned_merge', declaredStatus: null, level: 'code', determiningIds: [event.id] },
            decisions
          )
      );
      if (!pending.length) continue;
      const items = new Map(evidenceOf(scope, pending, new Map()).map((item) => [item.id, item]));
      groups.push({
        repositoryId: repository.id,
        repository: repository.github_full_name,
        projectId,
        changes: pending
          .sort((a, b) => time(b.occurred_at) - time(a.occurred_at))
          .map((event) => ({ ...items.get(event.id), historical: Boolean(event.historical) }))
      });
    }
  }
  return groups;
}

/** Por qué en un proyecto no se puede afirmar que no haya diferencias. */
export function blindReason(projectId, data, now) {
  const { repositories } = scopeOf(projectId, data);
  const active = repositories.filter((repository) => repository.active);
  if (!active.length) return 'No tiene un repositorio registrado y activo.';
  const silent = active.filter((repository) => !isRecent(repository, now));
  return silent.length ? `Sin señales recientes de ${silent.map((repository) => repository.github_full_name).join(', ')}.` : '';
}

/** Devuelve null mientras no haya datos de GitHub: eso no es «No hay diferencias». */
export function findDifferences({ tasks = [], plans = [], elements = null, data, now = Date.now() }) {
  if (data?.status !== 'ready') return null;
  const decisions = data.decisions || [];
  const all = [
    ...tasks.map((task) => taskDifference(task, data, now)),
    ...plans.map((plan) => planDifference(plan, tasks, data, now)),
    ...elementDifferences(elements, data, now)
  ].filter(Boolean);
  const open = all.filter((difference) => !justificationFor(difference, decisions));
  const projectIds = [...new Set([...tasks, ...plans].map((item) => item.project_id).concat(data.repositories.map((repo) => repo.project_id)))];

  return {
    // Lo que solo espera revisión pesa menos y va al final.
    items: open.sort((a, b) => Number(a.review) - Number(b.review)),
    justified: all.length - open.length,
    justifiedItems: all.filter((difference) => !open.includes(difference)),
    gaps: anchorGaps(elements, data),
    unplanned: unplannedMerges(data, projectIds, decisions, now),
    unverifiable: projectIds.map((projectId) => ({ projectId, reason: blindReason(projectId, data, now) })).filter((entry) => entry.reason)
  };
}

export const countDifferences = (result) => (result ? result.items.filter((item) => !item.review).length : 0);

/** Lo que se envía a la base: el estado y la prueba que la persona tenía delante. */
export function decisionPayload(difference, action, { status = null, reason = '' } = {}) {
  const clean = String(reason).trim();
  if (action === 'justified' && clean.length < MIN_REASON_LENGTH) {
    throw new Error(`Escribe el motivo con al menos ${MIN_REASON_LENGTH} caracteres.`);
  }
  const target = action === 'accepted' ? difference.proposal?.status : action === 'corrected' ? status : null;
  if (action !== 'justified' && !target) throw new Error('Elige el estado nuevo.');
  return {
    p_project_id: difference.projectId,
    p_item_type: difference.itemType,
    p_item_id: difference.itemId,
    p_kind: difference.kind,
    p_action: action,
    p_expected_status: difference.declaredStatus,
    p_new_status: target,
    p_level: difference.level,
    p_event_ids: difference.eventIds,
    p_reason: clean || null
  };
}

export const unplannedDifference = (group, change) => ({
  key: `change:${change.id}:unplanned_merge`,
  itemType: 'change',
  itemId: String(change.id),
  projectId: group.projectId,
  title: change.text,
  kind: 'unplanned_merge',
  declaredStatus: null,
  level: 'code',
  levelLabel: VERIFIED_LEVELS.code,
  proposal: null,
  choices: [],
  determiningIds: [change.id],
  eventIds: [change.id]
});
