import {
  matchesTableName,
  parseForeignKeyRef,
  resolveTableRelationships
} from '../../utils/dataModelBoardLayout.js';

const STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'en', 'con', 'por', 'para',
  'del', 'al', 'y', 'o', 'a', 'se', 'su', 'sus', 'que', 'como', 'sin', 'sobre', 'vista',
  'pantalla', 'modulo', 'interfaz', 'tabla', 'registro', 'datos', 'usuario', 'usuarios'
]);

const SENSITIVE_ATTR_PATTERN = /(password|pass_hash|secret|token|salt|api_key|private_key|credential)/i;
const AUDIT_ATTR_NAMES = new Set(['created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by']);

function norm(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function tokenize(val) {
  return norm(val)
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

function jaccard(setA, setB) {
  if (!setA.size && !setB.size) return 0;
  let inter = 0;
  for (const item of setA) {
    if (setB.has(item)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function splitRoleLabels(rawRole) {
  if (Array.isArray(rawRole)) {
    return rawRole.flatMap((r) => splitRoleLabels(r));
  }
  const clean = String(rawRole || '').trim();
  if (!clean) return [];
  if (clean.includes(',')) {
    return clean.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [clean];
}

function getInterfaceObjective(iface) {
  return iface?.fields?.objetivo ?? iface?.objective ?? '';
}

function getInterfaceContent(iface) {
  return iface?.fields?.contenido ?? iface?.content ?? '';
}

function getInterfaceRules(iface) {
  return iface?.fields?.reglas ?? iface?.rules ?? '';
}

function getInterfaceDataUsage(iface) {
  const list = Array.isArray(iface?.dataUsage)
    ? iface.dataUsage
    : (Array.isArray(iface?.interface_data_usage) ? iface.interface_data_usage : []);
  return list
    .map((u) => ({
      tableId: u.tableId ?? u.data_model_id ?? null,
      tableName: u.tableName ?? u.table_name ?? '',
      attribute: u.attribute ?? u.attribute_name ?? '',
      schema: u.schema ?? u.schema_name ?? 'public',
      type: u.type ?? u.data_type ?? '',
      isPrimary: Boolean(u.isPrimary ?? u.is_primary),
      foreignKey: u.foreignKey ?? u.foreign_key ?? null
    }))
    .filter((u) => u.tableName && u.attribute);
}

function getTableName(table) {
  return table?.tableName ?? table?.table_name ?? '';
}

function getTableAttrs(table) {
  const list = Array.isArray(table?.attributes)
    ? table.attributes
    : (Array.isArray(table?.data_model_attributes) ? table.data_model_attributes : []);
  return list.map((a) => ({
    id: a.id,
    name: a.name || '',
    type: a.type ?? a.data_type ?? 'TEXT',
    isPrimary: Boolean(a.isPrimary ?? a.is_primary),
    isNullable: a.isNullable !== undefined ? Boolean(a.isNullable) : Boolean(a.is_nullable),
    isUnique: Boolean(a.isUnique ?? a.is_unique),
    foreignKey: a.foreignKey ?? a.foreign_key ?? null,
    defaultValue: a.defaultValue ?? a.default_value ?? null,
    description: a.description || ''
  }));
}

const ANALYTICAL_SCHEMAS = new Set(['bi', 'dw', 'olap', 'mart', 'analytics', 'reporting', 'staging', 'stg']);
const ANALYTICAL_PREFIX = /^(dim|fact|agg|stg|mv|vw)_/;

function splitSchemaName(tableName) {
  const low = norm(tableName);
  const dot = low.lastIndexOf('.');
  return dot >= 0
    ? { schema: low.slice(0, dot), bare: low.slice(dot + 1) }
    : { schema: 'public', bare: low };
}

// Las tablas del esquema analítico (modelo estrella) copian claves del modelo operativo por diseño:
// no llevan FKs hacia él, no se exponen en pantallas operativas y no son "duplicados" de sus fuentes.
function isAnalyticalTable(table) {
  const { schema, bare } = splitSchemaName(getTableName(table));
  return ANALYTICAL_SCHEMAS.has(schema) || ANALYTICAL_PREFIX.test(bare);
}

function isDeprecatedTable(table) {
  return /obsolet|deprec|archiv|inactiv|baja|eliminad/i.test(String(table?.status || ''));
}

function getProjectId(item, fallback = 'default') {
  return item?.projectId ?? item?.project_id ?? fallback;
}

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

function analyzeRolesPillar({ actors, stories, interfaces }) {
  const actorMap = new Map();
  const actorsByProject = new Map();

  for (const a of actors) {
    const pid = getProjectId(a);
    const key = `${pid}::${norm(a.name)}`;
    const normalizedActor = {
      id: a.id,
      projectId: pid,
      name: a.name,
      category: a.category || 'Operativo',
      permissionLevel: a.permissionLevel ?? a.permission_level ?? '',
      systemAreas: Array.isArray(a.systemAreas ?? a.system_areas) ? (a.systemAreas ?? a.system_areas) : [],
      assignedWorker: a.assignedWorker ?? a.assigned_worker ?? '',
      assignedWorkerName: a.assignedWorkerName ?? a.assigned_worker_name ?? '',
      status: a.status || 'Activo',
      description: a.description || '',
      storyIds: [],
      interfaceIds: []
    };
    actorMap.set(key, normalizedActor);
    if (!actorsByProject.has(pid)) actorsByProject.set(pid, []);
    actorsByProject.get(pid).push(normalizedActor);
  }

  const ghostMap = new Map();
  const registerUsage = (pid, roleName, kind, sourceItem) => {
    const trimmed = String(roleName || '').trim();
    if (!trimmed) return;
    const k = `${pid}::${norm(trimmed)}`;
    const matched = actorMap.get(k);
    if (matched) {
      if (kind === 'story' && !matched.storyIds.includes(sourceItem.id)) matched.storyIds.push(sourceItem.id);
      if (kind === 'interface' && !matched.interfaceIds.includes(sourceItem.id)) matched.interfaceIds.push(sourceItem.id);
      return;
    }

    if (!ghostMap.has(k)) {
      ghostMap.set(k, {
        key: k,
        projectId: pid,
        roleName: trimmed,
        usedInInterfaces: [],
        usedInStories: [],
        suggestedActor: {
          projectId: pid,
          name: trimmed,
          category: 'Operativo',
          permissionLevel: 'Operación Estándar',
          systemAreas: [],
          description: `Rol detectado automáticamente en ${kind === 'interface' ? 'interfaces UI' : 'historias de usuario'}.`,
          status: 'Activo'
        }
      });
    }
    const ghost = ghostMap.get(k);
    if (kind === 'interface') {
      ghost.usedInInterfaces.push({ id: sourceItem.id, title: sourceItem.title, module: sourceItem.module || null });
      if (sourceItem.module && !ghost.suggestedActor.systemAreas.includes(sourceItem.module)) {
        ghost.suggestedActor.systemAreas.push(sourceItem.module);
      }
    } else {
      ghost.usedInStories.push({ id: sourceItem.id, module: sourceItem.module || null, action: sourceItem.action || '' });
      if (sourceItem.module && !ghost.suggestedActor.systemAreas.includes(sourceItem.module)) {
        ghost.suggestedActor.systemAreas.push(sourceItem.module);
      }
    }
  };

  for (const st of stories) {
    const pid = getProjectId(st);
    for (const r of splitRoleLabels(st.role)) {
      registerUsage(pid, r, 'story', st);
    }
  }
  for (const iface of interfaces) {
    const pid = getProjectId(iface);
    const roles = Array.isArray(iface.roles) ? iface.roles : splitRoleLabels(iface.role);
    for (const r of roles) {
      registerUsage(pid, r, 'interface', iface);
    }
  }

  const normalizedActors = Array.from(actorMap.values()).map((a) => ({
    ...a,
    storyCount: a.storyIds.length,
    interfaceCount: a.interfaceIds.length
  }));

  const ghostRoles = Array.from(ghostMap.values());
  const orphanActors = normalizedActors.filter((a) => a.storyCount === 0 && a.interfaceCount === 0);
  const incompleteActors = normalizedActors.filter(
    (a) => !a.permissionLevel || !a.systemAreas.length || !a.description
  );

  const overlappingRoles = [];
  for (const [pid, list] of actorsByProject.entries()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const nameSim = jaccard(new Set(tokenize(a.name)), new Set(tokenize(b.name)));
        const areasA = new Set(a.systemAreas.map(norm));
        const areasB = new Set(b.systemAreas.map(norm));
        const areaSim = areasA.size && areasB.size ? jaccard(areasA, areasB) : 0;
        if (nameSim >= 0.65 || (areaSim >= 0.85 && norm(a.permissionLevel) === norm(b.permissionLevel) && areasA.size >= 2)) {
          overlappingRoles.push({
            projectId: pid,
            actorA: { id: a.id, name: a.name, permissionLevel: a.permissionLevel },
            actorB: { id: b.id, name: b.name, permissionLevel: b.permissionLevel },
            reason:
              nameSim >= 0.65
                ? 'Nombres altamente similares (posible rol duplicado)'
                : 'Mismas áreas del sistema y nivel de permiso (candidatos a consolidación)'
          });
        }
      }
    }
  }

  const totalRolesCount = normalizedActors.length + ghostRoles.length;
  const formalCoverageRatio = totalRolesCount > 0 ? normalizedActors.length / totalRolesCount : 1;
  const activeActorRatio =
    normalizedActors.length > 0
      ? (normalizedActors.length - orphanActors.length) / normalizedActors.length
      : (ghostRoles.length > 0 ? 0 : 1);
  const qualityIssuesRatio =
    normalizedActors.length > 0
      ? Math.min(1, (overlappingRoles.length + incompleteActors.length * 0.5) / normalizedActors.length)
      : 0;
  const score =
    totalRolesCount === 0
      ? 100
      : clampScore(formalCoverageRatio * 45 + activeActorRatio * 35 + (1 - qualityIssuesRatio) * 20);

  return {
    totalActors: normalizedActors.length,
    actors: normalizedActors,
    ghostRoles,
    orphanActors,
    incompleteActors,
    overlappingRoles,
    rolesHealthScore: score
  };
}

function analyzeViewsRedundancyPillar({ interfaces }) {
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

function analyzeDataVisibilityPillar({ dataModels, interfaces }) {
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
    dataCoveragePct
  };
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

function analyzeDataModelPillar({ dataModels, interfaces }) {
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

function analyzeBusinessIntelligencePillar({
  stories,
  interfaces,
  dataModels,
  formaliaSessions = [],
  pathLogs = [],
  marketPaths = [],
  inboxItems = [],
  rolesGovernance,
  viewRedundancies,
  dataVisibility,
  dataModelHealth
}) {
  const completedStories = stories.filter((s) => /complet|aprob|hecho|done/i.test(String(s.status || ''))).length;
  const storiesCompletionPct = stories.length ? Math.round((completedStories / stories.length) * 100) : 0;

  const approvedInterfaces = interfaces.filter((i) => /aprob|live|producc/i.test(String(i.status || ''))).length;
  const interfacesApprovalPct = interfaces.length ? Math.round((approvedInterfaces / interfaces.length) * 100) : 0;

  const analyticalIfaces = interfaces.filter(isAnalyticalInterface);
  const analyticalBoundFields = new Set(
    analyticalIfaces.flatMap((iface) =>
      getInterfaceDataUsage(iface).map((u) => `${norm(u.tableName)}.${norm(u.attribute)}`)
    )
  );

  const recommendedBiMetrics = [];
  for (const table of dataModels) {
    const tName = getTableName(table);
    const attrs = getTableAttrs(table);
    const pid = getProjectId(table);

    const statusCol = attrs.find((a) => /(status|estado|cms_state|stage|priorit)/i.test(a.name));
    const metricCol = attrs.find((a) =>
      /(total|amount|price|precio|monto|balance|saldo|credit|stock|score|rating|progress|duration|qty|quantity)/i.test(a.name)
    );
    const dateCols = attrs.filter((a) => /(created_at|updated_at|approved_at|recorded_at|due_date|fecha)/i.test(a.name));

    if (statusCol) {
      const covered = analyticalBoundFields.has(`${norm(tName)}.${norm(statusCol.name)}`);
      recommendedBiMetrics.push({
        id: `BI-STATUS-${table.id}`,
        projectId: pid,
        tableName: tName,
        tableLabel: table.name || tName,
        module: table.module || 'General',
        kpiTitle: `Embudo y tasa por estado de ${table.name || tName}`,
        formula: `COUNT(*) GROUP BY ${tName}.${statusCol.name}`,
        sourceColumn: `${tName}.${statusCol.name}`,
        dimensionType: 'Distribución / Embudo',
        coveredInUi: covered
      });
    }
    if (metricCol) {
      const covered = analyticalBoundFields.has(`${norm(tName)}.${norm(metricCol.name)}`);
      recommendedBiMetrics.push({
        id: `BI-METRIC-${table.id}`,
        projectId: pid,
        tableName: tName,
        tableLabel: table.name || tName,
        module: table.module || 'General',
        kpiTitle: `Acumulado y promedio de ${metricCol.name} (${table.name || tName})`,
        formula: `SUM / AVG(${tName}.${metricCol.name})`,
        sourceColumn: `${tName}.${metricCol.name}`,
        dimensionType: 'Rendimiento / Valor',
        coveredInUi: covered
      });
    }
    if (dateCols.length >= 2) {
      const colPair = `${dateCols[0].name} → ${dateCols[1].name}`;
      const covered = dateCols.some((c) => analyticalBoundFields.has(`${norm(tName)}.${norm(c.name)}`));
      recommendedBiMetrics.push({
        id: `BI-SLA-${table.id}`,
        projectId: pid,
        tableName: tName,
        tableLabel: table.name || tName,
        module: table.module || 'General',
        kpiTitle: `Tiempo de ciclo (SLA) en ${table.name || tName}`,
        formula: `AVG(${colPair})`,
        sourceColumn: `${tName}.${dateCols[0].name}`,
        dimensionType: 'Velocidad / SLA',
        coveredInUi: covered
      });
    }
  }

  let totalSteps = 0;
  let manualBottlenecks = 0;
  const bottleneckCanvases = [];
  for (const s of formaliaSessions) {
    const stepsCount = Number(s.steps_count ?? s.process_graph?.steps?.length ?? 0);
    const bottlenecks = Number(
      s.bottlenecks_count ??
        (Array.isArray(s.process_graph?.steps)
          ? s.process_graph.steps.filter((st) => st.is_manual_bottleneck).length
          : 0)
    );
    totalSteps += stepsCount;
    manualBottlenecks += bottlenecks;
    if (bottlenecks > 0) {
      bottleneckCanvases.push({
        session_id: s.session_id || s.id,
        title: s.canvas_title || s.title || s.process_name || 'Lienzo Formalia',
        bottlenecks,
        stepsCount
      });
    }
  }
  const automationOpportunityPct = totalSteps > 0 ? Math.round((manualBottlenecks / totalSteps) * 100) : 0;

  const totalMinutesLogged = pathLogs.reduce((acc, l) => acc + (Number(l.duration_minutes) || 0), 0);
  const validatedMarketCount = marketPaths.filter((m) => m.status === 'VALIDATED' || m.is_patrimonio_validated).length;
  const openBugsCount = inboxItems.filter((i) => i.type === 'bug' && !/resuelto|cerrado|done/i.test(String(i.status || ''))).length;
  const topSuggestions = [...inboxItems]
    .filter((i) => i.type === 'suggestion')
    .sort((a, b) => Number(b.upvotes || 0) - Number(a.upvotes || 0))
    .slice(0, 3)
    .map((s) => ({ id: s.id, title: s.title, upvotes: Number(s.upvotes || 0), projectId: s.project_id }));

  const globalScore = clampScore(
    (rolesGovernance.rolesHealthScore +
      viewRedundancies.viewsEfficiencyScore +
      dataVisibility.dataCoveragePct +
      dataModelHealth.schemaHealthScore) /
      4
  );

  const roleDashboardGaps = analyzeRoleDashboardGaps({ rolesGovernance, interfaces, recommendedBiMetrics });
  const staffing = rolesGovernance.teamStaffing;

  return {
    globalScore,
    kpis: {
      teamSize: staffing?.teamSize || 0,
      staffedRolesPct: staffing?.staffedRolesPct ?? 100,
      decisionRolesWithoutDashboard: roleDashboardGaps.length,
      storiesTotal: stories.length,
      storiesCompleted: completedStories,
      storiesCompletionPct,
      interfacesTotal: interfaces.length,
      interfacesApproved: approvedInterfaces,
      interfacesApprovalPct,
      analyticalInterfacesCount: analyticalIfaces.length,
      pathLogsCount: pathLogs.length,
      totalMinutesLogged,
      validatedMarketCount,
      openBugsCount,
      formaliaCanvasesCount: formaliaSessions.length,
      formaliaTotalSteps: totalSteps,
      formaliaManualBottlenecks: manualBottlenecks,
      automationOpportunityPct
    },
    bottleneckCanvases: bottleneckCanvases.sort((a, b) => b.bottlenecks - a.bottlenecks).slice(0, 5),
    topSuggestions,
    roleDashboardGaps,
    recommendedBiMetrics: recommendedBiMetrics.slice(0, 24),
    uncoveredBiMetricsCount: recommendedBiMetrics.filter((m) => !m.coveredInUi).length
  };
}

function normEmail(val) {
  return String(val || '').trim().toLowerCase();
}

function isInactiveStatus(status) {
  return /inactiv|archiv|deprec|baja/i.test(String(status || ''));
}

function isCompletedStatus(status) {
  return /complet|aprob|hecho|done/i.test(String(status || ''));
}

function isAnalyticalInterface(iface) {
  return /(dashboard|reporte|indicador|metric|kpi|analit|resumen|panel|admin|gerencia|auditor|inteligencia)/i.test(
    `${iface.title} ${iface.module || ''} ${getInterfaceObjective(iface)}`
  );
}

// Roles que toman decisiones necesitan un panel de lectura de KPIs aunque no operen el flujo.
function isDecisionRole(actor) {
  return /(direct|gerenc|gerente|control|supervis|audit|dueñ|duen|owner|admin|jefe|lider|líder)/i.test(
    `${actor.name} ${actor.category} ${actor.permissionLevel}`
  );
}

function analyzeTeamStaffing({ actors, teamMembers }) {
  const activeActors = actors.filter((a) => !isInactiveStatus(a.status));
  const hasTeamData = teamMembers.length > 0;
  const teamEmailsByProject = new Map();
  for (const m of teamMembers) {
    const pid = String(m.projectId || '*');
    if (!teamEmailsByProject.has(pid)) teamEmailsByProject.set(pid, new Set());
    teamEmailsByProject.get(pid).add(normEmail(m.email));
  }
  const isTeamEmail = (pid, email) =>
    teamEmailsByProject.get(String(pid))?.has(email) || teamEmailsByProject.get('*')?.has(email) || false;

  const unstaffedActors = [];
  const staleAssignments = [];
  const assignedEmails = new Set();

  for (const a of activeActors) {
    const email = normEmail(a.assignedWorker);
    if (!email) {
      const candidate = teamMembers.find(
        (m) =>
          (!m.projectId || String(m.projectId) === String(a.projectId)) &&
          norm(m.projectRole) &&
          norm(m.projectRole) === norm(a.name)
      );
      unstaffedActors.push({
        id: a.id,
        projectId: a.projectId,
        name: a.name,
        interfaceCount: a.interfaceCount,
        storyCount: a.storyCount,
        suggestedMember: candidate ? { id: candidate.id, name: candidate.name || candidate.email, email: candidate.email } : null
      });
      continue;
    }
    assignedEmails.add(`${a.projectId}::${email}`);
    assignedEmails.add(`*::${email}`);
    if (hasTeamData && !isTeamEmail(a.projectId, email)) {
      staleAssignments.push({
        id: a.id,
        projectId: a.projectId,
        name: a.name,
        assignedWorker: a.assignedWorker,
        assignedWorkerName: a.assignedWorkerName || ''
      });
    }
  }

  const membersWithoutRole = teamMembers
    .filter((m) => {
      const email = normEmail(m.email);
      return email && !assignedEmails.has(`${m.projectId || '*'}::${email}`) && !assignedEmails.has(`*::${email}`);
    })
    .map((m) => ({
      id: m.id,
      projectId: m.projectId || null,
      name: m.name || m.email,
      email: m.email,
      projectRole: m.projectRole || ''
    }));

  const staffedCount = activeActors.length - unstaffedActors.length;
  return {
    hasTeamData,
    teamSize: teamMembers.length,
    activeRolesCount: activeActors.length,
    staffedRolesCount: staffedCount,
    staffedRolesPct: activeActors.length ? Math.round((staffedCount / activeActors.length) * 100) : 100,
    unstaffedActors: unstaffedActors.sort(
      (a, b) => b.interfaceCount + b.storyCount - (a.interfaceCount + a.storyCount)
    ),
    staleAssignments,
    membersWithoutRole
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

function analyzeRoleDashboardGaps({ rolesGovernance, interfaces, recommendedBiMetrics }) {
  const analyticalIds = new Set(interfaces.filter(isAnalyticalInterface).map((i) => String(i.id)));
  return rolesGovernance.actors
    .filter((a) => !isInactiveStatus(a.status) && isDecisionRole(a))
    .filter((a) => !a.interfaceIds.some((id) => analyticalIds.has(String(id))))
    .map((a) => {
      const areas = new Set(a.systemAreas.map(norm));
      const relevant = recommendedBiMetrics.filter(
        (m) => String(m.projectId) === String(a.projectId) && (areas.size === 0 || areas.has(norm(m.module)))
      );
      const pool = relevant.length ? relevant : recommendedBiMetrics.filter((m) => String(m.projectId) === String(a.projectId));
      return {
        actorId: a.id,
        projectId: a.projectId,
        roleName: a.name,
        category: a.category,
        suggestedKpis: pool.slice(0, 3).map((m) => m.kpiTitle)
      };
    });
}

function buildViewerWorkspace({ viewer, rolesGovernance, stories, interfaces, dataVisibility }) {
  const email = normEmail(viewer?.email);
  if (!email && !viewer?.projectRole) return null;

  const projectRoleKey = norm(viewer.projectRole);
  const myActors = rolesGovernance.actors.filter(
    (a) => (email && normEmail(a.assignedWorker) === email) || (projectRoleKey && norm(a.name) === projectRoleKey)
  );
  const myRoleKeys = new Set(myActors.map((a) => norm(a.name)));
  if (projectRoleKey) myRoleKeys.add(projectRoleKey);

  const myInterfaces = interfaces.filter((iface) => {
    const roles = Array.isArray(iface.roles) ? iface.roles : splitRoleLabels(iface.role);
    return roles.some((r) => myRoleKeys.has(norm(r)));
  });
  const myStories = stories.filter((st) => splitRoleLabels(st.role).some((r) => myRoleKeys.has(norm(r))));
  const pendingStories = myStories.filter((st) => !isCompletedStatus(st.status));

  const myFields = new Set(
    myInterfaces.flatMap((iface) => getInterfaceDataUsage(iface).map((u) => `${norm(u.tableName)}.${norm(u.attribute)}`))
  );
  const myAreas = new Set(myActors.flatMap((a) => a.systemAreas.map(norm)));
  const hiddenRelevantFields = dataVisibility.unexposedImportantFields.filter(
    (f) => myAreas.has(norm(f.module)) || (f.suggestedInterface && myInterfaces.some((i) => String(i.id) === String(f.suggestedInterface.id)))
  );

  return {
    name: viewer.name || viewer.email || 'Usuario',
    email: viewer.email || null,
    projectRole: viewer.projectRole || null,
    globalRole: viewer.globalRole || null,
    assignedActors: myActors.map((a) => ({
      id: a.id,
      name: a.name,
      permissionLevel: a.permissionLevel,
      systemAreas: a.systemAreas
    })),
    interfaces: myInterfaces.map((i) => ({ id: i.id, title: i.title, module: i.module || 'General', status: i.status || '' })),
    storiesTotal: myStories.length,
    pendingStories: pendingStories.slice(0, 8).map((st) => ({
      id: st.id,
      module: st.module || null,
      action: st.action || '',
      status: st.status || '',
      priority: st.priority || ''
    })),
    pendingStoriesCount: pendingStories.length,
    visibleFieldsCount: myFields.size,
    hiddenRelevantFields: hiddenRelevantFields.slice(0, 8)
  };
}

function buildPriorityActions({
  rolesGovernance,
  viewRedundancies,
  dataVisibility,
  dataModelHealth,
  businessIntelligence
}) {
  const actions = [];

  if (rolesGovernance.ghostRoles.length > 0) {
    const first = rolesGovernance.ghostRoles[0];
    actions.push({
      id: 'ACT-GHOST-ROLES',
      pillar: 'roles',
      severity: 'alta',
      title: `${rolesGovernance.ghostRoles.length} rol(es) usados en interfaces/historias sin ficha formal en Actores`,
      detail: `Por ejemplo "${first.roleName}" aparece en ${first.usedInInterfaces.length} vista(s) y ${first.usedInStories.length} historia(s) sin registro oficial en Actores & Roles.`,
      targetTab: 'roles'
    });
  }

  if (viewRedundancies.redundantPairs.length > 0) {
    const top = viewRedundancies.redundantPairs[0];
    const topGroup = viewRedundancies.consolidationGroups[0];
    actions.push({
      id: 'ACT-VIEW-REDUNDANCY',
      pillar: 'views',
      severity: top.severity,
      title: `${viewRedundancies.consolidationGroups.length} grupo(s) de vistas consolidables (${viewRedundancies.redundantPairs.length} par(es) redundantes)`,
      detail:
        topGroup && topGroup.size > 2
          ? topGroup.recommendation
          : `"${top.viewA.title}" y "${top.viewB.title}" muestran ${top.similarityPct}% de solapamiento (${top.sharedFields.length} campos compartidos).`,
      targetTab: 'views'
    });
  }

  if (dataVisibility.unexposedImportantFields.length > 0) {
    const topField = dataVisibility.unexposedImportantFields[0];
    actions.push({
      id: 'ACT-UNEXPOSED-DATA',
      pillar: 'data_visibility',
      severity: 'alta',
      title: `${dataVisibility.unexposedImportantFields.length} dato(s) registrados importantes sin mostrarse en interfaces`,
      detail: `Ejemplo: ${topField.tableName}.${topField.attribute} (${topField.importanceReason})${topField.suggestedInterface ? ` → sugerido para "${topField.suggestedInterface.title}"` : ''}.`,
      targetTab: 'data_visibility'
    });
  }

  if (dataModelHealth.inferredMissingForeignKeys.length > 0 || dataModelHealth.tablesWithoutPrimaryKey.length > 0) {
    actions.push({
      id: 'ACT-SCHEMA-INTEGRITY',
      pillar: 'data_model',
      severity: dataModelHealth.tablesWithoutPrimaryKey.length > 0 ? 'alta' : 'media',
      title: `Mejoras estructurales en Modelado de Datos (${dataModelHealth.inferredMissingForeignKeys.length} FKs por vincular, ${dataModelHealth.tablesWithoutPrimaryKey.length} sin PK)`,
      detail: `Detectadas columnas *_id sin clave foránea formal o tablas aisladas que debilitan la integridad relacional.`,
      targetTab: 'data_model'
    });
  }

  if (businessIntelligence.uncoveredBiMetricsCount > 0) {
    actions.push({
      id: 'ACT-BI-COVERAGE',
      pillar: 'bi',
      severity: 'media',
      title: `${businessIntelligence.uncoveredBiMetricsCount} KPI(s) de Inteligencia de Negocios derivables aún sin panel visual`,
      detail: `Tus tablas tienen columnas de estado, fechas SLA y métricas numéricas listas para cuadros de mando ejecutivos.`,
      targetTab: 'bi'
    });
  }

  const staffing = rolesGovernance.teamStaffing;
  if (staffing && (staffing.unstaffedActors.length > 0 || staffing.staleAssignments.length > 0)) {
    const first = staffing.unstaffedActors[0] || staffing.staleAssignments[0];
    actions.push({
      id: 'ACT-ROLE-STAFFING',
      pillar: 'roles',
      severity: staffing.staleAssignments.length > 0 ? 'alta' : 'media',
      title: `${staffing.unstaffedActors.length} rol(es) sin responsable y ${staffing.staleAssignments.length} asignado(s) a personas fuera del equipo`,
      detail: `Ejemplo: "${first.name}". Asigna a un miembro del proyecto para que reciba sus historias e interfaces.`,
      targetTab: 'roles'
    });
  }

  if (businessIntelligence.roleDashboardGaps.length > 0) {
    const gap = businessIntelligence.roleDashboardGaps[0];
    actions.push({
      id: 'ACT-ROLE-DASHBOARD',
      pillar: 'bi',
      severity: 'media',
      title: `${businessIntelligence.roleDashboardGaps.length} rol(es) de decisión sin panel de indicadores`,
      detail: `"${gap.roleName}" no tiene una vista analítica asignada${gap.suggestedKpis[0] ? `; empieza por "${gap.suggestedKpis[0]}"` : ''}.`,
      targetTab: 'bi'
    });
  }

  if (rolesGovernance.orphanActors.length > 0) {
    actions.push({
      id: 'ACT-ORPHAN-ROLES',
      pillar: 'roles',
      severity: 'media',
      title: `${rolesGovernance.orphanActors.length} actor(es) sin historias ni pantallas asignadas`,
      detail: `Revisa si siguen vigentes o asígnales vistas e historias para cerrar brechas operativas.`,
      targetTab: 'roles'
    });
  }

  return actions;
}

/**
 * Ejecuta la auditoría unificada de Pathcom sobre roles, redundancia de vistas,
 * visibilidad de datos en UI, integridad del modelado de datos e inteligencia de negocios.
 */
export function runPathcomWorkspaceIntelligence({
  projectId = 'all',
  projects = [],
  actors = [],
  stories = [],
  interfaces = [],
  dataModels = [],
  formaliaSessions = [],
  pathLogs = [],
  marketPaths = [],
  inboxItems = [],
  teamMembers = [],
  viewer = null
} = {}) {
  const scopeId = projectId && projectId !== 'all' ? String(projectId) : 'all';
  const matchScope = (item) => scopeId === 'all' || getProjectId(item, '') === scopeId;

  const scopedProjects = scopeId === 'all'
    ? projects
    : projects.filter((p) => String(p.id) === scopeId);
  const scopedActors = actors.filter(matchScope);
  const scopedStories = stories.filter(matchScope);
  const scopedInterfaces = interfaces.filter(matchScope);
  const scopedModelsWithDeprecated = dataModels.filter(matchScope);
  const scopedModels = scopedModelsWithDeprecated.filter((t) => !isDeprecatedTable(t));
  const scopedInbox = inboxItems.filter((i) => scopeId === 'all' || String(i.project_id || '') === scopeId);
  const scopedFormalia = formaliaSessions.filter((s) => scopeId === 'all' || !s.project_id || String(s.project_id) === scopeId);

  const scopedTeam = (Array.isArray(teamMembers) ? teamMembers : []).filter(
    (m) => scopeId === 'all' || !m.projectId || String(m.projectId) === scopeId
  );

  const rolesGovernance = analyzeRolesPillar({
    actors: scopedActors,
    stories: scopedStories,
    interfaces: scopedInterfaces
  });
  rolesGovernance.teamStaffing = analyzeTeamStaffing({
    actors: rolesGovernance.actors,
    teamMembers: scopedTeam
  });

  const viewRedundancies = analyzeViewsRedundancyPillar({
    interfaces: scopedInterfaces
  });

  const dataVisibility = analyzeDataVisibilityPillar({
    dataModels: scopedModels,
    interfaces: scopedInterfaces
  });
  dataVisibility.roleDataExposure = analyzeRoleDataExposure({ interfaces: scopedInterfaces });

  const dataModelHealth = analyzeDataModelPillar({
    dataModels: scopedModels,
    interfaces: scopedInterfaces
  });

  const businessIntelligence = analyzeBusinessIntelligencePillar({
    stories: scopedStories,
    interfaces: scopedInterfaces,
    dataModels: scopedModels,
    formaliaSessions: scopedFormalia,
    pathLogs,
    marketPaths,
    inboxItems: scopedInbox,
    rolesGovernance,
    viewRedundancies,
    dataVisibility,
    dataModelHealth
  });

  const priorityActions = buildPriorityActions({
    rolesGovernance,
    viewRedundancies,
    dataVisibility,
    dataModelHealth,
    businessIntelligence
  });

  return {
    generatedAt: new Date().toISOString(),
    scopeProjectId: scopeId,
    scopeLabel:
      scopeId === 'all'
        ? `Todos los proyectos (${scopedProjects.length || 'Consolidado'})`
        : (scopedProjects[0]?.name || scopeId),
    counts: {
      projects: scopedProjects.length,
      actors: scopedActors.length,
      stories: scopedStories.length,
      interfaces: scopedInterfaces.length,
      dataModels: scopedModels.length,
      deprecatedDataModels: scopedModelsWithDeprecated.length - scopedModels.length,
      teamMembers: scopedTeam.length
    },
    viewerWorkspace: buildViewerWorkspace({
      viewer,
      rolesGovernance,
      stories: scopedStories,
      interfaces: scopedInterfaces,
      dataVisibility
    }),
    availableInterfaces: scopedInterfaces.map((i) => ({
      id: i.id,
      projectId: getProjectId(i),
      title: i.title,
      module: i.module || 'General'
    })),
    rolesGovernance,
    viewRedundancies,
    dataVisibility,
    dataModelHealth,
    businessIntelligence,
    priorityActions
  };
}
