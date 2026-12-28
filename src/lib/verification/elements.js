// Nivel comprobado y diferencias de historias, procesos, reglas y tablas a partir de sus anclas confirmadas.
import { FLOW_STATUSES, RULE_STATUSES } from '../flows/flowModel.js';
import { migrationNames } from '../repository/anchors.js';
import { toFact } from '../repository/facts.js';
import { declaredState } from './declaredState.js';
import { STALE_AFTER_DAYS, VERIFIED_LEVELS, VERIFIED_LEVEL_IDS, verifiedLevel } from './verifiedLevel.js';
import { isRecent, safeUrl, scopeOf } from './workStatus.js';

export const ANCHOR_LIMIT =
  'Un ancla demuestra que el archivo existe, pasó las pruebas y está publicado; no que cumpla la historia o la regla.';

/** `done`, `pending` y `choices` son estados que la tabla de cada tipo admite; los procesos no se cambian desde aquí. */
export const ELEMENT_TYPES = {
  story: { label: 'Historia', plural: 'historias', done: 'Implementada', pending: 'Pendiente', choices: ['Pendiente', 'En Progreso', 'Implementada'] },
  flow: { label: 'Proceso', plural: 'procesos', done: null, pending: null, choices: [], statuses: FLOW_STATUSES },
  rule: { label: 'Regla', plural: 'reglas', done: 'active', pending: 'draft', choices: ['draft', 'active', 'deprecated'], statuses: RULE_STATUSES },
  data_model: {
    label: 'Tabla',
    plural: 'tablas',
    done: 'Implementada',
    pending: 'Aprobado por Arquitectura',
    choices: ['Aprobado por Arquitectura', 'En Revisión', 'Borrador', 'Implementada']
  }
};

export const elementStatusLabel = (type, status) => ELEMENT_TYPES[type].statuses?.[status] || status || 'Sin estado';

const DAY_MS = 24 * 60 * 60 * 1000;
const rank = (level) => VERIFIED_LEVEL_IDS.indexOf(level);

const fileUrl = (repository, path, ref) =>
  safeUrl(`https://github.com/${repository}/blob/${ref}/${path.split('/').map(encodeURIComponent).join('/')}`);

/** Las anclas vigentes de un elemento, cada una con lo que el servidor sabe de su archivo. */
export function anchorsOf(type, item, data, now = Date.now()) {
  const scope = scopeOf(item.project_id, data);
  const checks = new Map((data.anchorChecks || []).map((check) => [check.anchor_id, check]));
  return (data.anchors || [])
    .filter((anchor) => anchor.item_type === type && anchor.item_id === String(item.id) && !anchor.removed_at)
    .map((anchor) => {
      const repository = scope.byId.get(anchor.repository_id);
      const check = checks.get(anchor.id);
      const current = repository?.active && check?.checked_at && now - Date.parse(check.checked_at) <= STALE_AFTER_DAYS * DAY_MS;
      const state = current && check.state !== 'unknown' ? check.state : 'unchecked';
      const file = anchor.symbol ? `${anchor.path} (${anchor.symbol})` : anchor.path;
      const detail =
        state === 'present'
          ? 'En la rama principal'
          : state === 'absent'
            ? check.missing === 'symbol'
              ? `El archivo ya no menciona «${anchor.symbol}»`
              : 'No está en la rama principal'
            : !repository?.active
              ? 'El repositorio no está activo'
              : check?.failed_at
                ? 'No se pudo comprobar'
                : 'Aún sin comprobar';
      return {
        ...anchor,
        file,
        repository: repository?.github_full_name || 'repositorio no disponible',
        confirmed: Boolean(anchor.confirmed_at),
        state,
        detail: state !== 'unchecked' && check.failed_at ? `${detail}; el último repaso no se pudo completar` : detail,
        commit: state === 'present' ? check.commit_sha : null,
        committedAt: check?.committed_at || null,
        check: check || null,
        href: repository ? fileUrl(repository.github_full_name, anchor.path, repository.default_branch || 'main') : null
      };
    });
}

