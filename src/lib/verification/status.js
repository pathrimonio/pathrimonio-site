// Estado del desarrollo por proyecto. Lo usan el resumen del portal y get_development_status: un solo cálculo.
import { declaredState } from './declaredState.js';
import { DIFFERENCE_KINDS, blindReason, findDifferences } from './differences.js';
import { ELEMENT_TYPES, elementVerification } from './elements.js';
import { VERIFIED_LEVELS } from './verifiedLevel.js';
import { planVerification, scopeOf, isRecent, taskVerification } from './workStatus.js';

/** Los grupos no se solapan: su suma es el total de elementos no descartados. */
export const STATUS_BUCKETS = {
  published: 'Publicado',
  code: 'En el código, sin publicar',
  declared: 'Solo declarado hecho',
  blind: 'Hecho, pero no se puede comprobar',
  pending: 'Pendiente o sin terminar'
};

export const ITEM_TYPE_LABELS = {
  plan: 'Plan',
  task: 'Tarea',
  ...Object.fromEntries(Object.entries(ELEMENT_TYPES).map(([type, config]) => [type, config.label]))
};

function bucketOf(declared, verification, cannotVerify) {
  if (['published', 'confirmed'].includes(verification?.level)) return 'published';
  if (['code', 'tested'].includes(verification?.level)) return 'code';
  if (declared.state !== 'done') return 'pending';
  const unchecked = verification?.anchors?.some((anchor) => anchor.confirmed && anchor.state === 'unchecked');
  return cannotVerify || unchecked ? 'blind' : 'declared';
}

function itemOf(type, item, verification, cannotVerify) {
  const declared = declaredState(type, item.status);
  if (declared.state === 'discarded') return null;
  return {
    type,
    id: String(item.id),
    projectId: String(item.project_id),
    title: item.title,
    declared: declared.state,
    declaredLabel: declared.approved ? `${declared.label} (aprobado)` : declared.label,
    status: item.status ?? null,
    level: verification?.level ?? null,
    levelLabel: verification?.label ?? 'No se puede comprobar',
    reason: verification?.reason ?? cannotVerify,
    bucket: bucketOf(declared, verification, cannotVerify)
  };
}

/** `data` es lo que devuelve loadRepositoryData; sin él solo queda lo declarado. */
export function developmentStatus({ tasks = [], plans = [], elements = null, data, now = Date.now() }) {
  const ready = data?.status === 'ready';
  const repositories = data?.repositories || [];
  const entries = [
    ...plans.map((plan) => ['plan', plan]),
    ...tasks.map((task) => ['task', task]),
    ...Object.keys(ELEMENT_TYPES).flatMap((type) => (elements?.[type] || []).map((item) => [type, item]))
  ];
  const projectIds = [...new Set([...entries.map(([, item]) => String(item.project_id)), ...repositories.map((repo) => String(repo.project_id))])];
  const differences = ready ? findDifferences({ tasks, plans, elements, data, now }) : null;
  const blind = new Map(
    projectIds.map((id) => [id, ready ? blindReason(id, data, now) : data?.message || 'No se pudieron leer los datos de GitHub.'])
  );
  const verify = {
    plan: (plan) => planVerification(plan, tasks, data, { now }),
    task: (task) => taskVerification(task, data, { now })
  };
  const items = entries
    .map(([type, item]) =>
      itemOf(type, item, ready ? (verify[type] ?? ((element) => elementVerification(type, element, data, { now })))(item) : null, blind.get(String(item.project_id)))
    )
    .filter(Boolean);

  const projects = projectIds.map((projectId) => {
    const own = (list) => (list || []).filter((entry) => String(entry.projectId) === projectId);
    const mine = own(items);
    const open = own(differences?.items);
    const unplanned = own(differences?.unplanned);
    const notes = [blind.get(projectId)];
    if (ready && !data.anchorsAvailable) notes.push('Historias, procesos, reglas y tablas no se comparan: falta aplicar la migración de anclas.');
    if (ready && !data.decisionsAvailable) notes.push('No se tuvieron en cuenta las justificaciones: alguna diferencia puede estar ya justificada.');
    return {
      projectId,
      counts: Object.fromEntries(Object.keys(STATUS_BUCKETS).map((bucket) => [bucket, mine.filter((item) => item.bucket === bucket).length])),
      items: mine,
      differences: open.filter((difference) => !difference.review),
      reviews: open.filter((difference) => difference.review),
      unplanned,
      unplannedCount: unplanned.reduce((sum, group) => sum + group.changes.length, 0),
      justified: own(differences?.justifiedItems).length,
      unverifiable: notes.filter(Boolean),
      repositories: ready
        ? scopeOf(projectId, data).repositories.map((repo) => ({
            name: repo.github_full_name,
            active: repo.active,
            lastSignalAt: repo.last_signal_at,
            silent: repo.active && !isRecent(repo, now)
          }))
        : []
    };
  });

  return { ready, projects };
}

