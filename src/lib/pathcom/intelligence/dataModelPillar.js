import { matchesTableName, parseForeignKeyRef, resolveTableRelationships } from '../../../utils/dataModelBoardLayout.js';
import { AUDIT_ATTR_NAMES, clampScore, getInterfaceDataUsage, getProjectId, getTableAttrs, getTableName, isAnalyticalTable, jaccard, norm, splitSchemaName } from './shared.js';

function inferTargetTableForColumn(colName, candidateTables = [], currentTableId) {
  const low = norm(colName);
  if (!low.endsWith('_id') || low === 'id' || low === 'external_ref_id') return null;

  const base = low.slice(0, -3);
  const aliases = [base, `${base}s`, `${base}es`];
  if (base === 'user' || base === 'owner' || base === 'author' || base === 'reviewer' || base === 'validator') {
    aliases.push('portal_users', 'users', 'actors');
  }
  if (base === 'story' || base === 'linked_story') aliases.push('stories');
  if (base === 'category') aliases.push('categories');
  if (base === 'interface' || base === 'linked_interface') aliases.push('interfaces');
  if (base === 'data_model' || base === 'model') aliases.push('data_models');

  for (const cand of candidateTables) {
    if (String(cand.id) === String(currentTableId)) continue;
    if (isAnalyticalTable(cand)) continue;
    const { bare } = splitSchemaName(getTableName(cand));
    if (aliases.includes(bare)) {
      const pk = getTableAttrs(cand).find((a) => a.isPrimary) || { name: 'id' };
      return {
        tableId: cand.id,
        tableName: getTableName(cand),
        targetCol: pk.name || 'id'
      };
    }
  }
  return null;
}

const COPY_SUFFIX = /^(.+?)_(copia|copy|old|bak|backup|tmp|temp|test|prueba|v\d+|\d+)$/;

