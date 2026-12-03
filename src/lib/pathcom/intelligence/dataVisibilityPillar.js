import { AUDIT_ATTR_NAMES, SENSITIVE_ATTR_PATTERN, getInterfaceContent, getInterfaceDataUsage, getInterfaceObjective, getProjectId, getTableAttrs, getTableName, isAnalyticalTable, jaccard, norm, splitRoleLabels, tokenize } from './shared.js';

function classifyAttributeImportance(attr) {
  const name = String(attr?.name || '');
  const low = norm(name);
  const type = String(attr?.type || '').toUpperCase();

  if (!low || SENSITIVE_ATTR_PATTERN.test(low)) {
    return { important: false, category: 'internal', reason: 'Dato interno sensible/seguridad' };
  }
  if (attr.isPrimary && /^id$/i.test(low)) {
    return { important: false, category: 'pk_internal', reason: 'Identificador técnico interno' };
  }
  if (/(status|estado|cms_state|stage|phase|priority|prioridad|severity|is_active|is_published|verified)/i.test(low)) {
    return { important: true, category: 'estado', reason: 'Estado / prioridad operativa visible al usuario' };
  }
  if (/(total|amount|price|precio|monto|balance|saldo|credit|stock|qty|quantity|cantidad|score|rating|progress|progreso|duration|percent|porcentaje)/i.test(low)) {
    return { important: true, category: 'metrica', reason: 'Métrica, importe o indicador clave de decisión' };
  }
  if (/(created_at|updated_at|approved_at|recorded_at|published_at|due_date|fecha|date)/i.test(low) || /DATE|TIMESTAMP/.test(type)) {
    return { important: true, category: 'trazabilidad', reason: 'Fecha / trazabilidad relevante para control SLA' };
  }
  if (/(name|nombre|title|titulo|email|correo|phone|telefono|code|codigo|number|role|rol|category|categoria|module|modulo|summary|resumen|description|descripcion|feedback|client|company)/i.test(low)) {
    return { important: true, category: 'negocio', reason: 'Atributo descriptivo o identificador legible de negocio' };
  }
  if (attr.foreignKey) {
    return { important: true, category: 'relacion', reason: 'Relación con entidad vinculada visible para contexto' };
  }
  if (!attr.isNullable && !AUDIT_ATTR_NAMES.has(low)) {
    return { important: true, category: 'obligatorio', reason: 'Campo obligatorio (NOT NULL) registrado en el modelo' };
  }
  return { important: false, category: 'secundario', reason: 'Campo auxiliar' };
}

function findBestInterfaceForAttribute(table, attr, projectInterfaces) {
  if (!projectInterfaces.length) return null;
  const tableId = String(table.id || '');
  const linkedInterfaceId = table.linkedInterface ?? table.linked_interface_id ?? null;
  const linkedStoryId = table.linkedStory ?? table.linked_story_id ?? null;
  const tableTokens = new Set([...tokenize(getTableName(table)), ...tokenize(table.name), ...tokenize(table.module)]);
  const attrTokens = new Set(tokenize(attr.name));

  let best = null;
  let bestScore = -1;

  for (const iface of projectInterfaces) {
    let score = 0;
    const ifaceStory = iface.linkedStory ?? iface.linked_story_id ?? null;
    if (linkedInterfaceId && String(iface.id) === String(linkedInterfaceId)) score += 60;
    if (linkedStoryId && ifaceStory && String(ifaceStory) === String(linkedStoryId)) score += 30;
    if (table.module && iface.module && norm(table.module) === norm(iface.module)) score += 22;

    const usage = getInterfaceDataUsage(iface);
    if (usage.some((u) => norm(u.tableName) === norm(getTableName(table)) || (tableId && String(u.tableId) === tableId))) {
      score += 28;
    }

    const ifaceTokens = new Set([
      ...tokenize(iface.title),
      ...tokenize(getInterfaceObjective(iface)),
      ...tokenize(getInterfaceContent(iface))
    ]);
    score += Math.round(jaccard(tableTokens, ifaceTokens) * 25);
    score += Math.round(jaccard(attrTokens, ifaceTokens) * 20);

    if (score > bestScore) {
      bestScore = score;
      best = iface;
    }
  }

  return best && bestScore >= 12 ? { interface: best, confidence: Math.min(99, bestScore) } : null;
}