export const decisionsNeeded = (project) => project.differences.length + project.unplannedCount;

export const statusSentence = (project) =>
  [
    `${project.counts.published} publicados`,
    `${project.counts.code} en el código sin publicar`,
    `${project.counts.declared} solo declarados como hechos`,
    `${project.counts.blind} hechos que no se pueden comprobar`,
    `${project.counts.pending} pendientes`,
    `${decisionsNeeded(project)} que necesitan una decisión`
  ].join(', ');

const countBy = (items, key) =>
  items.reduce((totals, item) => ({ ...totals, [key(item)]: (totals[key(item)] || 0) + 1 }), {});

/** Respuesta acotada para un agente: totales completos y listas recortadas, con aviso. */
export function statusReport(status, projectId, { maxItems = 10 } = {}) {
  const project = status.projects.find((entry) => entry.projectId === String(projectId)) ?? {
    counts: Object.fromEntries(Object.keys(STATUS_BUCKETS).map((bucket) => [bucket, 0])),
    items: [],
    differences: [],
    reviews: [],
    unplanned: [],
    unplannedCount: 0,
    justified: 0,
    unverifiable: ['No hay nada registrado de este proyecto, o tu cuenta no puede verlo.'],
    repositories: []
  };
  const clipped = [];
  const clip = (name, list) => {
    if (list.length > maxItems) clipped.push(`${name} (${maxItems} de ${list.length})`);
    return list.slice(0, maxItems);
  };
  const brief = (item) => ({
    tipo: ITEM_TYPE_LABELS[item.type],
    id: item.id,
    titulo: item.title,
    declarado: item.declaredLabel,
    comprobado: item.levelLabel,
    motivo: item.reason
  });
  const progress = (type) => {
    const list = project.items.filter((item) => item.type === type);
    return {
      total: list.length,
      declarado: countBy(list, (item) => item.declaredLabel),
      comprobado: countBy(list, (item) => item.levelLabel)
    };
  };
  const withoutProof = project.items.filter((item) => item.bucket === 'declared');
  const loose = project.unplanned.flatMap((group) => group.changes.map((change) => ({ repositorio: group.repository, cambio: change.text, fecha: change.at })));

  const report = {
    comoLeer:
      '«declarado» es lo que alguien escribió en el portal; «comprobado» es lo que demuestra GitHub. No des por hecho lo que solo está declarado. Tú no puedes resolver ni justificar diferencias: lo hace una persona del equipo en el portal.',
    projectId: String(projectId),
    resumen: {
      ...Object.fromEntries(Object.entries(STATUS_BUCKETS).map(([bucket, label]) => [label, project.counts[bucket]])),
      'Necesitan una decisión': decisionsNeeded(project)
    },
    avance: Object.fromEntries(Object.keys(ITEM_TYPE_LABELS).map((type) => [ITEM_TYPE_LABELS[type], progress(type)])),
    planes: clip('planes', project.items.filter((item) => item.type === 'plan')).map(brief),
    tareasSinTerminar: clip('tareasSinTerminar', project.items.filter((item) => item.type === 'task' && item.declared !== 'done')).map(brief),
    diferencias: {
      abiertas: project.differences.length,
      entregasPorRevisar: project.reviews.length,
      justificadasNoIncluidas: project.justified,
      porTipo: countBy([...project.differences, ...project.reviews], (difference) => DIFFERENCE_KINDS[difference.kind]),
      principales: clip('diferencias', [...project.differences, ...project.reviews]).map((difference) => ({
        tipo: ITEM_TYPE_LABELS[difference.itemType],
        id: difference.itemId,
        titulo: difference.title,
        diferencia: DIFFERENCE_KINDS[difference.kind],
        explicacion: difference.sentence
      }))
    },
    hechoSinPrueba: {
      total: withoutProof.length,
      porTipo: countBy(withoutProof, (item) => ITEM_TYPE_LABELS[item.type]),
      ejemplos: clip('hechoSinPrueba', withoutProof).map(brief)
    },
    cambiosSinPlan: { total: project.unplannedCount, ejemplos: clip('cambiosSinPlan', loose) },
    repositorios: project.repositories.map((repo) => ({
      nombre: repo.name,
      activo: repo.active,
      ultimaSenal: repo.lastSignalAt,
      sinSenalReciente: repo.silent
    })),
    noSePuedeComprobar: project.unverifiable,
    niveles: Object.values(VERIFIED_LEVELS)
  };
  report.recortado = clipped.length ? `Listas recortadas: ${clipped.join(', ')}. Los totales están completos.` : null;
  return report;
}
