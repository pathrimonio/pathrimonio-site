export function parseForeignKeyRef(fk) {
  if (!fk) return null;
  const clean = String(fk)
    .replace(/ON DELETE.*$/i, '')
    .replace(/ON UPDATE.*$/i, '')
    .trim();

  let m = clean.match(/^([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)?)\s*\(\s*([a-zA-Z0-9_]+)\s*\)/);
  if (m) return { sourceTable: m[1], sourceCol: m[2] };

  m = clean.match(/^([a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)$/);
  if (m) return { sourceTable: m[1], sourceCol: m[2] };

  m = clean.match(/^([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)$/);
  if (m) return { sourceTable: m[1], sourceCol: m[2] };

  m = clean.match(/^([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)?)$/);
  if (m) return { sourceTable: m[1], sourceCol: 'id' };

  return null;
}

export function matchesTableName(table, nameToMatch) {
  if (!table || !nameToMatch) return false;
  const tName = (table.tableName || '').toLowerCase().trim();
  const target = String(nameToMatch).toLowerCase().trim();

  if (tName === target) return true;
  if (target.includes('.') && target.split('.')[1] === tName) return true;
  if (tName.includes('.') && tName.split('.')[1] === target) return true;
  return false;
}

export function extractKeyAttributes(table) {
  const attributes = Array.isArray(table?.attributes) ? table.attributes : [];
  const keyAttrs = [];
  const nonKeyAttrs = [];

  attributes.forEach((attr) => {
    if (attr.isPrimary || attr.foreignKey) {
      keyAttrs.push(attr);
    } else {
      nonKeyAttrs.push(attr);
    }
  });

  // Mostrar primero PKs y luego FKs para lectura rápida
  keyAttrs.sort((a, b) => {
    if (a.isPrimary && !b.isPrimary) return -1;
    if (!a.isPrimary && b.isPrimary) return 1;
    return 0;
  });

  return {
    keyAttrs,
    nonKeyAttrs,
    primaryKeysCount: attributes.filter((a) => a.isPrimary).length,
    foreignKeysCount: attributes.filter((a) => Boolean(a.foreignKey)).length
  };
}

export function resolveTableRelationships(tables = []) {
  const relations = [];
  const seenIds = new Set();

  tables.forEach((childTable) => {
    const attrs = Array.isArray(childTable?.attributes) ? childTable.attributes : [];
    attrs.forEach((attr) => {
      if (!attr?.foreignKey) return;
      const parsed = parseForeignKeyRef(attr.foreignKey);
      if (!parsed) return;

      // Priorizar tablas del mismo proyecto cuando hay múltiples proyectos visibles (ej. 87 entidades)
      const sameProjectMatch = tables.find(
        (candidate) =>
          candidate.id !== childTable.id &&
          (!childTable.projectId || !candidate.projectId || candidate.projectId === childTable.projectId) &&
          matchesTableName(candidate, parsed.sourceTable)
      );
      const fallbackMatch =
        sameProjectMatch ||
        tables.find((candidate) => candidate.id !== childTable.id && matchesTableName(candidate, parsed.sourceTable));

      if (!fallbackMatch) return;

      const relId = `rel_${fallbackMatch.id}_${parsed.sourceCol}_${childTable.id}_${attr.name}`;
      if (seenIds.has(relId)) return;
      seenIds.add(relId);

      const parentKeyAttrs = extractKeyAttributes(fallbackMatch).keyAttrs;
      const matchedSourceAttr =
        parentKeyAttrs.find((a) => a.name.toLowerCase() === String(parsed.sourceCol).toLowerCase()) ||
        parentKeyAttrs.find((a) => a.isPrimary) ||
        null;

      relations.push({
        id: relId,
        sourceTableId: String(fallbackMatch.id),
        sourceTableName: fallbackMatch.tableName,
        sourceCol: matchedSourceAttr?.name || parsed.sourceCol || 'id',
        hasExactSourceHandle: Boolean(matchedSourceAttr),
        targetTableId: String(childTable.id),
        targetTableName: childTable.tableName,
        targetCol: attr.name,
        fkAttrName: attr.name,
        cardinality: '1:N',
        nullable: Boolean(attr.isNullable),
        description: attr.description || ''
      });
    });
  });

  return relations;
}

function estimateCollapsedCardHeight(table) {
  const { keyAttrs } = extractKeyAttributes(table);
  const rows = Math.max(1, keyAttrs.length);
  return 68 + rows * 30 + 18;
}

export function computeRelationalBoardLayout(tables = [], relationships = []) {
  const tableById = new Map(tables.map((t) => [String(t.id), t]));
  const adj = new Map(tables.map((t) => [String(t.id), new Set()]));
  const outChildren = new Map(tables.map((t) => [String(t.id), []]));
  const inParents = new Map(tables.map((t) => [String(t.id), []]));

  relationships.forEach((rel) => {
    if (!adj.has(rel.sourceTableId) || !adj.has(rel.targetTableId)) return;
    adj.get(rel.sourceTableId).add(rel.targetTableId);
    adj.get(rel.targetTableId).add(rel.sourceTableId);
    outChildren.get(rel.sourceTableId).push(rel.targetTableId);
    inParents.get(rel.targetTableId).push(rel.sourceTableId);
  });

  const visited = new Set();
  const connectedClusters = [];
  const standaloneIds = [];

  tables.forEach((t) => {
    const startId = String(t.id);
    if (visited.has(startId)) return;
    const neighbors = adj.get(startId);
    if (!neighbors || neighbors.size === 0) {
      visited.add(startId);
      standaloneIds.push(startId);
      return;
    }

    const component = [];
    const queue = [startId];
    visited.add(startId);
    while (queue.length > 0) {
      const curr = queue.shift();
      component.push(curr);
      adj.get(curr).forEach((nbr) => {
        if (!visited.has(nbr)) {
          visited.add(nbr);
          queue.push(nbr);
        }
      });
    }
    connectedClusters.push(component);
  });

  connectedClusters.sort((a, b) => b.length - a.length);

  const positionsById = new Map();
  const connectedTableIds = new Set();

  const colWidth = 348;
  const verticalGap = 36;
  const clusterGapY = 64;
  let globalOffsetY = 24;

  // Organizar cada clúster conectado por jerarquía Padre -> Hijo en columnas
  connectedClusters.forEach((componentIds) => {
    componentIds.forEach((id) => connectedTableIds.add(id));

    const compSet = new Set(componentIds);
    const colOf = new Map();

    const roots = componentIds.filter((id) => {
      const parentsInside = (inParents.get(id) || []).filter((p) => compSet.has(p));
      return parentsInside.length === 0;
    });

    const bfsStart =
      roots.length > 0
        ? roots
        : [
            [...componentIds].sort(
              (a, b) => (outChildren.get(b)?.length || 0) - (outChildren.get(a)?.length || 0)
            )[0]
          ];

    const queue = [];
    bfsStart.forEach((r) => {
      colOf.set(r, 0);
      queue.push(r);
    });

    let guard = 0;
    while (queue.length > 0 && guard < componentIds.length * 6) {
      guard += 1;
      const curr = queue.shift();
      const currCol = colOf.get(curr) || 0;
      (outChildren.get(curr) || []).forEach((child) => {
        if (!compSet.has(child)) return;
        const proposed = Math.min(currCol + 1, 5);
        if (!colOf.has(child) || (colOf.get(child) < proposed && guard < componentIds.length * 3)) {
          colOf.set(child, proposed);
          queue.push(child);
        }
      });
      // Incluir padres alcanzados inversamente si el subgrafo tuvo ciclos
      (inParents.get(curr) || []).forEach((par) => {
        if (!compSet.has(par) || colOf.has(par)) return;
        colOf.set(par, Math.max(0, currCol - 1));
        queue.push(par);
      });
    }

    componentIds.forEach((id) => {
      if (!colOf.has(id)) colOf.set(id, 0);
    });

    const columns = new Map();
    componentIds.forEach((id) => {
      const c = colOf.get(id) || 0;
      if (!columns.has(c)) columns.set(c, []);
      columns.get(c).push(id);
    });

    let maxClusterHeight = 0;
    const sortedColKeys = Array.from(columns.keys()).sort((a, b) => a - b);

    sortedColKeys.forEach((colKey, visualColIdx) => {
      const colIds = columns.get(colKey);
      colIds.sort((a, b) => (adj.get(b)?.size || 0) - (adj.get(a)?.size || 0));

      let localY = 0;
      colIds.forEach((id) => {
        const tbl = tableById.get(id);
        const cardH = estimateCollapsedCardHeight(tbl);
        positionsById.set(id, {
          x: 24 + visualColIdx * colWidth,
          y: globalOffsetY + localY
        });
        localY += cardH + verticalGap;
      });
      maxClusterHeight = Math.max(maxClusterHeight, localY);
    });

    globalOffsetY += maxClusterHeight + clusterGapY;
  });

  // Ubicar tablas sin relaciones en cuadrícula compacta debajo de los clústeres conectados
  if (standaloneIds.length > 0) {
    const gridCols = 4;
    const colHeights = new Array(gridCols).fill(globalOffsetY);
    standaloneIds.forEach((id, idx) => {
      const colIdx = idx % gridCols;
      const tbl = tableById.get(id);
      const cardH = estimateCollapsedCardHeight(tbl);
      positionsById.set(id, {
        x: 24 + colIdx * (colWidth - 20),
        y: colHeights[colIdx]
      });
      colHeights[colIdx] += cardH + verticalGap;
    });
  }

  return {
    positionsById,
    clustersCount: connectedClusters.length,
    standaloneCount: standaloneIds.length,
    connectedTableIds
  };
}