function singularize(word) {
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(ses|xes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (/s$/.test(word) && !/ss$/.test(word)) return word.slice(0, -1);
  return word;
}

function businessColumns(table) {
  return new Set(
    table.attributes
      .filter((a) => !a.isPrimary && !AUDIT_ATTR_NAMES.has(norm(a.name)))
      .map((a) => norm(a.name))
  );
}

// Relación 1:1 por extensión (users ↔ user_profiles con user_id) no es redundancia.
function referencesEachOther(a, b, relations) {
  return relations.some(
    (r) =>
      (r.sourceTableId === String(a.id) && r.targetTableId === String(b.id)) ||
      (r.sourceTableId === String(b.id) && r.targetTableId === String(a.id))
  );
}

function detectRedundantTables({ normalizedTables, relations, interfaces }) {
  const operational = normalizedTables.filter((t) => !isAnalyticalTable(t));
  const inboundRefs = new Map();
  for (const r of relations) {
    if (!inboundRefs.has(r.sourceTableId)) inboundRefs.set(r.sourceTableId, []);
    inboundRefs.get(r.sourceTableId).push(r);
  }

  const uiRefs = new Map();
  for (const iface of interfaces) {
    const seen = new Set();
    for (const u of getInterfaceDataUsage(iface)) {
      const key = u.tableId ? `id::${u.tableId}` : `name::${getProjectId(iface)}::${splitSchemaName(u.tableName).bare}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!uiRefs.has(key)) uiRefs.set(key, []);
      uiRefs.get(key).push({ id: iface.id, title: iface.title });
    }
  }
  const uiRefsOf = (t) => {
    const byId = uiRefs.get(`id::${t.id}`) || [];
    const byName = uiRefs.get(`name::${t.projectId}::${splitSchemaName(t.tableName).bare}`) || [];
    const merged = new Map([...byId, ...byName].map((i) => [String(i.id), i]));
    return Array.from(merged.values());
  };

  const weight = (t) =>
    (inboundRefs.get(String(t.id))?.length || 0) * 3 +
    uiRefsOf(t).length * 2 +
    t.attributes.length +
    (COPY_SUFFIX.test(splitSchemaName(t.tableName).bare) ? -50 : 0);

  const findings = [];
  const seenPairs = new Set();
  const flaggedRedundant = new Set();

  const pushFinding = (a, b, kind, confidence, reason) => {
    const pairKey = [a.id, b.id].map(String).sort().join('|');
    if (seenPairs.has(pairKey)) return;
    if (referencesEachOther(a, b, relations)) return;
    seenPairs.add(pairKey);

    const [canonical, redundant] = weight(a) >= weight(b) ? [a, b] : [b, a];
    if (flaggedRedundant.has(String(redundant.id))) return;
    flaggedRedundant.add(String(redundant.id));

    const canonCols = businessColumns(canonical);
    const redCols = businessColumns(redundant);
    const shared = [...redCols].filter((c) => canonCols.has(c));
    const onlyInRedundant = [...redCols].filter((c) => !canonCols.has(c));
    const inbound = (inboundRefs.get(String(redundant.id)) || []).map((r) => ({
      tableId: r.targetTableId,
      tableName: normalizedTables.find((t) => String(t.id) === r.targetTableId)?.tableName || r.targetTableId,
      column: r.targetCol || null
    }));
    const ui = uiRefsOf(redundant);
    const safeToDeprecate = inbound.length === 0 && ui.length === 0 && onlyInRedundant.length === 0;
    const canonicalPk = canonical.attributes.find((a) => a.isPrimary)?.name || 'id';
    const fkRepoints = inbound.map((ref) => ({
      dataModelId: ref.tableId,
      tableName: ref.tableName,
      attribute: ref.column,
      foreignKey: `${canonical.tableName}(${canonicalPk})`
    }));

    const steps = [];
    if (onlyInRedundant.length) steps.push(`migrar columnas ${onlyInRedundant.slice(0, 5).join(', ')} a ${canonical.tableName}`);
    if (inbound.length) steps.push(`repuntar ${inbound.length} FK(s) hacia ${canonical.tableName}`);
    if (ui.length) steps.push(`cambiar ${ui.length} interfaz(es) para leer de ${canonical.tableName}`);

    findings.push({
      id: `RTB-${redundant.id}`,
      projectId: redundant.projectId,
      kind,
      confidence,
      reason,
      canonical: { id: canonical.id, tableName: canonical.tableName, label: canonical.name || canonical.tableName },
      redundant: { id: redundant.id, tableName: redundant.tableName, label: redundant.name || redundant.tableName },
      sharedColumns: shared.slice(0, 10),
      onlyInRedundant,
      inboundReferences: inbound,
      uiReferences: ui,
      safeToDeprecate,
      fkRepoints,
      // Solo FKs entrantes: Pathcom puede repuntarlas y retirar la tabla sin intervención manual.
      autoMigratable: !safeToDeprecate && ui.length === 0 && onlyInRedundant.length === 0 && fkRepoints.every((r) => r.attribute),
      recommendation: safeToDeprecate
        ? `Marcar ${redundant.tableName} como obsoleta: ${canonical.tableName} ya cubre sus datos y nada la referencia.`
        : `Antes de retirar ${redundant.tableName}: ${steps.join('; ')}.`
    });
  };

  const byProject = new Map();
  for (const t of operational) {
    if (!byProject.has(t.projectId)) byProject.set(t.projectId, []);
    byProject.get(t.projectId).push(t);
  }

  for (const list of byProject.values()) {
    const byBare = new Map();
    const bySingular = new Map();
    for (const t of list) {
      const { bare } = splitSchemaName(t.tableName);
      if (!byBare.has(bare)) byBare.set(bare, []);
      byBare.get(bare).push(t);
      const sing = singularize(bare);
      if (!bySingular.has(sing)) bySingular.set(sing, []);
      bySingular.get(sing).push(t);
    }

    for (const t of list) {
      const match = splitSchemaName(t.tableName).bare.match(COPY_SUFFIX);
      if (!match) continue;
      const base = (byBare.get(match[1]) || bySingular.get(singularize(match[1])) || []).find((c) => c.id !== t.id);
      if (base) pushFinding(base, t, 'copia', 'alta', `"${t.tableName}" parece una copia/versión de "${base.tableName}".`);
    }

    for (const group of byBare.values()) {
      for (let i = 1; i < group.length; i += 1) {
        pushFinding(group[0], group[i], 'mismo_nombre', 'alta', `"${group[0].tableName}" y "${group[i].tableName}" tienen el mismo nombre en distintos esquemas.`);
      }
    }

    for (const group of bySingular.values()) {
      const distinct = group.filter(
        (t, idx) => group.findIndex((o) => splitSchemaName(o.tableName).bare === splitSchemaName(t.tableName).bare) === idx
      );
      for (let i = 1; i < distinct.length; i += 1) {
        pushFinding(distinct[0], distinct[i], 'singular_plural', 'media', `"${distinct[0].tableName}" y "${distinct[i].tableName}" nombran la misma entidad en singular y plural.`);
      }
    }

    const prepared = list.map((t) => ({ t, cols: businessColumns(t) })).filter((p) => p.cols.size >= 3);
    for (let i = 0; i < prepared.length; i += 1) {
      for (let j = i + 1; j < prepared.length; j += 1) {
        const sim = jaccard(prepared[i].cols, prepared[j].cols);
        if (sim < 0.75) continue;
        pushFinding(
          prepared[i].t,
          prepared[j].t,
          'columnas_equivalentes',
          sim >= 0.9 ? 'alta' : 'media',
          `"${prepared[i].t.tableName}" y "${prepared[j].t.tableName}" comparten ${Math.round(sim * 100)}% de sus columnas.`
        );
      }
    }
  }

  const confidenceRank = { alta: 0, media: 1 };
  return findings.sort(
    (a, b) =>
      Number(b.safeToDeprecate) - Number(a.safeToDeprecate) ||
      confidenceRank[a.confidence] - confidenceRank[b.confidence]
  );
}

export function analyzeDataModelPillar({ dataModels, interfaces }) {
  const normalizedTables = dataModels.map((t) => ({
    ...t,
    projectId: getProjectId(t),
    tableName: getTableName(t),
    attributes: getTableAttrs(t)
  }));

  const relations = resolveTableRelationships(normalizedTables);
  const connectedIds = new Set();
  relations.forEach((r) => {
    connectedIds.add(String(r.sourceTableId));
    connectedIds.add(String(r.targetTableId));
  });

  const referencedByInterface = new Set();
  for (const iface of interfaces) {
    for (const u of getInterfaceDataUsage(iface)) {
      if (u.tableId) referencedByInterface.add(String(u.tableId));
      referencedByInterface.add(`${getProjectId(iface)}::${norm(u.tableName)}`);
    }
  }

  const byProject = new Map();
  normalizedTables.forEach((t) => {
    if (!byProject.has(t.projectId)) byProject.set(t.projectId, []);
    byProject.get(t.projectId).push(t);
  });

  const tablesWithoutPrimaryKey = [];
  const unresolvedForeignKeys = [];
  const inferredMissingForeignKeys = [];
  const isolatedTables = [];
  const missingAuditColumns = [];
  const colOccurrences = new Map();

  for (const table of normalizedTables) {
    const attrs = table.attributes;
    const sameProjectTables = byProject.get(table.projectId) || normalizedTables;

    if (!attrs.some((a) => a.isPrimary)) {
      const candidatePk = attrs.find((a) => /^id$/i.test(a.name)) || attrs[0] || null;
      tablesWithoutPrimaryKey.push({
        projectId: table.projectId,
        dataModelId: table.id,
        tableName: table.tableName,
        tableLabel: table.name,
        suggestedPkAttribute: candidatePk?.name || null
      });
    }

    const attrNamesLow = new Set(attrs.map((a) => norm(a.name)));
    if (!attrNamesLow.has('created_at') && !attrNamesLow.has('updated_at')) {
      missingAuditColumns.push({
        projectId: table.projectId,
        dataModelId: table.id,
        tableName: table.tableName,
        tableLabel: table.name
      });
    }

    for (const attr of attrs) {
      if (attr.foreignKey) {
        const parsed = parseForeignKeyRef(attr.foreignKey);
        const found = parsed
          ? sameProjectTables.some((cand) => cand.id !== table.id && matchesTableName(cand, parsed.sourceTable)) ||
            normalizedTables.some((cand) => cand.id !== table.id && matchesTableName(cand, parsed.sourceTable))
          : false;
        if (!found) {
          unresolvedForeignKeys.push({
            projectId: table.projectId,
            dataModelId: table.id,
            tableName: table.tableName,
            attribute: attr.name,
            foreignKey: attr.foreignKey
          });
        }
      } else if (!isAnalyticalTable(table)) {
        const inferred = inferTargetTableForColumn(attr.name, sameProjectTables, table.id);
        if (inferred) {
          inferredMissingForeignKeys.push({
            id: `${table.id}::${attr.name}`,
            projectId: table.projectId,
            dataModelId: table.id,
            tableName: table.tableName,
            tableLabel: table.name,
            attributeId: attr.id || attr.name,
            attribute: attr.name,
            suggestedForeignKey: `${inferred.tableName}(${inferred.targetCol})`,
            targetTableName: inferred.tableName,
            targetTableId: inferred.tableId
          });
        }
      }

      if (!attr.isPrimary && !attr.foreignKey && !AUDIT_ATTR_NAMES.has(norm(attr.name)) && !/_id$/i.test(attr.name)) {
        const colGroupKey = `${table.projectId}::${norm(attr.name)}`;
        if (!colOccurrences.has(colGroupKey)) {
          colOccurrences.set(colGroupKey, { projectId: table.projectId, column: attr.name, tables: new Set() });
        }
        colOccurrences.get(colGroupKey).tables.add(table.tableName);
      }
    }

    const isLinkedUi =
      Boolean(table.linkedInterface || table.linked_interface_id || table.linkedStory || table.linked_story_id) ||
      referencedByInterface.has(String(table.id)) ||
      referencedByInterface.has(`${table.projectId}::${norm(table.tableName)}`);

    if (!connectedIds.has(String(table.id)) && !isLinkedUi && !isAnalyticalTable(table)) {
      isolatedTables.push({
        projectId: table.projectId,
        dataModelId: table.id,
        tableName: table.tableName,
        tableLabel: table.name,
        module: table.module || 'General'
      });
    }
  }

  const repeatedColumnsCandidates = Array.from(colOccurrences.values())
    .filter((entry) => entry.tables.size >= 4 && !['name', 'title', 'status', 'description', 'notes'].includes(norm(entry.column)))
    .map((entry) => ({
      projectId: entry.projectId,
      column: entry.column,
      tableCount: entry.tables.size,
      tables: Array.from(entry.tables).slice(0, 6)
    }));

  const totalTbls = Math.max(1, normalizedTables.length);
  const pkCoverageRatio = (normalizedTables.length - tablesWithoutPrimaryKey.length) / totalTbls;
  const candidateFksTotal = relations.length + unresolvedForeignKeys.length + inferredMissingForeignKeys.length;
  const fkIntegrityRatio = candidateFksTotal > 0 ? relations.length / candidateFksTotal : 1;
  const connectednessRatio = (normalizedTables.length - isolatedTables.length) / totalTbls;
  const auditTraceRatio = (normalizedTables.length - missingAuditColumns.length) / totalTbls;
  const redundantTables = detectRedundantTables({ normalizedTables, relations, interfaces });
  const nonRedundantRatio = 1 - Math.min(1, redundantTables.length / totalTbls);

  const schemaHealthScore =
    normalizedTables.length === 0
      ? 100
      : clampScore(
          pkCoverageRatio * 30 +
            fkIntegrityRatio * 25 +
            connectednessRatio * 20 +
            auditTraceRatio * 10 +
            nonRedundantRatio * 15
        );

  return {
    totalTables: normalizedTables.length,
    totalAttributes: normalizedTables.reduce((acc, t) => acc + t.attributes.length, 0),
    relationsCount: relations.length,
    tablesWithoutPrimaryKey,
    unresolvedForeignKeys,
    inferredMissingForeignKeys,
    isolatedTables,
    missingAuditColumns,
    repeatedColumnsCandidates,
    redundantTables,
    analyticalTablesCount: normalizedTables.filter(isAnalyticalTable).length,
    suggestedIndexes: suggestIndexes(dataModels),
    schemaHealthScore
  };
}

function suggestIndexes(dataModels) {
  const suggestions = [];
  for (const table of dataModels) {
    const tName = getTableName(table);
    const bare = tName.includes('.') ? tName.split('.').pop() : tName;
    for (const attr of getTableAttrs(table)) {
      if (attr.isPrimary) continue;
      const isRelation = Boolean(attr.foreignKey) || /_id$/i.test(attr.name);
      const isFilter = /^(status|estado|cms_state|stage|created_at|fecha)$/i.test(attr.name);
      if (!isRelation && !isFilter) continue;
      suggestions.push({
        id: `IDX-${table.id}-${attr.name}`,
        projectId: getProjectId(table),
        dataModelId: table.id,
        tableName: tName,
        attribute: attr.name,
        reason: isRelation ? 'Columna de relación usada en JOINs' : 'Columna de filtro/agrupación para reportes y KPIs',
        sql: `CREATE INDEX IF NOT EXISTS idx_${norm(bare)}_${norm(attr.name)} ON ${tName} (${attr.name});`
      });
    }
  }
  return suggestions.slice(0, 30);
}