/** Cambia cuando cambian las anclas confirmadas, su presencia o su commit. La base calcula la misma huella. */
export function anchorFingerprint(anchors) {
  return anchors
    .filter((anchor) => anchor.confirmed)
    .sort((a, b) => Number(a.id) - Number(b.id))
    .map((anchor) => `${anchor.id}:${anchor.check?.state || 'unknown'}:${anchor.check?.commit_sha || ''}`)
    .join(',');
}

function migrationNote(anchors) {
  const migrations = anchors.filter((anchor) => migrationNames(anchor.path).length);
  if (!migrations.length) return '';
  return migrations.every((anchor) => anchor.check?.migration_applied === true)
    ? ' Consta una migración con ese nombre aplicada en la base del portal.'
    : ' El archivo en el repositorio no prueba que la migración esté aplicada en la base.';
}

const unproven = (reason, extra = {}) => ({
  level: 'none',
  label: VERIFIED_LEVELS.none,
  reason,
  checks: { code: false, tested: false, published: false, confirmed: false, testsFailed: false },
  ...extra
});

function levelFrom(type, scope, anchors, data, now) {
  const confirmed = anchors.filter((anchor) => anchor.confirmed);
  if (!confirmed.length) {
    return unproven(anchors.length ? 'Hay anclas propuestas, sin confirmar: todavía no cuentan.' : 'No tiene ningún ancla a un archivo del repositorio.');
  }
  const note = type === 'data_model' ? migrationNote(confirmed) : '';
  const absent = confirmed.filter((anchor) => anchor.state === 'absent');
  if (absent.length) return unproven(`${absent.map((anchor) => `${anchor.file}: ${anchor.detail.toLowerCase()}`).join('; ')}.${note}`);
  const unchecked = confirmed.filter((anchor) => anchor.state !== 'present');
  if (unchecked.length) return unproven(`${unchecked.map((anchor) => `${anchor.file}: ${anchor.detail.toLowerCase()}`).join('; ')}.${note}`);

  const ids = new Set(confirmed.map((anchor) => anchor.repository_id));
  const name = (id) => scope.byId.get(id).github_full_name;
  const facts = [
    ...confirmed.map((anchor) => ({ type: 'merge', source: 'github', repository: anchor.repository, commits: [anchor.commit], at: anchor.committedAt })),
    ...scope.events
      .filter((event) => ['ci', 'deployment'].includes(event.type) && ids.has(event.repository_id))
      .map((event) => toFact(event, name(event.repository_id)))
  ];
  const result = verifiedLevel(facts, {
    deploys: [...ids].some((id) => scope.byId.get(id).deploys),
    lastSignals: Object.fromEntries(scope.repositories.map((repo) => [repo.github_full_name, repo.last_signal_at])),
    now
  });
  // Aquí no hay revisión que confirme: no se promete ese paso.
  const reason = result.level === 'published' ? 'Está en producción.' : result.reason;
  return { ...result, reason: `${reason}${note}` };
}

/** Devuelve null mientras no haya datos de GitHub o de anclas: no saber no es «Sin prueba». */
export function elementVerification(type, item, data, { now = Date.now() } = {}) {
  if (data?.status !== 'ready' || !data.anchorsAvailable) return null;
  const anchors = anchorsOf(type, item, data, now);
  return { ...levelFrom(type, scopeOf(item.project_id, data), anchors, data, now), anchors, evidence: [] };
}

