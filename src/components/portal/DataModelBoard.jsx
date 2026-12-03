import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
  useReactFlow
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { generateTableDDL } from '../../data/initialDataModels';
import {
  computeRelationalBoardLayout,
  extractKeyAttributes,
  parseForeignKeyRef,
  resolveTableRelationships
} from '../../utils/dataModelBoardLayout';

const TableBoardNode = React.memo(function TableBoardNode({ data }) {
  const {
    table,
    keyAttrs,
    nonKeyAttrs,
    primaryKeysCount,
    foreignKeysCount,
    relationsCount,
    isExpanded,
    isSelected,
    isConnectedToSelection,
    isDimmed,
    showProjectTag,
    onToggleExpand,
    onEditTable,
    onCopyDDL,
    onQuickStatusChange
  } = data;

  const borderClasses = isSelected
    ? 'border-2 border-primary ring-2 ring-primary/40 shadow-[0_0_24px_rgba(245,166,35,0.28)]'
    : isConnectedToSelection
      ? 'border-2 border-cyan-400 ring-1 ring-cyan-400/35 shadow-[0_0_16px_rgba(34,211,238,0.22)]'
      : 'border border-outline-variant hover:border-primary/60 shadow-lg';

  const isApproved =
    table.status === 'Aprobado por Arquitectura' || table.status === 'Aprobado';

  return (
    <div
      className={`${isExpanded ? 'w-[300px]' : 'w-[272px]'} rounded-xl bg-surface-container-low transition-opacity duration-150 ${borderClasses} ${
        isDimmed ? 'opacity-30' : 'opacity-100'
      }`}
    >
      {/* ── Encabezado Compacto de la Tabla ── */}
      <div className="relative px-3 py-2.5 bg-surface-container-lowest border-b border-outline-variant/70 rounded-t-xl flex items-start justify-between gap-2">
        <Handle
          type="target"
          position={Position.Left}
          id="node_target"
          className="!w-2 !h-2 !bg-cyan-400 !border-0 !left-[-4px]"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[15px] text-primary shrink-0">
              table_chart
            </span>
            <span
              className="font-mono text-xs font-bold text-primary truncate"
              title={table.tableName}
            >
              {table.tableName}
            </span>
            {relationsCount > 0 && (
              <span
                className="px-1.5 py-0.2 rounded bg-cyan-500/15 border border-cyan-500/30 font-mono text-[9px] text-cyan-300 font-bold shrink-0"
                title={`${relationsCount} relación(es)`}
              >
                {relationsCount} rel
              </span>
            )}
          </div>
          <p
            className="font-space text-[11px] text-white/85 truncate mt-0.5 leading-tight"
            title={table.name}
          >
            {table.name}
          </p>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            {showProjectTag && table.projectId && (
              <span className="px-1.5 py-0.2 rounded bg-surface-container-high border border-outline-variant font-mono text-[9px] text-on-surface-variant">
                {table.projectId}
              </span>
            )}
            <span className="font-mono text-[9px] text-on-surface-variant">
              {primaryKeysCount} PK · {foreignKeysCount} FK · {(table.attributes || []).length} cols
            </span>
          </div>
        </div>

        <div className="nodrag flex items-center gap-1 shrink-0">
          {nonKeyAttrs.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand?.(table.id);
              }}
              className={`px-1.5 py-1 rounded-md border text-[10px] font-mono transition-colors cursor-pointer flex items-center gap-0.5 ${
                isExpanded
                  ? 'bg-primary/20 border-primary/40 text-primary'
                  : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white hover:border-outline'
              }`}
              title={isExpanded ? 'Comprimir a solo claves' : `Mostrar ${nonKeyAttrs.length} columna(s) más`}
            >
              <span className="material-symbols-outlined text-[13px]">
                {isExpanded ? 'unfold_less' : 'unfold_more'}
              </span>
              {!isExpanded && <span>+{nonKeyAttrs.length}</span>}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditTable?.(table);
            }}
            className="p-1 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary border border-outline-variant text-on-surface-variant transition-colors cursor-pointer"
            title="Inspeccionar / editar esquema completo"
          >
            <span className="material-symbols-outlined text-[14px]">edit_note</span>
          </button>
        </div>

        <Handle
          type="source"
          position={Position.Right}
          id="node_source"
          className="!w-2 !h-2 !bg-primary !border-0 !right-[-4px]"
        />
      </div>

      {/* ── Cuerpo Comprimido: Únicamente Claves (PK / FK) ── */}
      <div className="divide-y divide-outline-variant/40">
        {keyAttrs.length === 0 ? (
          <div className="px-3 py-2 flex items-center justify-between text-[10px] font-mono text-on-surface-variant/75 italic">
            <span>Sin claves PK / FK explícitas</span>
            <span>{(table.attributes || []).length} cols</span>
          </div>
        ) : (
          keyAttrs.map((attr) => {
            const parsedFk = attr.foreignKey ? parseForeignKeyRef(attr.foreignKey) : null;
            return (
              <div
                key={attr.id || attr.name}
                className="relative px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] hover:bg-surface-container/60 transition-colors"
              >
                <Handle
                  type="target"
                  position={Position.Left}
                  id={`target_${attr.name}`}
                  className="!w-2 !h-2 !bg-cyan-400 !border !border-surface-container-lowest !left-[-4px]"
                />

                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  {attr.isPrimary && (
                    <span
                      className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/35 font-mono text-[9px] font-bold shrink-0"
                      title="Primary Key"
                    >
                      PK
                    </span>
                  )}
                  {attr.foreignKey && (
                    <span
                      className="px-1 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/35 font-mono text-[9px] font-bold shrink-0"
                      title={`FK -> ${attr.foreignKey}`}
                    >
                      FK
                    </span>
                  )}
                  <span className="font-mono font-semibold text-white truncate" title={attr.name}>
                    {attr.name}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0 max-w-[110px]">
                  {parsedFk ? (
                    <span
                      className="font-mono text-[9px] text-cyan-300/90 truncate"
                      title={`Referencia: ${attr.foreignKey}`}
                    >
                      → {parsedFk.sourceTable}
                    </span>
                  ) : (
                    <span className="font-mono text-[9px] text-on-surface-variant truncate">
                      {attr.type}
                    </span>
                  )}
                </div>

                <Handle
                  type="source"
                  position={Position.Right}
                  id={`source_${attr.name}`}
                  className="!w-2 !h-2 !bg-primary !border !border-surface-container-lowest !right-[-4px]"
                />
              </div>
            );
          })
        )}
      </div>

      {/* ── Atributos No-Clave (Solo visible al expandir nodo) ── */}
      {isExpanded && (
        <div className="border-t border-outline-variant/60 bg-surface-container-lowest/70 rounded-b-xl">
          {nonKeyAttrs.length > 0 && (
            <div className="max-h-[180px] overflow-y-auto divide-y divide-outline-variant/30">
              {nonKeyAttrs.map((attr) => (
                <div
                  key={attr.id || attr.name}
                  className="px-3 py-1 flex items-center justify-between gap-2 text-[10px]"
                >
                  <span className="font-mono text-on-surface-variant truncate">{attr.name}</span>
                  <span className="font-mono text-[9px] text-cyan-300/75 shrink-0">{attr.type}</span>
                </div>
              ))}
            </div>
          )}

          <div className="nodrag px-3 py-2 border-t border-outline-variant/40 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCopyDDL?.(table);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-[10px] font-space text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px] text-primary">code</span>
              <span>DDL</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickStatusChange?.(
                  table,
                  isApproved ? 'En Revisión' : 'Aprobado por Arquitectura'
                );
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-[10px] font-space text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px] text-emerald-400">
                {isApproved ? 'undo' : 'verified'}
              </span>
              <span>{isApproved ? 'Revisión' : 'Aprobar'}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEditTable?.(table);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-primary hover:bg-primary-hover text-on-primary text-[10px] font-space font-bold cursor-pointer"
            >
              <span>Abrir</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

const BOARD_NODE_TYPES = {
  tableNode: TableBoardNode
};

function DataModelBoardInner({
  tables = [],
  onEditTable,
  onDuplicateTable,
  onDeleteTable,
  onQuickStatusChange
}) {
  const [onlyConnected, setOnlyConnected] = useState(false);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [selectedRelId, setSelectedRelId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [isClientMounted, setIsClientMounted] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const { fitView } = useReactFlow();

  useEffect(() => {
    setIsClientMounted(true);
  }, []);

  const allRelations = useMemo(() => resolveTableRelationships(tables), [tables]);

  const distinctProjectsCount = useMemo(
    () => new Set(tables.map((t) => t.projectId).filter(Boolean)).size,
    [tables]
  );

  const allConnectedIds = useMemo(() => {
    const ids = new Set();
    allRelations.forEach((r) => {
      ids.add(r.sourceTableId);
      ids.add(r.targetTableId);
    });
    return ids;
  }, [allRelations]);

  const boardTables = useMemo(() => {
    if (!onlyConnected) return tables;
    return tables.filter((t) => allConnectedIds.has(String(t.id)));
  }, [tables, onlyConnected, allConnectedIds]);

  const boardRelations = useMemo(() => {
    const visibleIds = new Set(boardTables.map((t) => String(t.id)));
    return allRelations.filter(
      (r) => visibleIds.has(r.sourceTableId) && visibleIds.has(r.targetTableId)
    );
  }, [boardTables, allRelations]);

  const layoutMeta = useMemo(
    () => computeRelationalBoardLayout(boardTables, boardRelations),
    [boardTables, boardRelations]
  );

  const relationsCountByTable = useMemo(() => {
    const counts = new Map();
    boardRelations.forEach((r) => {
      counts.set(r.sourceTableId, (counts.get(r.sourceTableId) || 0) + 1);
      counts.set(r.targetTableId, (counts.get(r.targetTableId) || 0) + 1);
    });
    return counts;
  }, [boardRelations]);

  const activeSelectionNeighbors = useMemo(() => {
    const neighbors = new Set();
    if (selectedTableId) {
      neighbors.add(selectedTableId);
      boardRelations.forEach((r) => {
        if (r.sourceTableId === selectedTableId) neighbors.add(r.targetTableId);
        if (r.targetTableId === selectedTableId) neighbors.add(r.sourceTableId);
      });
    } else if (selectedRelId) {
      const rel = boardRelations.find((r) => r.id === selectedRelId);
      if (rel) {
        neighbors.add(rel.sourceTableId);
        neighbors.add(rel.targetTableId);
      }
    }
    return neighbors;
  }, [selectedTableId, selectedRelId, boardRelations]);

  const handleToggleExpand = useCallback((tableId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(tableId)) next.delete(tableId);
      else next.add(tableId);
      return next;
    });
  }, []);

  const handleCopyDDL = useCallback((table) => {
    const ddl = generateTableDDL(table);
    navigator.clipboard?.writeText(ddl);
    setCopiedId(table.id);
    window.setTimeout(() => setCopiedId(null), 2000);
  }, []);

  const buildNodes = useCallback(
    (preserveDraggedPositions = false, prevNodes = []) => {
      const prevPosMap = preserveDraggedPositions
        ? new Map(prevNodes.map((n) => [n.id, n.position]))
        : null;
      const hasActiveSelection = Boolean(selectedTableId || selectedRelId);

      return boardTables.map((table) => {
        const id = String(table.id);
        const { keyAttrs, nonKeyAttrs, primaryKeysCount, foreignKeysCount } =
          extractKeyAttributes(table);
        const isSelected = selectedTableId === id;
        const isConnectedToSelection =
          !isSelected && activeSelectionNeighbors.has(id);
        const isDimmed = hasActiveSelection && !activeSelectionNeighbors.has(id);

        return {
          id,
          type: 'tableNode',
          position: prevPosMap?.get(id) || layoutMeta.positionsById.get(id) || { x: 24, y: 24 },
          zIndex: isSelected ? 30 : isConnectedToSelection ? 20 : 10,
          data: {
            table,
            keyAttrs,
            nonKeyAttrs,
            primaryKeysCount,
            foreignKeysCount,
            relationsCount: relationsCountByTable.get(id) || 0,
            isExpanded: expandedIds.has(table.id),
            isSelected,
            isConnectedToSelection,
            isDimmed,
            showProjectTag: distinctProjectsCount > 1,
            onToggleExpand: handleToggleExpand,
            onEditTable,
            onCopyDDL: handleCopyDDL,
            onQuickStatusChange
          }
        };
      });
    },
    [
      boardTables,
      layoutMeta,
      relationsCountByTable,
      expandedIds,
      selectedTableId,
      selectedRelId,
      activeSelectionNeighbors,
      distinctProjectsCount,
      handleToggleExpand,
      onEditTable,
      handleCopyDDL,
      onQuickStatusChange
    ]
  );

  const buildEdges = useCallback(() => {
    const hasActiveSelection = Boolean(selectedTableId || selectedRelId);
    const showDefaultLabels = boardTables.length <= 45;

    return boardRelations.map((rel) => {
      const isHighlighted =
        selectedRelId === rel.id ||
        (selectedTableId &&
          (rel.sourceTableId === selectedTableId || rel.targetTableId === selectedTableId));
      const dimmedEdge = hasActiveSelection && !isHighlighted;
      const edgeColor = isHighlighted ? '#f5a623' : '#22d3ee';
      const showLabel = isHighlighted || showDefaultLabels;

      return {
        id: rel.id,
        source: rel.sourceTableId,
        target: rel.targetTableId,
        sourceHandle: rel.hasExactSourceHandle ? `source_${rel.sourceCol}` : 'node_source',
        targetHandle: `target_${rel.targetCol}`,
        type: 'smoothstep',
        animated: Boolean(isHighlighted),
        ...(showLabel
          ? {
              label: `${rel.cardinality} · ${rel.fkAttrName}`,
              labelStyle: {
                fontSize: 10,
                fontWeight: 700,
                fontFamily: 'monospace',
                fill: isHighlighted ? '#1a1814' : '#e2e8f0'
              },
              labelBgStyle: {
                fill: isHighlighted ? '#f5a623' : '#1e293b',
                fillOpacity: dimmedEdge ? 0.25 : 0.92
              },
              labelBgPadding: [6, 3],
              labelBgBorderRadius: 4
            }
          : {}),
        style: {
          stroke: edgeColor,
          strokeWidth: isHighlighted ? 2.6 : 1.6,
          opacity: dimmedEdge ? 0.16 : 0.85
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: edgeColor,
          width: 16,
          height: 16
        }
      };
    });
  }, [boardRelations, boardTables.length, selectedTableId, selectedRelId]);

  useEffect(() => {
    setNodes((prev) => buildNodes(true, prev));
  }, [buildNodes, setNodes]);

  useEffect(() => {
    setEdges(buildEdges());
  }, [buildEdges, setEdges]);

  const handleAutoArrange = () => {
    setNodes(buildNodes(false));
    setEdges(buildEdges());
    window.setTimeout(() => {
      fitView?.({ padding: 0.14, duration: 280 });
    }, 40);
  };

  const handleExpandAll = () => {
    const allExpanded = expandedIds.size >= boardTables.length && boardTables.length > 0;
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(boardTables.map((t) => t.id)));
    }
  };

  const selectedTableObj = useMemo(
    () => tables.find((t) => String(t.id) === selectedTableId) || null,
    [tables, selectedTableId]
  );
  const selectedRelObj = useMemo(
    () => boardRelations.find((r) => r.id === selectedRelId) || null,
    [boardRelations, selectedRelId]
  );

  const allExpanded = expandedIds.size >= boardTables.length && boardTables.length > 0;

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* ── Barra de Control de la Pizarra Relacional ── */}
      <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs font-space">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-mono text-[11px]">
            <span className="material-symbols-outlined text-[15px]">hub</span>
            <span>{boardRelations.length} relaciones 1:N</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant font-mono text-[11px]">
            <span>{layoutMeta.clustersCount} grupos conectados · {layoutMeta.standaloneCount} independientes</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOnlyConnected((prev) => !prev);
              window.setTimeout(() => fitView?.({ padding: 0.14, duration: 260 }), 60);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer ${
              onlyConnected
                ? 'bg-primary/20 border-primary text-primary font-semibold'
                : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
            }`}
            title="Mostrar únicamente tablas que tienen llaves foráneas conectadas"
          >
            <span className="material-symbols-outlined text-[15px]">polyline</span>
            <span>Solo conectadas ({allConnectedIds.size})</span>
          </button>

          <button
            type="button"
            onClick={handleExpandAll}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer ${
              allExpanded
                ? 'bg-primary/20 border-primary text-primary font-semibold'
                : 'bg-surface-container border-outline-variant text-white hover:border-outline'
            }`}
            title={allExpanded ? 'Comprimir tarjetas mostrando solo PK/FK' : 'Expandir todas las columnas de las tablas'}
          >
            <span className="material-symbols-outlined text-[15px] text-primary">
              {allExpanded ? 'unfold_less' : 'unfold_more'}
            </span>
            <span>{allExpanded ? 'Solo Claves (Comprimir)' : 'Expandir Columnas'}</span>
          </button>

          <button
            type="button"
            onClick={handleAutoArrange}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant text-white transition-colors cursor-pointer"
            title="Reordenar tablas en clústeres relacionales y ajustar vista"
          >
            <span className="material-symbols-outlined text-[15px] text-cyan-400">auto_fix_high</span>
            <span>Auto-ordenar</span>
          </button>
        </div>
      </div>

      {/* ── Banner Contextual de Selección (Tabla o Relación) ── */}
      {(selectedTableObj || selectedRelObj) && (
        <div className="bg-surface-container-low border border-primary/40 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-space">
          {selectedTableObj ? (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-primary/15 border border-primary/35 text-primary font-mono font-bold">
                  {selectedTableObj.tableName}
                </span>
                <span className="text-white font-semibold">{selectedTableObj.name}</span>
                <span className="text-on-surface-variant font-mono text-[11px]">
                  ({relationsCountByTable.get(String(selectedTableObj.id)) || 0} conexiones resaltadas)
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleCopyDDL(selectedTableObj)}
                  className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-white text-[11px] cursor-pointer"
                >
                  {copiedId === selectedTableObj.id ? '¡DDL Copiado!' : 'Copiar DDL'}
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateTable?.(selectedTableObj)}
                  className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-white text-[11px] cursor-pointer"
                >
                  Duplicar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTable?.(selectedTableObj.id);
                    setSelectedTableId(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-red-500/20 border border-outline-variant text-red-300 text-[11px] cursor-pointer"
                >
                  Eliminar
                </button>
                <button
                  type="button"
                  onClick={() => onEditTable?.(selectedTableObj)}
                  className="px-3 py-1 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-bold text-[11px] cursor-pointer"
                >
                  Editar Esquema
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTableId(null)}
                  className="p-1 text-on-surface-variant hover:text-white cursor-pointer"
                  title="Quitar selección"
                >
                  <span className="material-symbols-outlined text-[15px]">close</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 flex-wrap font-mono text-xs">
                <span className="text-amber-300 font-bold">
                  {selectedRelObj.sourceTableName} ({selectedRelObj.sourceCol})
                </span>
                <span className="text-emerald-400 font-bold">───&lt; 1:N &gt;───</span>
                <span className="text-cyan-300 font-bold">
                  {selectedRelObj.targetTableName} ({selectedRelObj.fkAttrName})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRelId(null)}
                className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-white text-[11px] cursor-pointer"
              >
                Quitar Resaltado
              </button>
            </>
          )}
        </div>
      )}

      {/* ── Panel Pizarra Relacional Interactiva ── */}
      <div className="relative w-full h-[640px] lg:h-[72vh] min-h-[540px] rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden shadow-inner">
        {isClientMounted ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={BOARD_NODE_TYPES}
            onNodeClick={(_ev, node) => {
              setSelectedRelId(null);
              setSelectedTableId((prev) => (prev === node.id ? null : node.id));
            }}
            onNodeDoubleClick={(_ev, node) => {
              if (node?.data?.table) onEditTable?.(node.data.table);
            }}
            onEdgeClick={(_ev, edge) => {
              setSelectedTableId(null);
              setSelectedRelId((prev) => (prev === edge.id ? null : edge.id));
            }}
            onPaneClick={() => {
              setSelectedTableId(null);
              setSelectedRelId(null);
            }}
            fitView
            fitViewOptions={{ padding: 0.14 }}
            minZoom={0.18}
            maxZoom={1.6}
            nodesDraggable
            onlyRenderVisibleElements
            proOptions={{ hideAttribution: true }}
          >
            <Background variant="dots" gap={22} size={1.2} color="rgba(255,255,255,0.14)" />
            <Controls
              showInteractive={false}
              className="!bg-surface-container !border-outline-variant !rounded-xl overflow-hidden [&>button]:!bg-surface-container [&>button]:!text-white [&>button]:!border-outline-variant hover:[&>button]:!bg-surface-container-high"
            />
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) =>
                n.data?.isSelected
                  ? '#f5a623'
                  : (n.data?.relationsCount || 0) > 0
                    ? '#22d3ee'
                    : '#475569'
              }
              maskColor="rgba(10, 10, 12, 0.72)"
              className="!bg-surface-container-low !border !border-outline-variant !rounded-xl"
            />
          </ReactFlow>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs font-space text-on-surface-variant">
            Cargando pizarra relacional ({boardTables.length} tablas · {boardRelations.length} relaciones)...
          </div>
        )}
      </div>
    </div>
  );
}

export default function DataModelBoard(props) {
  return (
    <ReactFlowProvider>
      <DataModelBoardInner {...props} />
    </ReactFlowProvider>
  );
}
