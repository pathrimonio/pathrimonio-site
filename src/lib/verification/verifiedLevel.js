export const VERIFIED_LEVELS = {
  none: 'Sin prueba',
  code: 'En el código',
  tested: 'Probado',
  published: 'Publicado',
  confirmed: 'Confirmado'
};

export const VERIFIED_LEVEL_IDS = Object.keys(VERIFIED_LEVELS);

// El repaso de los repositorios es diario: tres días sin señal indican que la conexión falla.
export const STALE_AFTER_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

const SOURCE_BY_TYPE = {
  pull_request_opened: 'github',
  merge: 'github',
  revert: 'github',
  ci: 'github',
  deployment: 'github',
  confirmation: 'person'
};

const timeOf = (value) => new Date(value ?? NaN).getTime();
const rank = (level) => VERIFIED_LEVEL_IDS.indexOf(level);
const latest = (facts) => facts.reduce((last, fact) => (!last || fact.time >= last.time ? fact : last), null);

function isUsable(fact, now) {
  if (!Object.hasOwn(SOURCE_BY_TYPE, fact?.type ?? '') || fact.source !== SOURCE_BY_TYPE[fact.type]) return false;
  const time = timeOf(fact.at);
  if (!(time <= now)) return false;
  return fact.type === 'confirmation' || Boolean(fact.repository && fact.commits?.length);
}

const covers = (fact, change) => fact.repository === change.repository && fact.commits.includes(change.commits[0]);

function checkChange(change, facts) {
  const ci = latest(facts.filter((fact) => fact.type === 'ci' && covers(fact, change)));
  // Volver a una versión anterior también es un despliegue: solo cuenta el que está en producción ahora.
  const live = latest(
    facts.filter(
      (fact) =>
        fact.type === 'deployment' &&
        fact.repository === change.repository &&
        fact.environment === 'production' &&
        fact.result === 'success'
    )
  );
  const tested = ci?.result === 'success';
  const testsFailed = ci?.result === 'failure';
  const published = Boolean(live && covers(live, change));
  const level = testsFailed ? 'code' : published ? 'published' : tested ? 'tested' : 'code';
  return { level, tested, testsFailed, published };
}

function explain({ changes, checks, reverted, opened, level, confirmedEarly }) {
  if (!changes.length) {
    if (reverted) return 'El cambio se fusionó y después se revirtió.';
    if (opened) return 'Hay un pull request abierto, sin fusionar.';
    return 'No hay ningún cambio enlazado en el repositorio.';
  }
  if (checks.testsFailed) {
    return checks.published
      ? 'Está publicado, pero sus pruebas automáticas fallan.'
      : 'Está en la rama principal, pero sus pruebas automáticas fallan.';
  }
  if (level === 'confirmed') return 'Una persona comprobó que cumple.';
  if (confirmedEarly) return 'Una persona lo confirmó, pero falta publicarlo.';
  if (level === 'published') {
    return checks.tested ? 'Está en producción; falta que una persona lo confirme.' : 'Está en producción, sin pruebas automáticas registradas.';
  }
  if (level === 'tested') return 'Sus pruebas automáticas pasaron; falta publicarlo.';
  return 'Está en la rama principal, sin pruebas automáticas registradas.';
}

/**
 * Calcula hasta dónde está comprobado un elemento a partir de los hechos enlazados a él.
 *
 * Cada hecho lleva `type`, `source`, `at` y, salvo la confirmación, `repository` y `commits`.
 * En `merge`, `commits[0]` es el commit que entró en la rama principal; en los demás, `commits` son los que
 * abarca la señal: un despliegue suele publicar varios cambios a la vez.
 * `deploys: false` es para lo que no se publica, como documentación o herramientas internas.
 * `lastSignals` es la última señal de cada repositorio, con o sin relación con el elemento.
 */
export function verifiedLevel(facts = [], { deploys = true, lastSignals = null, now = new Date() } = {}) {
  const nowTime = timeOf(now);
  const usable = facts.filter((fact) => isUsable(fact, nowTime)).map((fact) => ({ ...fact, time: timeOf(fact.at) }));
  const ofType = (type) => usable.filter((fact) => fact.type === type);

  const reverts = ofType('revert');
  const isReverted = (merge) => reverts.some((revert) => revert.time >= merge.time && covers(revert, merge));
  const merges = ofType('merge');
  const changes = merges.filter((merge) => !isReverted(merge));
  const results = changes.map((change) => checkChange(change, usable));

  // Un elemento con varios cambios está tan comprobado como el que menos lo esté.
  const base = results.reduce((lowest, { level }) => (rank(level) < rank(lowest) ? level : lowest), results[0]?.level ?? 'none');
  const every = (key) => results.length > 0 && results.every((result) => result[key]);
  const testsFailed = results.some((result) => result.testsFailed);

  // Lo confirmado antes del último cambio se comprobó sobre otro código.
  const lastChange = latest([...merges, ...reverts]);
  const confirmation = latest(ofType('confirmation').filter((fact) => lastChange && fact.time >= lastChange.time));
  const confirmed = Boolean(confirmation && changes.length);
  const ready = !testsFailed && (deploys ? base === 'published' : changes.length > 0);
  const level = confirmed && ready ? 'confirmed' : base;

  const checks = { code: changes.length > 0, tested: every('tested'), published: every('published'), confirmed, testsFailed };
  const opened = ofType('pull_request_opened').length > 0;
  const reason = explain({
    changes,
    checks,
    reverted: merges.length > 0 && !changes.length,
    opened,
    level,
    confirmedEarly: confirmed && deploys && !ready
  });

  const repositories = [...new Set(changes.map((change) => change.repository))];
  const isStale = (repository) => !(nowTime - timeOf(lastSignals[repository]) <= STALE_AFTER_DAYS * DAY_MS);
  const staleRepositories = lastSignals ? repositories.filter(isStale) : [];
  const stale = staleRepositories.length > 0;

  return {
    level: stale ? 'none' : level,
    label: VERIFIED_LEVELS[stale ? 'none' : level],
    reason: stale ? `Sin señales recientes de ${staleRepositories.join(', ')}: no se puede asegurar su estado actual.` : reason,
    checks,
    stale,
    lastKnownLevel: level,
    ignoredFacts: facts.length - usable.length
  };
}
