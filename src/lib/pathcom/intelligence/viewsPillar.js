import { clampScore, getInterfaceContent, getInterfaceDataUsage, getInterfaceObjective, getInterfaceRules, getProjectId, jaccard, norm, tokenize } from './shared.js';

export function analyzeViewsRedundancyPillar({ interfaces }) {
  const byProject = new Map();
  const duplicateMap = new Map();
  const viewsWithoutRoles = [];
  const viewsWithoutObjective = [];

  for (const iface of interfaces) {
    const pid = getProjectId(iface);
    if (!byProject.has(pid)) byProject.set(pid, []);
    byProject.get(pid).push(iface);

    const roles = Array.isArray(iface.roles) ? iface.roles : [];
    if (roles.length === 0) {
      viewsWithoutRoles.push({ id: iface.id, projectId: pid, title: iface.title, module: iface.module || null });
    }
    if (!String(getInterfaceObjective(iface)).trim()) {
      viewsWithoutObjective.push({ id: iface.id, projectId: pid, title: iface.title, module: iface.module || null });
    }

    const titleKey = `${pid}::title::${norm(iface.title)}`;
    if (!duplicateMap.has(titleKey)) duplicateMap.set(titleKey, []);
    duplicateMap.get(titleKey).push(iface);
  }

  const redundantPairs = [];
  for (const [pid, list] of byProject.entries()) {
    const prepared = list.map((iface) => {
      const usage = getInterfaceDataUsage(iface);
      const usageSet = new Set(usage.map((u) => `${norm(u.tableName)}.${norm(u.attribute)}`));
      const textTokens = new Set([
        ...tokenize(iface.title),
        ...tokenize(getInterfaceObjective(iface)),
        ...tokenize(getInterfaceContent(iface)),
        ...tokenize(getInterfaceRules(iface))
      ]);
      const roleSet = new Set((Array.isArray(iface.roles) ? iface.roles : []).map(norm));
      return { iface, usageSet, textTokens, roleSet };
    });

    for (let i = 0; i < prepared.length; i += 1) {
      for (let j = i + 1; j < prepared.length; j += 1) {
        const a = prepared[i];
        const b = prepared[j];

        const sharedFields = [];
        for (const f of a.usageSet) {
          if (b.usageSet.has(f)) sharedFields.push(f);
        }
        const minUsage = Math.min(a.usageSet.size, b.usageSet.size);
        const dataOverlap = minUsage > 0 ? sharedFields.length / minUsage : 0;

        const textSim = jaccard(a.textTokens, b.textTokens);
        const roleSim = jaccard(a.roleSet, b.roleSet);
        const sharedRoles = (a.iface.roles || []).filter((r) => b.roleSet.has(norm(r)));
        const sameStory = Boolean(
          a.iface.linkedStory && b.iface.linkedStory && a.iface.linkedStory === b.iface.linkedStory
        );
        const sameModule = Boolean(
          a.iface.module && b.iface.module && norm(a.iface.module) === norm(b.iface.module)
        );
        const samePlatform = norm(a.iface.platform) === norm(b.iface.platform);

        const isRedundant =
          dataOverlap >= 0.55 ||
          textSim >= 0.45 ||
          (sameStory && roleSim >= 0.5) ||
          (sameModule && roleSim >= 0.6 && textSim >= 0.28);

        if (!isRedundant) continue;

        const rawPct = Math.round(
          Math.min(
            99,
            (dataOverlap * 0.45 + textSim * 0.35 + roleSim * 0.2 + (sameStory ? 0.15 : 0)) * 100
          )
        );
        const similarityPct = Math.max(40, rawPct);
        const severity = similarityPct >= 65 || dataOverlap >= 0.7 ? 'alta' : 'media';

        let recommendation = 'Revisar alcance funcional y extraer subcomponentes compartidos.';
        if (sameModule && sharedRoles.length > 0 && dataOverlap >= 0.6) {
          recommendation = 'Unificar en una sola vista con pestañas o filtro por estado para evitar pantallas duplicadas.';
        } else if (sharedFields.length >= 2 && sharedRoles.length === 0) {
          recommendation = 'Reutilizar un único componente de consulta/tabla diferenciando solo acciones según rol.';
        } else if (sameStory) {
          recommendation = 'Ambas vistas responden a la misma historia; fusionar o definir transición maestro-detalle clara.';
        }

        redundantPairs.push({
          id: `RED-${a.iface.id}-${b.iface.id}`,
          projectId: pid,
          severity,
          similarityPct,
          sameModule,
          samePlatform,
          sameStory,
          sharedFields: sharedFields.slice(0, 8),
          sharedRoles,
          viewA: {
            id: a.iface.id,
            number: a.iface.number || a.iface.id,
            title: a.iface.title,
            module: a.iface.module || 'General',
            platform: a.iface.platform || 'Web',
            roles: a.iface.roles || []
          },
          viewB: {
            id: b.iface.id,
            number: b.iface.number || b.iface.id,
            title: b.iface.title,
            module: b.iface.module || 'General',
            platform: b.iface.platform || 'Web',
            roles: b.iface.roles || []
          },
          recommendation
        });
      }
    }
  }

  redundantPairs.sort((a, b) => b.similarityPct - a.similarityPct);

  const duplicateTitles = Array.from(duplicateMap.values())
    .filter((group) => group.length > 1)
    .map((group) => ({
      projectId: getProjectId(group[0]),
      title: group[0].title,
      interfaceIds: group.map((g) => g.id)
    }));

  const redundantInterfaceIds = new Set();
  redundantPairs.forEach((p) => {
    redundantInterfaceIds.add(p.viewA.id);
    redundantInterfaceIds.add(p.viewB.id);
  });
  const totalIfaces = Math.max(1, interfaces.length);
  const nonRedundantRatio = 1 - Math.min(1, redundantInterfaceIds.size / totalIfaces);
  const roleAssignedRatio = 1 - Math.min(1, viewsWithoutRoles.length / totalIfaces);
  const uniqueTitleRatio = 1 - Math.min(1, (duplicateTitles.length * 2) / totalIfaces);
  const viewsEfficiencyScore =
    interfaces.length === 0
      ? 100
      : clampScore(nonRedundantRatio * 55 + roleAssignedRatio * 25 + uniqueTitleRatio * 20);

  return {
    totalInterfaces: interfaces.length,
    redundantPairs,
    consolidationGroups: groupRedundantViews(redundantPairs),
    duplicateTitles,
    viewsWithoutRoles,
    viewsWithoutObjective,
    viewsEfficiencyScore
  };
}