function elementDifference(type, item, data, now) {
  const verification = elementVerification(type, item, data, { now });
  const confirmed = verification.anchors.filter((anchor) => anchor.confirmed);
  if (!confirmed.length || verification.stale) return null;
  const scope = scopeOf(item.project_id, data);
  const repositories = confirmed.map((anchor) => scope.byId.get(anchor.repository_id));
  if (repositories.some((repository) => !repository || !isRecent(repository, now))) return null;

  const { state } = declaredState(type, item.status);
  const allPresent = confirmed.every((anchor) => anchor.state === 'present');
  const enough = repositories.some((repository) => repository.deploys) ? 'published' : 'code';
  const kind =
    state === 'done' && confirmed.some((anchor) => anchor.state === 'absent')
      ? 'anchor_missing'
      : state === 'done' && verification.checks.testsFailed
        ? 'anchor_ci_failed'
        : ['pending', 'in_progress'].includes(state) && allPresent && rank(verification.level) >= rank(enough)
          ? 'anchor_published'
          : null;
  if (!kind) return null;

  const config = ELEMENT_TYPES[type];
  const target = kind === 'anchor_published' ? config.done : config.pending;
  const label = (status) => elementStatusLabel(type, status);
  const found = {
    anchor_missing: 'un archivo anclado ya no está en la rama principal',
    anchor_ci_failed: 'las pruebas automáticas de sus anclas fallan',
    anchor_published: `sus anclas están ${enough === 'published' ? 'publicadas' : 'en la rama principal'}`
  }[kind];
  const next = target ? `Se propone pasarlo a «${label(target)}».` : 'Se propone revisarlo en Procesos o justificarlo.';

  return {
    key: `${type}:${item.id}:${kind}`,
    itemType: type,
    itemId: String(item.id),
    projectId: item.project_id,
    title: item.title,
    kind,
    review: false,
    declaredStatus: item.status ?? null,
    declaredLabel: label(item.status),
    level: verification.level,
    levelLabel: verification.label,
    proposal: target ? { status: target, label: label(target) } : null,
    choices: config.choices.filter((status) => status !== item.status).map((status) => ({ status, label: label(status) })),
    determiningIds: [],
    eventIds: [],
    fingerprint: anchorFingerprint(verification.anchors),
    redeliveredAt: null,
    evidence: confirmed.map((anchor) => ({
      key: `anchor-${anchor.id}`,
      text: anchor.file,
      repository: anchor.repository,
      at: anchor.committedAt,
      href: anchor.href
    })),
    sentence: `${config.label} «${label(item.status)}» en lo declarado, pero ${found}. ${next}`
  };
}

export function elementDifferences(elements, data, now = Date.now()) {
  if (!data.anchorsAvailable) return [];
  return Object.keys(ELEMENT_TYPES).flatMap((type) =>
    (elements?.[type] || []).map((item) => elementDifference(type, item, data, now)).filter(Boolean)
  );
}

/** Lo declarado hecho sin ancla confirmada, resumido por proyecto y tipo: no son diferencias una por una. */
export function anchorGaps(elements, data) {
  if (data?.status !== 'ready' || !data.anchorsAvailable) return [];
  const anchored = new Set();
  const proposed = new Set();
  for (const anchor of data.anchors.filter((entry) => !entry.removed_at)) {
    (anchor.confirmed_at ? anchored : proposed).add(`${anchor.item_type}:${anchor.item_id}`);
  }
  const withRepository = new Set(data.repositories.filter((repo) => repo.active).map((repo) => String(repo.project_id)));
  const groups = new Map();
  for (const type of Object.keys(ELEMENT_TYPES)) {
    for (const item of elements?.[type] || []) {
      const key = `${type}:${item.id}`;
      if (!withRepository.has(String(item.project_id)) || anchored.has(key) || declaredState(type, item.status).state !== 'done') continue;
      const id = `${item.project_id}:${type}`;
      if (!groups.has(id)) groups.set(id, { key: id, projectId: item.project_id, type, items: [], proposed: 0 });
      groups.get(id).items.push({ ...item, proposed: proposed.has(key) });
      if (proposed.has(key)) groups.get(id).proposed += 1;
    }
  }
  return [...groups.values()];
}
