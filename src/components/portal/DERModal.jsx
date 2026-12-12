import React, { useState, useEffect, useRef } from 'react';
import { generatePlantUML, generateFullProjectSQL } from '../../data/initialDataModels';
import {
  getPlantUMLUrls,
  fetchPlantUMLSvg,
  downloadPlantUMLGraphic
} from '../../services/plantumlService';
import Icon from '../ui/Icon';

// Helper to parse FK string formats:
// "tb_metas(id)", "nucleo.tb_servicio(servicio_id)", "tb_metas(id) ON DELETE CASCADE", "tb_ventas.id", etc.
function parseForeignKey(fk) {
  if (!fk) return null;
  const clean = fk.replace(/ON DELETE.*$/i, '').replace(/ON UPDATE.*$/i, '').trim();

  // Case 1: table(column) or schema.table(column)
  let m = clean.match(/^([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)?)\s*\(\s*([a-zA-Z0-9_]+)\s*\)/);
  if (m) return { sourceTable: m[1], sourceCol: m[2] };

  // Case 2: schema.table.column
  m = clean.match(/^([a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)$/);
  if (m) return { sourceTable: m[1], sourceCol: m[2] };

  // Case 3: table.column (no schema)
  m = clean.match(/^([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)$/);
  if (m) return { sourceTable: m[1], sourceCol: m[2] };

  // Case 4: bare table name
  m = clean.match(/^([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)?)$/);
  if (m) return { sourceTable: m[1], sourceCol: 'id' };

  return null;
}

// Helper to match table name with or without schema prefix
function matchesTableName(table, nameToMatch) {
  if (!table || !nameToMatch) return false;
  const tName = (table.tableName || '').toLowerCase().trim();
  const target = nameToMatch.toLowerCase().trim();

  if (tName === target) return true;
  if (target.includes('.') && target.split('.')[1] === tName) return true;
  if (tName.includes('.') && tName.split('.')[1] === target) return true;
  return false;
}

export default function DERModal({
  isOpen,
  onClose,
  tables = [],
  projectName = "Pathway (App MVP)",
  onNotify
}) {
  const [activeTab, setActiveTab] = useState('logical'); // 'logical' | 'physical' | 'puml' | 'sql'
  const [selectedRelationship, setSelectedRelationship] = useState(null);
  const [expandedTableIds, setExpandedTableIds] = useState(new Set());
  const [searchFilter, setSearchFilter] = useState('');
  const [filterOnlyConnected, setFilterOnlyConnected] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [copiedPuml, setCopiedPuml] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // PlantUML dynamic graphic renderer states
  const [pumlViewMode, setPumlViewMode] = useState('graphic');
  const [pumlSvg, setPumlSvg] = useState(null);
  const [pumlLoading, setPumlLoading] = useState(false);
  const [pumlError, setPumlError] = useState(null);
  const [pumlZoom, setPumlZoom] = useState(1);
  const [pumlFormat, setPumlFormat] = useState('svg');

  // Compute all relationships across tables
  const relationships = [];
  tables.forEach(table => {
    (table.attributes || []).forEach(attr => {
      if (attr.foreignKey) {
        const parsed = parseForeignKey(attr.foreignKey);
        if (parsed) {
          relationships.push({
            id: `${table.tableName}_${attr.name}_${parsed.sourceTable}`,
            sourceTable: parsed.sourceTable,
            sourceColumn: parsed.sourceCol,
            targetTable: table.tableName,
            targetColumn: attr.name,
            foreignKey: attr.name,
            cardinality: '1:N',
            nullable: attr.isNullable,
            description: attr.description
          });
        }
      }
    });
  });

  // Toggle individual table expansion
  const toggleExpandTable = (tableId) => {
    setExpandedTableIds(prev => {
      const next = new Set(prev);
      if (next.has(tableId)) {
        next.delete(tableId);
      } else {
        next.add(tableId);
      }
      return next;
    });
  };

  // Expand all / Collapse all attributes
  const handleExpandAll = () => {
    setExpandedTableIds(new Set(tables.map(t => t.id)));
    onNotify?.('Todos los atributos desglosados en el modelo lógico.');
  };

  const handleCollapseAll = () => {
    setExpandedTableIds(new Set());
    onNotify?.('Atributos comprimidos en el modelo lógico.');
  };

  // Handle relationship pill click
  const handleSelectRelationship = (rel) => {
    if (selectedRelationship?.id === rel.id) {
      setSelectedRelationship(null);
      onNotify?.('Resaltado de relación desactivado. Mostrando todas las entidades.');
    } else {
      setSelectedRelationship(rel);
      onNotify?.(`Relación seleccionada: ${rel.sourceTable} ───< 1:N >─── ${rel.targetTable} (fk: ${rel.foreignKey})`);
    }
  };

  // Filter tables for logical model view
  const filteredTables = tables.filter(table => {
    // Search query
    const q = searchFilter.toLowerCase().trim();
    const matchSearch = !q || (
      table.tableName.toLowerCase().includes(q) ||
      (table.name && table.name.toLowerCase().includes(q)) ||
      (table.attributes && table.attributes.some(a => a.name.toLowerCase().includes(q)))
    );

    // Only connected filter
    if (!filterOnlyConnected) return matchSearch;

    const hasRelations = relationships.some(r => 
      matchesTableName(table, r.sourceTable) || matchesTableName(table, r.targetTable)
    );
    return matchSearch && hasRelations;
  });

  const connectedCount = tables.filter(t => 
    relationships.some(r => matchesTableName(t, r.sourceTable) || matchesTableName(t, r.targetTable))
  ).length;

  const pumlCode = generatePlantUML(tables, projectName);
  const sqlCode = generateFullProjectSQL(tables, projectName);

  // File download helper
  const handleDownloadFile = (content, filename, mimeType) => {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onNotify?.(`Archivo "${filename}" descargado con éxito.`);
    } catch (_) {
      onNotify?.('Error al descargar el archivo.');
    }
  };

  const handleDownloadPUML = () => {
    const cleanName = (projectName || 'schema').toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const filename = `der_${cleanName}_${new Date().toISOString().split('T')[0]}.puml`;
    handleDownloadFile(pumlCode, filename, 'text/plain;charset=utf-8');
  };

  const handleDownloadSQL = () => {
    const cleanName = (projectName || 'schema').toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const filename = `ddl_${cleanName}_${new Date().toISOString().split('T')[0]}.sql`;
    handleDownloadFile(sqlCode, filename, 'text/sql;charset=utf-8');
  };

  const handleCopyPUML = () => {
    navigator.clipboard?.writeText(pumlCode);
    setCopiedPuml(true);
    setTimeout(() => setCopiedPuml(false), 2000);
    onNotify?.('Código PlantUML copiado al portapapeles.');
  };

  const handleCopySQL = () => {
    navigator.clipboard?.writeText(sqlCode);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
    onNotify?.('Script SQL copiado al portapapeles.');
  };

  const pumlUrls = getPlantUMLUrls(pumlCode);

  useEffect(() => {
    if (!isOpen || activeTab !== 'puml' || !pumlCode) return;

    let cancelled = false;
    setPumlLoading(true);
    setPumlError(null);

    fetchPlantUMLSvg(pumlCode)
      .then((svg) => {
        if (!cancelled) {
          setPumlSvg(svg);
          setPumlLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[PlantUML] Error loading SVG:', err);
          setPumlError(err?.message || 'Error al renderizar el gráfico PlantUML');
          setPumlLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, pumlCode]);

  const handleDownloadGraphic = (format = pumlFormat) => {
    const cleanName = (projectName || 'schema').toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const filenameBase = `der_${cleanName}_${new Date().toISOString().split('T')[0]}`;
    downloadPlantUMLGraphic(pumlCode, filenameBase, format);
    onNotify?.(`Descargando gráfico ${format.toUpperCase()} de PlantUML...`);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 animate-fadeIn">
      <div 
        className="w-full max-w-7xl h-[94vh] bg-surface-container-low border border-outline-variant rounded-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* ── Modal Header ── */}
        <div className="flex flex-wrap items-center justify-between p-4 sm:p-5 border-b border-outline-variant/60 bg-surface-container-lowest gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[4px]-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 font-space shrink-0">
              <Icon name="account_tree" className="text-[22px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-space text-base sm:text-lg font-bold text-ink tracking-tight truncate">
                  Diagrama Entidad-Relación (DER) & Modelo Lógico
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-primary/10 border border-primary/30 text-primary font-space text-xs font-semibold">
                  {projectName}
                </span>
              </div>
              <p className="font-jakarta text-xs text-on-surface-variant mt-0.5">
                {tables.length} entidades modeladas • {relationships.length} conexiones de llave foránea activas
              </p>
            </div>
          </div>

          {/* Quick Export & Close actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleDownloadPUML}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition-colors shadow-sm"
              title="Descargar diagrama en formato PlantUML (.puml)"
            >
              <Icon name="download" className="text-info text-[16px]" />
              <span>Exportar .puml</span>
            </button>

            <button
              onClick={handleDownloadSQL}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition-colors shadow-sm"
              title="Descargar script completo en formato SQL (.sql)"
            >
              <Icon name="file_download" className="text-primary text-[16px]" />
              <span>Exportar .sql</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink hover:bg-surface-container transition-colors ml-1"
              title="Cerrar DER"
            >
              <Icon name="close" className="text-[22px]" />
            </button>
          </div>
        </div>

        {/* ── View Mode Navigation Tabs ── */}
        <div className="flex items-center justify-between px-5 pt-3 border-b border-outline-variant/60 bg-surface-container-lowest text-xs font-space">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {/* TAB 1: MODELO LÓGICO */}
            <button
              onClick={() => setActiveTab('logical')}
              className={`flex items-center gap-2 px-4 py-2.5 border-b-2 font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'logical'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-ink'
              }`}
            >
              <Icon name="hub" className="text-[17px]" />
              <span>Modelo Lógico (Relaciones & Conexiones)</span>
            </button>

            {/* TAB 2: DER FÍSICO DETALLADO */}
            <button
              onClick={() => setActiveTab('physical')}
              className={`flex items-center gap-2 px-4 py-2.5 border-b-2 font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'physical'
                  ? 'border-warn text-warn'
                  : 'border-transparent text-on-surface-variant hover:text-ink'
              }`}
            >
              <Icon name="schema" className="text-[17px]" />
              <span>DER Físico (Detalle Completo)</span>
            </button>

            {/* TAB 3: PLANTUML */}
            <button
              onClick={() => setActiveTab('puml')}
              className={`flex items-center gap-2 px-4 py-2.5 border-b-2 font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'puml'
                  ? 'border-info text-info'
                  : 'border-transparent text-on-surface-variant hover:text-ink'
              }`}
            >
              <Icon name="account_tree" className="text-[17px]" />
              <span>PlantUML (.puml)</span>
            </button>

            {/* TAB 4: SCRIPT SQL */}
            <button
              onClick={() => setActiveTab('sql')}
              className={`flex items-center gap-2 px-4 py-2.5 border-b-2 font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'sql'
                  ? 'border-ok text-ok'
                  : 'border-transparent text-on-surface-variant hover:text-ink'
              }`}
            >
              <Icon name="code" className="text-[17px]" />
              <span>Script SQL DDL (.sql)</span>
            </button>
          </div>

          {/* Zoom controls for canvas */}
          {(activeTab === 'logical' || activeTab === 'physical') && (
            <div className="hidden sm:flex items-center gap-1.5 bg-surface-container px-2 py-1 rounded-lg border border-outline-variant mb-2 shrink-0">
              <button
                onClick={() => setZoomLevel(prev => Math.max(0.7, prev - 0.1))}
                className="p-1 rounded text-on-surface-variant hover:text-ink"
                title="Reducir zoom"
              >
                <Icon name="zoom_out" className="text-[15px]" />
              </button>
              <span className="font-mono text-xs text-ink px-1">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                onClick={() => setZoomLevel(prev => Math.min(1.3, prev + 0.1))}
                className="p-1 rounded text-on-surface-variant hover:text-ink"
                title="Aumentar zoom"
              >
                <Icon name="zoom_in" className="text-[15px]" />
              </button>
              <button
                onClick={() => setZoomLevel(1)}
                className="p-1 rounded text-on-surface-variant hover:text-ink text-xs font-mono ml-1"
                title="Restablecer zoom"
              >
                100%
              </button>
            </div>
          )}
        </div>

        {/* ── Content View Area ── */}
        <div className="flex-1 overflow-auto bg-surface-container-lowest/50 p-4 sm:p-6">
          
          {/* ════════════════════════════════════════════
              TAB 1: MODELO LÓGICO (RELACIONES & CONEXIONES)
          ════════════════════════════════════════════ */}
          {activeTab === 'logical' && (
            <div 
              className="flex flex-col gap-6 transition-transform origin-top-left"
              style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left' }}
            >
              
              {/* ── 1. Interactive Relationships Header & Clickable Pills ── */}
              <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="hub" className="text-primary text-[20px]" />
                    <h3 className="font-space text-xs sm:text-sm font-bold text-ink uppercase tracking-wider">
                      Conexiones y Relaciones entre Tablas ({relationships.length})
                    </h3>
                  </div>
                  <span className="text-on-surface-variant text-xs font-jakarta">
                    Haz clic en una relación para <strong>resaltar las tablas involucradas</strong> en el modelo lógico.
                  </span>
                </div>

                {/* Relationships Pills Flow */}
                {relationships.length === 0 ? (
                  <div className="p-4 rounded-xl bg-surface-container border border-outline-variant/60 text-xs text-on-surface-variant flex items-center gap-2">
                    <Icon name="info" className="text-warn text-[18px]" />
                    <span>No se han definido llaves foráneas en este proyecto aún. Puedes agregarlas editando una tabla o importando un script SQL con sentencias REFERENCES.</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {relationships.map((rel) => {
                      const isSelected = selectedRelationship?.id === rel.id;
                      return (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => handleSelectRelationship(rel)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono text-xs transition duration-200 cursor-pointer select-none text-left ${
                            isSelected
                              ? 'bg-primary/20 border-2 border-primary ring-2 ring-primary/50  scale-105'
                              : 'bg-surface-container-highest border border-outline-variant/80 hover:border-primary/50 text-ink'
                          }`}
                          title={`Hacer clic para resaltar la conexión: ${rel.sourceTable} y ${rel.targetTable}`}
                        >
                          <span className="text-ink font-bold">{rel.sourceTable}</span>
                          <span className="text-ok font-bold">───&lt; 1:N &gt;───</span>
                          <span className="text-info font-bold">{rel.targetTable}</span>
                          <span className="text-on-surface-variant text-xs bg-surface-container px-1.5 py-0.5 rounded border border-outline-variant">
                            fk: {rel.foreignKey}
                          </span>
                          {isSelected && (
                            <span className="w-2 h-2 rounded-full bg-primary ml-0.5"></span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Active Highlight Banner */}
                {selectedRelationship && (
                  <div className="bg-primary/10 border border-primary/50 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs font-space animate-fadeIn mt-1">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center text-primary shrink-0">
                        <Icon name="link" className="text-[18px]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-ink font-bold">Relación Activa:</span>
                          <span className="px-2 py-0.5 rounded bg-warn/20 border border-warn/40 text-warn font-mono font-bold">
                            👑 [Padre] {selectedRelationship.sourceTable} ({selectedRelationship.sourceColumn || 'id'})
                          </span>
                          <span className="text-ok font-mono font-bold">───&lt; 1:N &gt;───</span>
                          <span className="px-2 py-0.5 rounded bg-info/20 border border-info/40 text-info font-mono font-bold">
                            🔗 [Hija] {selectedRelationship.targetTable} ({selectedRelationship.foreignKey})
                          </span>
                        </div>
                        <p className="text-on-surface-variant text-xs font-jakarta mt-0.5">
                          Mostrando tablas involucradas resaltadas en dorado y cian. Los atributos clave se han desglosado automáticamente.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedRelationship(null)}
                      className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-ink font-space text-xs transition-colors flex items-center gap-1.5 ml-auto"
                    >
                      <Icon name="close" className="text-[15px]" />
                      <span>Quitar Resaltado (Ver Todas)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* ── 2. Toolbar & Compression Controls ── */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs font-space">
                
                {/* Search Bar & Filter */}
                <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[280px]">
                  <div className="relative flex-1 max-w-sm">
                    <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[16px]" />
                    <input
                      type="text"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Filtrar entidades en el modelo lógico..."
                      className="w-full h-8 bg-surface-container border border-outline-variant rounded-xl pl-9 pr-3 text-xs text-ink placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setFilterOnlyConnected(!filterOnlyConnected)}
                    className={`px-3 py-1.5 rounded-xl border text-xs transition-colors flex items-center gap-1.5 ${
                      filterOnlyConnected
                        ? 'bg-primary/20 border-primary text-primary font-semibold'
                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-ink'
                    }`}
                  >
                    <Icon name="polyline" className="text-[16px]" />
                    <span>Solo conectadas ({connectedCount})</span>
                  </button>
                </div>

                {/* Attribute Expand / Collapse Controls */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant text-ink transition-colors"
                    title="Desglosar y mostrar todos los atributos de todas las tablas"
                  >
                    <Icon name="unfold_more" className="text-primary text-[16px]" />
                    <span>Desglosar Atributos</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant text-ink transition-colors"
                    title="Mantener comprimidos los atributos para una vista compacta de relaciones"
                  >
                    <Icon name="unfold_less" className="text-info text-[16px]" />
                    <span>Comprimir Atributos</span>
                  </button>
                </div>

              </div>

              {/* ── 3. Logical Model Grid of Entities ── */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
                {filteredTables.map((table) => {
                  const pks = (table.attributes || []).filter(a => a.isPrimary);
                  const fks = (table.attributes || []).filter(a => a.foreignKey);

                  // Relationship highlighting state
                  const isSource = selectedRelationship && matchesTableName(table, selectedRelationship.sourceTable);
                  const isTarget = selectedRelationship && matchesTableName(table, selectedRelationship.targetTable);
                  const isHighlighted = isSource || isTarget;
                  const isDimmed = selectedRelationship && !isHighlighted;

                  // Expansion state: either user toggled it manually OR it's highlighted by an active relationship!
                  const isExpanded = expandedTableIds.has(table.id) || isHighlighted;

                  return (
                    <div
                      key={table.id}
                      className={`rounded-2xl overflow-hidden transition duration-300 flex flex-col ${
                        isSource
                          ? 'border-2 border-warn ring-4 ring-warn/25 bg-surface-container  scale-[1.02] z-20'
                          : isTarget
                          ? 'border-2 border-info ring-4 ring-info/25 bg-surface-container  scale-[1.02] z-20'
                          : isDimmed
                          ? 'opacity-25 grayscale-[50%] scale-[0.98] border border-outline-variant bg-surface-container-low'
                          : 'bg-surface-container-low border border-outline-variant hover:border-primary/60 shadow-md'
                      }`}
                    >
                      {/* Relationship Role Highlight Banner */}
                      {isSource && (
                        <div className="bg-warn/20 border-b border-warn/40 px-3.5 py-1.5 flex items-center justify-between text-warn font-space text-xs font-bold">
                          <div className="flex items-center gap-1.5">
                            <Icon name="workspace_premium" className="text-[16px]" />
                            <span>TABLA ORIGEN / PADRE (PK: {selectedRelationship.sourceColumn || 'id'})</span>
                          </div>
                          <span className="font-mono text-xs bg-warn/30 px-2 py-0.5 rounded">LADO 1</span>
                        </div>
                      )}

                      {isTarget && (
                        <div className="bg-info/20 border-b border-info/40 px-3.5 py-1.5 flex items-center justify-between text-info font-space text-xs font-bold">
                          <div className="flex items-center gap-1.5">
                            <Icon name="link" className="text-[16px]" />
                            <span>TABLA DESTINO / HIJA (FK: {selectedRelationship.foreignKey})</span>
                          </div>
                          <span className="font-mono text-xs bg-info/30 px-2 py-0.5 rounded">LADO N</span>
                        </div>
                      )}

                      {/* Entity Header */}
                      <div className="bg-surface-container p-3.5 border-b border-outline-variant flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon name="table_chart" className={`text-[20px] shrink-0 ${ isSource ? 'text-warn' : isTarget ? 'text-info' : 'text-primary' }`} />
                          <div className="min-w-0">
                            <h4 className="font-mono text-sm font-bold text-ink tracking-wide truncate">
                              {table.tableName}
                            </h4>
                            <span className="font-jakarta text-xs text-on-surface-variant truncate block">
                              {table.name}
                            </span>
                          </div>
                        </div>

                        {/* Breakdown Accordion Icon Button */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleExpandTable(table.id)}
                            className={`p-1.5 rounded-lg border transition-colors flex items-center justify-center ${
                              isExpanded
                                ? 'bg-primary/20 border-primary text-primary'
                                : 'bg-surface-container-highest border-outline-variant text-on-surface-variant hover:text-ink hover:border-primary/50'
                            }`}
                            title={isExpanded ? "Comprimir atributos de esta tabla" : "Desglosar campos y atributos"}
                          >
                            <Icon name={isExpanded ? 'expand_less' : 'expand_more'} className="text-[18px]" />
                          </button>
                        </div>
                      </div>

                      {/* ── COMPRESSED STATE (Campos Atributos Comprimidos) ── */}
                      {!isExpanded ? (
                        <div className="p-3.5 flex flex-col gap-2.5 bg-surface-container-lowest/40">
                          {/* Quick Keys Summary */}
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                            {pks.length > 0 && (
                              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-warn/10 border border-warn/30 text-warn text-xs">
                                <span className="font-bold">PK:</span>
                                <span>{pks.map(p => p.name).join(', ')}</span>
                              </div>
                            )}

                            {fks.length > 0 ? (
                              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-info/10 border border-info/30 text-info text-xs">
                                <span className="font-bold">FK:</span>
                                <span>{fks.map(f => f.name).join(', ')}</span>
                              </div>
                            ) : (
                              <span className="text-xs text-on-surface-variant/60 font-space">Sin llaves foráneas</span>
                            )}
                          </div>

                          {/* Compressed Attributes Hint */}
                          <button
                            type="button"
                            onClick={() => toggleExpandTable(table.id)}
                            className="w-full py-2 px-3 rounded-xl bg-surface-container-highest/60 hover:bg-surface-container-highest border border-dashed border-outline-variant text-left flex items-center justify-between text-xs font-space text-on-surface-variant hover:text-ink transition-colors group"
                          >
                            <span className="truncate">
                              {table.attributes?.length || 0} atributos comprimidos
                            </span>
                            <span className="flex items-center gap-1 text-primary text-xs font-medium group-hover:underline">
                              <span>Desglosar</span>
                              <Icon name="expand_more" className="text-sm" />
                            </span>
                          </button>
                        </div>
                      ) : (
                        /* ── DESGLOSADO / EXPANDED STATE (Campos Visibles) ── */
                        <div className="p-3 divide-y divide-outline-variant/30 text-xs bg-surface-container-lowest/30 animate-fadeIn">
                          {(table.attributes || []).map((col) => {
                            const isHighlightedCol = 
                              (isSource && col.isPrimary && col.name === (selectedRelationship?.sourceColumn || 'id')) ||
                              (isTarget && col.foreignKey && col.name === selectedRelationship?.foreignKey);

                            return (
                              <div
                                key={col.id}
                                className={`py-1.5 px-2 flex items-center justify-between gap-2 rounded transition-colors ${
                                  isHighlightedCol
                                    ? isSource 
                                      ? 'bg-warn/20 border border-warn/40 text-warn' 
                                      : 'bg-info/20 border border-info/40 text-info'
                                    : 'hover:bg-surface-container-highest/40'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {col.isPrimary ? (
                                    <span 
                                      className="w-5 h-5 rounded bg-warn/20 text-warn font-mono text-xs font-bold border border-warn/30 flex items-center justify-center shrink-0" 
                                      title="Primary Key (Llave Primaria)"
                                    >
                                      PK
                                    </span>
                                  ) : col.foreignKey ? (
                                    <span 
                                      className="w-5 h-5 rounded bg-info/20 text-info font-mono text-xs font-bold border border-info/30 flex items-center justify-center shrink-0" 
                                      title={`Foreign Key: ${col.foreignKey}`}
                                    >
                                      FK
                                    </span>
                                  ) : (
                                    <span className="w-5 h-5 flex items-center justify-center text-on-surface-variant/40 shrink-0 font-mono text-xs">
                                      •
                                    </span>
                                  )}

                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className={`font-mono text-xs truncate ${
                                      col.isPrimary 
                                        ? 'text-warn font-bold' 
                                        : col.foreignKey 
                                        ? 'text-info font-medium' 
                                        : 'text-ink'
                                    }`}>
                                      {col.name}
                                    </span>

                                    {/* Specific connection tag */}
                                    {isHighlightedCol && (
                                      <span className={`px-1.5 py-0.2 rounded text-xs font-space font-bold uppercase tracking-wider shrink-0 ${
                                        isSource ? 'bg-amber text-amber-on' : 'bg-info text-ink'
                                      }`}>
                                        {isSource ? 'PK Referenciada' : 'FK Vinculada'}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 font-mono text-xs">
                                  <span className="text-on-surface-variant text-xs">
                                    {col.type}
                                  </span>
                                  {!col.isNullable && (
                                    <span className="text-ok font-bold text-xs bg-ok/40 px-1 rounded">
                                      NN
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Entity Footer */}
                      <div className="bg-surface-container/60 p-2.5 border-t border-outline-variant/60 flex items-center justify-between text-xs font-space text-on-surface-variant">
                        <span>{table.storageTarget?.includes('SQLite') ? 'SQLite Móvil' : 'PostgreSQL'}</span>
                        <span>{pks.length} PK • {fks.length} FK</span>
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
          )}

          {/* ════════════════════════════════════════════
              TAB 2: DER FÍSICO (DETALLE COMPLETO DE ATRIBUTOS)
          ════════════════════════════════════════════ */}
          {activeTab === 'physical' && (
            <div 
              className="flex flex-col gap-8 transition-transform origin-top-left"
              style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left' }}
            >
              
              {/* Relationships summary pills banner */}
              {relationships.length > 0 && (
                <div className="bg-surface-container-low border border-outline-variant rounded-xl p-3.5 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="polyline" className="text-primary text-[18px]" />
                    <span className="font-space text-xs font-bold text-ink uppercase tracking-wider">
                      Relaciones y Llaves Foráneas Detectadas ({relationships.length})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {relationships.map((rel) => (
                      <div 
                        key={rel.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-highest border border-outline-variant/80 font-mono text-xs"
                      >
                        <span className="text-ink font-bold">{rel.sourceTable}</span>
                        <span className="text-ok font-bold">───&lt; 1:N &gt;───</span>
                        <span className="text-info font-bold">{rel.targetTable}</span>
                        <span className="text-on-surface-variant text-xs bg-surface-container px-1.5 py-0.5 rounded border border-outline-variant">
                          fk: {rel.foreignKey}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Grid of Entity Schema Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
                {tables.map((table) => {
                  const pks = (table.attributes || []).filter(a => a.isPrimary);
                  const fks = (table.attributes || []).filter(a => a.foreignKey);

                  return (
                    <div
                      key={table.id}
                      className="bg-surface-container-low border-2 border-outline-variant rounded-2xl overflow-hidden hover:border-primary transition duration-200 flex flex-col"
                    >
                      {/* Entity Header */}
                      <div className="bg-surface-container p-3.5 border-b border-outline-variant flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon name="table_chart" className="text-primary text-[18px] shrink-0" />
                          <div className="min-w-0">
                            <h3 className="font-mono text-sm font-bold text-ink tracking-wide truncate">
                              {table.tableName}
                            </h3>
                            <span className="font-jakarta text-xs text-on-surface-variant truncate block">
                              {table.name}
                            </span>
                          </div>
                        </div>

                        <span className="font-mono text-xs text-info bg-info/60 border border-info/40 px-2 py-0.5 rounded shrink-0">
                          {table.storageTarget?.includes('SQLite') ? 'SQLite Móvil' : 'PostgreSQL'}
                        </span>
                      </div>

                      {/* Columns List (Schema View) */}
                      <div className="p-3 divide-y divide-outline-variant/30 text-xs">
                        {(table.attributes || []).map((col) => (
                          <div
                            key={col.id}
                            className="py-1.5 px-2 flex items-center justify-between gap-2 hover:bg-surface-container-highest/40 rounded transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {col.isPrimary ? (
                                <span className="w-5 h-5 rounded bg-warn/20 text-warn font-mono text-xs font-bold border border-warn/30 flex items-center justify-center shrink-0" title="Primary Key">
                                  PK
                                </span>
                              ) : col.foreignKey ? (
                                <span className="w-5 h-5 rounded bg-info/20 text-info font-mono text-xs font-bold border border-info/30 flex items-center justify-center shrink-0" title={`Foreign Key: ${col.foreignKey}`}>
                                  FK
                                </span>
                              ) : (
                                <span className="w-5 h-5 flex items-center justify-center text-on-surface-variant/40 shrink-0 text-center font-mono text-xs">
                                  •
                                </span>
                              )}

                              <span className={`font-mono text-xs truncate ${col.isPrimary ? 'text-warn font-bold' : col.foreignKey ? 'text-info font-medium' : 'text-ink'}`}>
                                {col.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 font-mono text-xs">
                              <span className="text-on-surface-variant text-xs">
                                {col.type}
                              </span>
                              {!col.isNullable && (
                                <span className="text-ok font-bold text-xs bg-ok/40 px-1 rounded">
                                  NN
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Entity Footer */}
                      <div className="bg-surface-container/60 p-2.5 border-t border-outline-variant/60 flex items-center justify-between text-xs font-space text-on-surface-variant">
                        <span>{table.attributes?.length || 0} atributos</span>
                        <span>{pks.length} PK • {fks.length} FK</span>
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
          )}

          {/* ════════════════════════════════════════════
              TAB 3: CÓDIGO & GRÁFICO PLANTUML (.PUML)
          ════════════════════════════════════════════ */}
          {activeTab === 'puml' && (
            <div className="flex flex-col gap-4">
              
              {/* Header and Controls Bar */}
              <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-info/80 border border-info/60 flex items-center justify-center text-info">
                    <Icon name="account_tree" className="text-[20px]" />
                  </div>
                  <div>
                    <h3 className="font-space text-sm font-bold text-ink flex items-center gap-2">
                      <span>Diagrama PlantUML (.puml)</span>
                      <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-info/50 text-info border border-info/50">
                        Node.js On-The-Fly
                      </span>
                    </h3>
                    <p className="font-jakarta text-xs text-on-surface-variant">
                      Conversión y renderizado dinámico a gráficos vectoriales SVG, PNG y EPS desde el código fuente
                    </p>
                  </div>
                </div>

                {/* Mode Selector & Format Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center bg-surface-container-lowest border border-outline-variant rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setPumlViewMode('graphic')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-space transition-colors ${
                        pumlViewMode === 'graphic'
                          ? 'bg-info/20 text-info border border-info/40 font-semibold'
                          : 'text-on-surface-variant hover:text-ink'
                      }`}
                    >
                      <Icon name="image" className="text-[16px]" />
                      <span>Vista Gráfica</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPumlViewMode('code')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-space transition-colors ${
                        pumlViewMode === 'code'
                          ? 'bg-info/20 text-info border border-info/40 font-semibold'
                          : 'text-on-surface-variant hover:text-ink'
                      }`}
                    >
                      <Icon name="code" className="text-[16px]" />
                      <span>Código (.puml)</span>
                    </button>
                  </div>

                  {pumlViewMode === 'graphic' && (
                    <>
                      {/* Format Selector */}
                      <div className="flex items-center bg-surface-container-lowest border border-outline-variant rounded-lg p-0.5 text-xs font-mono">
                        {['svg', 'png', 'eps'].map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setPumlFormat(fmt)}
                            className={`px-2 py-1 rounded uppercase tracking-wider text-xs transition-colors ${
                              pumlFormat === fmt
                                ? 'bg-info text-ground font-bold'
                                : 'text-on-surface-variant hover:text-ink'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>

                      {/* Zoom controls */}
                      <div className="flex items-center bg-surface-container-lowest border border-outline-variant rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => setPumlZoom((prev) => Math.max(0.4, Number((prev - 0.2).toFixed(1))))}
                          className="p-1 text-on-surface-variant hover:text-ink transition-colors"
                          title="Alejar (-)"
                        >
                          <Icon name="zoom_out" className="text-[16px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPumlZoom(1)}
                          className="px-2 py-0.5 text-xs font-mono text-info hover:text-ink transition-colors"
                          title="Restablecer zoom al 100%"
                        >
                          {Math.round(pumlZoom * 100)}%
                        </button>
                        <button
                          type="button"
                          onClick={() => setPumlZoom((prev) => Math.min(2.5, Number((prev + 0.2).toFixed(1))))}
                          className="p-1 text-on-surface-variant hover:text-ink transition-colors"
                          title="Acercar (+)"
                        >
                          <Icon name="zoom_in" className="text-[16px]" />
                        </button>
                      </div>
                    </>
                  )}

                  {/* Actions */}
                  {pumlViewMode === 'graphic' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDownloadGraphic(pumlFormat)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-info hover:bg-info text-ground font-space font-semibold text-xs transition-colors shadow-sm"
                      >
                        <Icon name="download" className="text-[16px]" />
                        <span>Descargar {pumlFormat.toUpperCase()}</span>
                      </button>
                      {pumlUrls.svgUrl && (
                        <a
                          href={pumlFormat === 'png' ? pumlUrls.pngUrl : pumlUrls.svgUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-on-surface-variant hover:text-ink transition-colors"
                          title="Abrir gráfico en pestaña nueva"
                        >
                          <Icon name="open_in_new" className="text-[16px]" />
                        </a>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleCopyPUML}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition-colors"
                      >
                        <Icon name={copiedPuml ? 'check' : 'content_copy'} className="text-info text-[16px]" />
                        <span>{copiedPuml ? '¡Copiado!' : 'Copiar PUML'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadPUML}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-info hover:bg-info text-ground font-space font-semibold text-xs transition-colors shadow-sm"
                      >
                        <Icon name="download" className="text-[16px]" />
                        <span>Descargar .puml</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* View Content: Graphic vs Code */}
              {pumlViewMode === 'graphic' ? (
                <div className="relative bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden min-h-[460px] max-h-[68vh] flex flex-col">
                  {pumlLoading && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60 gap-3">
                      <div className="w-10 h-10 border-3 border-info/30 border-t-info rounded-full animate-spin" />
                      <p className="font-space text-xs text-info animate-pulse">
                        Renderizando gráfico PlantUML con motor Node.js...
                      </p>
                    </div>
                  )}

                  {pumlError ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                      <Icon name="error" className="text-warn text-[36px]" />
                      <p className="font-space text-sm text-ink font-semibold">
                        No se pudo renderizar la vista gráfica automáticamente
                      </p>
                      <p className="font-jakarta text-xs text-on-surface-variant max-w-md">
                        {pumlError}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPumlLoading(true);
                            setPumlError(null);
                            fetchPlantUMLSvg(pumlCode)
                              .then((svg) => {
                                setPumlSvg(svg);
                                setPumlLoading(false);
                              })
                              .catch((err) => {
                                setPumlError(err?.message || 'Error al reintentar');
                                setPumlLoading(false);
                              });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-info hover:bg-info text-ground text-xs font-space font-semibold transition-colors"
                        >
                          Reintentar
                        </button>
                        <button
                          type="button"
                          onClick={() => setPumlViewMode('code')}
                          className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition-colors"
                        >
                          Ver Código Fuente
                        </button>
                      </div>
                    </div>
                  ) : pumlSvg ? (
                    <div className="flex-1 overflow-auto p-6 flex items-start justify-center bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px]">
                      <div
                        style={{
                          transform: `scale(${pumlZoom})`,
                          transformOrigin: 'top center',
                          transition: 'transform 0.15s ease-out'
                        }}
                        className="inline-block max-w-none rounded-lg bg-surface-container-lowest/90 p-4 border border-outline-variant/60 [&>svg]:max-w-none [&>svg]:h-auto"
                        dangerouslySetInnerHTML={{ __html: pumlSvg }}
                      />
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center p-8 text-center text-on-surface-variant font-jakarta text-xs">
                      Cargando vista previa del diagrama...
                    </div>
                  )}

                  {/* Footer status bar */}
                  <div className="px-4 py-2 border-t border-outline-variant/60 bg-surface-container-lowest/80 flex items-center justify-between text-xs font-mono text-on-surface-variant">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-ok animate-pulse" />
                        <span>Motor: Node.js / PlantUML SVG Vectorial</span>
                      </span>
                      <span>•</span>
                      <span>Entidades: {tables.length}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span>Zoom: {Math.round(pumlZoom * 100)}%</span>
                      <span>•</span>
                      <span>Formato activo: {pumlFormat.toUpperCase()}</span>
                    </div>
                  </div>
                </div>
              ) : (
                /* PUML Code display */
                <div className="relative">
                  <pre className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 font-mono text-xs text-info leading-relaxed overflow-x-auto selection:bg-info selection:text-ink">
                    <code>{pumlCode}</code>
                  </pre>
                </div>
              )}

            </div>
          )}

          {/* ════════════════════════════════════════════
              TAB 4: SCRIPT SQL DDL (.SQL)
          ════════════════════════════════════════════ */}
          {activeTab === 'sql' && (
            <div className="flex flex-col gap-4">
              
              <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Icon name="terminal" className="text-primary text-[22px]" />
                  <div>
                    <h3 className="font-space text-sm font-bold text-ink">Script DDL SQL Completo</h3>
                    <p className="font-jakarta text-xs text-on-surface-variant">
                      Sentencias CREATE TABLE, restricciones PRIMARY KEY, FOREIGN KEY y comentarios COMMENT ON COLUMN
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopySQL}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition-colors"
                  >
                    <Icon name={copiedSql ? 'check' : 'content_copy'} className="text-primary text-[16px]" />
                    <span>{copiedSql ? '¡Copiado!' : 'Copiar SQL'}</span>
                  </button>

                  <button
                    onClick={handleDownloadSQL}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-amber-on font-space font-bold text-xs transition-colors shadow-sm"
                  >
                    <Icon name="file_download" className="text-[16px]" />
                    <span>Descargar .sql</span>
                  </button>
                </div>
              </div>

              {/* SQL Code display */}
              <div className="relative">
                <pre className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 font-mono text-xs text-primary leading-relaxed overflow-x-auto selection:bg-primary selection:text-surface">
                  <code>{sqlCode}</code>
                </pre>
              </div>

            </div>
          )}

        </div>

        {/* ── Modal Footer ── */}
        <div className="flex items-center justify-between p-4 border-t border-outline-variant/60 bg-surface-container-lowest text-xs font-space">
          <div className="flex items-center gap-2 text-on-surface-variant">
            <Icon name="verified" className="text-primary text-[16px]" />
            <span>Modelo Lógico & DER conforme a arquitectura de datos de Pathrimonio</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition-colors"
            >
              Cerrar
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