function groupRedundantViews(redundantPairs) {
  const parent = new Map();
  const find = (id) => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root);
    parent.set(id, root);
    return root;
  };
  const union = (a, b) => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  const viewsById = new Map();
  const degree = new Map();
  for (const pair of redundantPairs) {
    const a = String(pair.viewA.id);
    const b = String(pair.viewB.id);
    union(a, b);
    viewsById.set(a, pair.viewA);
    viewsById.set(b, pair.viewB);
    degree.set(a, (degree.get(a) || 0) + 1);
    degree.set(b, (degree.get(b) || 0) + 1);
  }

  const groups = new Map();
  for (const pair of redundantPairs) {
    const root = find(String(pair.viewA.id));
    if (!groups.has(root)) {
      groups.set(root, { projectId: pair.projectId, viewIds: new Set(), pairs: [], roles: new Set(), fields: new Set() });
    }
    const g = groups.get(root);
    g.viewIds.add(String(pair.viewA.id));
    g.viewIds.add(String(pair.viewB.id));
    g.pairs.push(pair);
    pair.sharedRoles.forEach((r) => g.roles.add(r));
    pair.sharedFields.forEach((f) => g.fields.add(f));
  }

  return Array.from(groups.entries())
    .map(([root, g]) => {
      const views = Array.from(g.viewIds).map((id) => viewsById.get(id));
      const anchor = views.reduce((best, v) =>
        (degree.get(String(v.id)) || 0) > (degree.get(String(best.id)) || 0) ? v : best
      );
      const avgSimilarityPct = Math.round(
        g.pairs.reduce((acc, p) => acc + p.similarityPct, 0) / g.pairs.length
      );
      return {
        id: `GRP-${root}`,
        projectId: g.projectId,
        size: views.length,
        avgSimilarityPct,
        anchorView: anchor,
        views,
        sharedRoles: Array.from(g.roles),
        sharedFields: Array.from(g.fields).slice(0, 10),
        recommendation:
          views.length > 2
            ? `Consolidar ${views.length} vistas en "${anchor.title}" usando pestañas o filtros por rol/estado.`
            : `Fusionar "${views[0].title}" y "${views[1].title}" o separar claramente su propósito.`
      };
    })
    .sort((a, b) => b.size - a.size || b.avgSimilarityPct - a.avgSimilarityPct);
}