export function analyzeDataVisibilityPillar({ dataModels, interfaces }) {
  const usageIndex = new Map();
  const projectUsageIndex = new Map();
  const projectInterfacesMap = new Map();
  const interfacesWithoutDataUsage = [];

  for (const iface of interfaces) {
    const pid = getProjectId(iface);
    if (!projectInterfacesMap.has(pid)) projectInterfacesMap.set(pid, []);
    projectInterfacesMap.get(pid).push(iface);

    const usage = getInterfaceDataUsage(iface);
    if (usage.length === 0) {
      interfacesWithoutDataUsage.push({
        id: iface.id,
        projectId: pid,
        title: iface.title,
        module: iface.module || 'General',
        roles: iface.roles || [],
        linkedStory: iface.linkedStory || null
      });
    }

    for (const u of usage) {
      const colKey = `${norm(u.tableName)}.${norm(u.attribute)}`;
      const scopedKey = `${pid}::${colKey}`;
      if (!usageIndex.has(colKey)) usageIndex.set(colKey, []);
      usageIndex.get(colKey).push(iface);
      if (!projectUsageIndex.has(scopedKey)) projectUsageIndex.set(scopedKey, []);
      projectUsageIndex.get(scopedKey).push(iface);
    }
  }

  let totalImportantAttrs = 0;
  let exposedImportantAttrs = 0;
  const unexposedImportantFields = [];
  const tableCoverage = [];

  for (const table of dataModels) {
    if (isAnalyticalTable(table)) continue;
    const pid = getProjectId(table);
    const tName = getTableName(table);
    const attrs = getTableAttrs(table);
    const projIfaces = projectInterfacesMap.get(pid) || interfaces;

    let tableImportant = 0;
    let tableExposed = 0;

    for (const attr of attrs) {
      const cls = classifyAttributeImportance(attr);
      if (!cls.important) continue;

      totalImportantAttrs += 1;
      tableImportant += 1;

      const bareTable = norm(tName).includes('.') ? norm(tName).split('.')[1] : norm(tName);
      const scopedKey = `${pid}::${norm(tName)}.${norm(attr.name)}`;
      const bareScopedKey = `${pid}::${bareTable}.${norm(attr.name)}`;
      const globalKey = `${norm(tName)}.${norm(attr.name)}`;

      const boundIfaces =
        projectUsageIndex.get(scopedKey) ||
        projectUsageIndex.get(bareScopedKey) ||
        usageIndex.get(globalKey) ||
        [];

      if (boundIfaces.length > 0) {
        exposedImportantAttrs += 1;
        tableExposed += 1;
        continue;
      }

      const attrLow = norm(attr.name);
      const mentionedInText = projIfaces.some((iface) =>
        norm(`${iface.title} ${getInterfaceContent(iface)} ${getInterfaceObjective(iface)}`).includes(attrLow)
      );
      const match = findBestInterfaceForAttribute(table, attr, projIfaces);

      unexposedImportantFields.push({
        id: `${table.id}::${attr.id || attr.name}`,
        projectId: pid,
        dataModelId: table.id,
        tableName: tName,
        tableLabel: table.name || tName,
        module: table.module || 'General',
        attributeId: attr.id || attr.name,
        attribute: attr.name,
        dataType: attr.type,
        isPrimary: attr.isPrimary,
        foreignKey: attr.foreignKey || null,
        category: cls.category,
        importanceReason: cls.reason,
        mentionedInTextOnly: mentionedInText,
        suggestedInterface: match
          ? {
              id: match.interface.id,
              title: match.interface.title,
              module: match.interface.module || null,
              roles: match.interface.roles || [],
              confidence: match.confidence
            }
          : null
      });
    }

    tableCoverage.push({
      id: table.id,
      projectId: pid,
      tableName: tName,
      tableLabel: table.name || tName,
      importantCount: tableImportant,
      exposedCount: tableExposed,
      coveragePct: tableImportant > 0 ? Math.round((tableExposed / tableImportant) * 100) : 100
    });
  }

  const categoryPriority = { estado: 0, metrica: 1, negocio: 2, trazabilidad: 3, obligatorio: 4, relacion: 5 };
  unexposedImportantFields.sort((a, b) => {
    const pa = categoryPriority[a.category] ?? 9;
    const pb = categoryPriority[b.category] ?? 9;
    if (pa !== pb) return pa - pb;
    return (b.suggestedInterface?.confidence || 0) - (a.suggestedInterface?.confidence || 0);
  });

  const dataCoveragePct =
    totalImportantAttrs > 0 ? Math.round((exposedImportantAttrs / totalImportantAttrs) * 100) : 100;

  return {
    totalImportantAttrs,
    exposedImportantAttrs,
    unexposedCount: unexposedImportantFields.length,
    unexposedImportantFields,
    interfacesWithoutDataUsage,
    tableCoverage: tableCoverage.sort((a, b) => a.coveragePct - b.coveragePct),
    dataCoveragePct,
    roleDataExposure: analyzeRoleDataExposure({ interfaces })
  };
}

function analyzeRoleDataExposure({ interfaces }) {
  const byRole = new Map();
  for (const iface of interfaces) {
    const pid = getProjectId(iface);
    const roles = Array.isArray(iface.roles) ? iface.roles : splitRoleLabels(iface.role);
    const usage = getInterfaceDataUsage(iface);
    for (const role of roles) {
      const k = `${pid}::${norm(role)}`;
      if (!byRole.has(k)) {
        byRole.set(k, { projectId: pid, roleName: role, interfaceIds: new Set(), fields: new Set(), tables: new Set() });
      }
      const entry = byRole.get(k);
      entry.interfaceIds.add(iface.id);
      for (const u of usage) {
        entry.fields.add(`${norm(u.tableName)}.${norm(u.attribute)}`);
        entry.tables.add(norm(u.tableName));
      }
    }
  }
  return Array.from(byRole.values())
    .map((e) => ({
      projectId: e.projectId,
      roleName: e.roleName,
      interfaceCount: e.interfaceIds.size,
      fieldsCount: e.fields.size,
      tablesCount: e.tables.size
    }))
    .sort((a, b) => a.fieldsCount - b.fieldsCount || b.interfaceCount - a.interfaceCount);
}
