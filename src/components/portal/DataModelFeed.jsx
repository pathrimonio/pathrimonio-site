import React, { useEffect, useMemo, useRef, useState } from 'react';
import DataModelCard from './DataModelCard';
import DataModelBoard from './DataModelBoard';
import { 
  STORAGE_TARGET_OPTIONS, 
  TABLE_STATUS_OPTIONS, 
  DATA_MODULE_OPTIONS,
  generateTableDDL
} from '../../data/initialDataModels';
import {
  buildBulkDDL,
  computeSelectedIdsInMarquee,
  normalizeMarqueeRect
} from '../../utils/dataModelSelection';
import {
  classifyDataModelOrigin,
  countTablesByOrigin,
  DATA_MODEL_ORIGINS,
  groupTablesByOrigin
} from '../../utils/dataModelOrigin';

export default function DataModelFeed({
  tables = [],
  onEditTable,
  onDuplicateTable,
  onDeleteTable,
  onQuickStatusChange,
  searchQuery,
  setSearchQuery,
  onOpenCreateModal
}) {
  const [selectedStorage, setSelectedStorage] = useState('Todos');
  const [selectedStatus, setSelectedStatus] = useState('Todos');
  const [selectedModule, setSelectedModule] = useState('Todos');
  const [selectedOrigin, setSelectedOrigin] = useState('Todos'); // 'Todos' | 'usuario' | 'ia' | 'formalia'
  const [collapsedOrigins, setCollapsedOrigins] = useState({});
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'name' | 'attributes' | 'status'
  const [viewMode, setViewMode] = useState('board'); // 'board' | 'list'
  const [selectedListIds, setSelectedListIds] = useState([]);
  const [copiedBulkList, setCopiedBulkList] = useState(false);
  const [marqueeVisual, setMarqueeVisual] = useState(null);
  const listContainerRef = useRef(null);
  const dragStateRef = useRef(null);

  const handleClearAllFilters = () => {
    setSelectedStorage('Todos');
    setSelectedStatus('Todos');
    setSelectedModule('Todos');
    setSelectedOrigin('Todos');
    setSearchQuery?.('');
  };

  const originCounts = useMemo(() => countTablesByOrigin(tables), [tables]);

  // Filtering
  const filteredTables = tables.filter(table => {
    // Origin filter
    const matchOrigin =
      selectedOrigin === 'Todos' || classifyDataModelOrigin(table).key === selectedOrigin;

    // Storage target filter
    const matchStorage = selectedStorage === 'Todos' || table.storageTarget === selectedStorage;

    // Status filter
    const matchStatus = selectedStatus === 'Todos' || table.status === selectedStatus;

    // Module filter
    const matchModule = selectedModule === 'Todos' || table.module === selectedModule;

    // Search query
    const q = (searchQuery || '').toLowerCase().trim();
    if (!q) return matchOrigin && matchStorage && matchStatus && matchModule;

    const matchQ = 
      table.tableName.toLowerCase().includes(q) ||
      table.name.toLowerCase().includes(q) ||
      (table.description && table.description.toLowerCase().includes(q)) ||
      (table.storageTarget && table.storageTarget.toLowerCase().includes(q)) ||
      (table.storageLocation && table.storageLocation.toLowerCase().includes(q)) ||
      (table.attributes && table.attributes.some(a => 
        a.name.toLowerCase().includes(q) || 
        a.type.toLowerCase().includes(q) || 
        (a.description && a.description.toLowerCase().includes(q))
      ));

    return matchOrigin && matchStorage && matchStatus && matchModule && matchQ;
  });

  // Sorting
  const sortedTables = [...filteredTables].sort((a, b) => {
    if (sortBy === 'recent') {
      return (b.isNewlyImported ? 1 : 0) - (a.isNewlyImported ? 1 : 0);
    }
    if (sortBy === 'name') {
      return a.tableName.localeCompare(b.tableName);
    }
    if (sortBy === 'attributes') {
      return (b.attributes?.length || 0) - (a.attributes?.length || 0);
    }
    if (sortBy === 'status') {
      return (a.status || '').localeCompare(b.status || '');
    }
    return 0;
  });

  const selectedListIdSet = useMemo(() => new Set(selectedListIds), [selectedListIds]);
  const selectedListTables = useMemo(
    () => sortedTables.filter((t) => selectedListIdSet.has(String(t.id))),
    [sortedTables, selectedListIdSet]
  );
  const originSections = useMemo(() => groupTablesByOrigin(sortedTables), [sortedTables]);

  const handleToggleCollapseOrigin = (originKey) => {
    setCollapsedOrigins((prev) => ({ ...prev, [originKey]: !prev[originKey] }));
  };

  const handleSelectSectionTables = (sectionTables) => {
    const sectionIds = sectionTables.map((t) => String(t.id));
    setSelectedListIds((prev) => {
      const prevSet = new Set(prev);
      const allSelected = sectionIds.every((id) => prevSet.has(id));
      if (allSelected) {
        return prev.filter((id) => !sectionIds.includes(id));
      }
      return Array.from(new Set([...prev, ...sectionIds]));
    });
  };

  const handleDeleteSectionTables = (originLabel, sectionTables) => {
    if (!onDeleteTable || sectionTables.length === 0) return;
    const confirmed = window.confirm(
      `¿Eliminar las ${sectionTables.length} entidades de "${originLabel}"? Esta acción no se puede deshacer.`
    );
    if (!confirmed) return;
    const deletedIds = new Set(sectionTables.map((t) => String(t.id)));
    sectionTables.forEach((t) => onDeleteTable(t.id));
    setSelectedListIds((prev) => prev.filter((id) => !deletedIds.has(id)));
  };

  useEffect(() => {
    const handleMouseMove = (ev) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const dx = ev.clientX - drag.startX;
      const dy = ev.clientY - drag.startY;
      if (!drag.active && Math.hypot(dx, dy) < 6) return;
      drag.active = true;

      const viewportRect = normalizeMarqueeRect(
        { x: drag.startX, y: drag.startY },
        { x: ev.clientX, y: ev.clientY }
      );

      const containerEl = listContainerRef.current;
      if (containerEl) {
        const containerRect = containerEl.getBoundingClientRect();
        setMarqueeVisual({
          left: viewportRect.left - containerRect.left,
          top: viewportRect.top - containerRect.top,
          width: viewportRect.width,
          height: viewportRect.height
        });

        const cardNodes = containerEl.querySelectorAll('[data-table-card-id]');
        const cardBoxes = Array.from(cardNodes).map((el) => ({
          id: el.getAttribute('data-table-card-id'),
          rect: el.getBoundingClientRect()
        }));
        const hitIds = computeSelectedIdsInMarquee(viewportRect, cardBoxes);
        setSelectedListIds(
          drag.additive
            ? Array.from(new Set([...drag.baseIds, ...hitIds]))
            : hitIds
        );
      }
    };

    const handleMouseUp = () => {
      if (!dragStateRef.current) return;
      dragStateRef.current = null;
      setMarqueeVisual(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const handleListMouseDown = (ev) => {
    if (viewMode !== 'list' || ev.button !== 0) return;
    if (ev.target.closest('button, input, select, textarea, a, label')) return;
    dragStateRef.current = {
      startX: ev.clientX,
      startY: ev.clientY,
      additive: ev.shiftKey || ev.ctrlKey || ev.metaKey,
      baseIds: selectedListIds,
      active: false
    };
  };

  const handleToggleListSelect = (id) => {
    setSelectedListIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopyBulkListDDL = () => {
    if (selectedListTables.length === 0) return;
    const ddl = buildBulkDDL(selectedListTables, generateTableDDL);
    navigator.clipboard?.writeText(ddl);
    setCopiedBulkList(true);
    window.setTimeout(() => setCopiedBulkList(false), 2000);
  };

  const handleApproveSelectedList = () => {
    if (!onQuickStatusChange) return;
    selectedListTables.forEach((t) => onQuickStatusChange(t.id, 'Aprobado por Arquitectura'));
  };

  const handleDeleteSelectedList = () => {
    if (!onDeleteTable || selectedListTables.length === 0) return;
    selectedListTables.forEach((t) => onDeleteTable(t.id));
    setSelectedListIds([]);
  };

  return (
    <div className="flex flex-col gap-5 w-full">
      
      {/* ── Search & Filter Controls ── */}
      <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center gap-2.5 sm:gap-3 shadow-sm">
        
        {/* Search Bar (Adaptive Width) */}
        <div className="relative flex-1 min-w-[240px] sm:min-w-[260px] lg:min-w-[300px] w-full">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por tabla (ej. tb_metas, tb_ventas), atributo (ej. user_id), motor o regla..."
            className="w-full bg-surface-container-highest border border-outline-variant rounded-xl pl-10 pr-9 py-2 text-xs font-jakarta text-white placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-white"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          )}
        </div>

        {/* Dropdown Filters & Actions (Adaptive Width Group) */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs font-space w-full lg:w-auto shrink-0 justify-between sm:justify-start">
          <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            
            {/* Storage Engine Filter */}
            <div className="w-full min-w-0 sm:w-auto sm:min-w-[130px] flex items-center gap-1.5 bg-surface-container-highest px-2.5 sm:px-3 py-1.5 rounded-xl border border-outline-variant hover:border-outline focus-within:border-primary transition-colors overflow-hidden">
              <span className="text-on-surface-variant font-medium text-[11px] shrink-0">Motor:</span>
              <select
                value={selectedStorage}
                onChange={(e) => setSelectedStorage(e.target.value)}
                className="w-full min-w-0 max-w-full bg-transparent text-white font-medium focus:outline-none cursor-pointer truncate text-xs"
              >
                {STORAGE_TARGET_OPTIONS.map(opt => (
                  <option key={opt} value={opt} className="bg-surface-container-highest text-white">
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="w-full min-w-0 sm:w-auto sm:min-w-[130px] flex items-center gap-1.5 bg-surface-container-highest px-2.5 sm:px-3 py-1.5 rounded-xl border border-outline-variant hover:border-outline focus-within:border-primary transition-colors overflow-hidden">
              <span className="text-on-surface-variant font-medium text-[11px] shrink-0">Estado:</span>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full min-w-0 max-w-full bg-transparent text-white font-medium focus:outline-none cursor-pointer truncate text-xs"
              >
                {TABLE_STATUS_OPTIONS.map(st => (
                  <option key={st} value={st} className="bg-surface-container-highest text-white">
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* Module Filter */}
            <div className="col-span-2 sm:col-span-1 w-full min-w-0 sm:w-auto sm:min-w-[145px] flex items-center gap-1.5 bg-surface-container-highest px-2.5 sm:px-3 py-1.5 rounded-xl border border-outline-variant hover:border-outline focus-within:border-primary transition-colors overflow-hidden">
              <span className="text-on-surface-variant font-medium text-[11px] shrink-0">Módulo:</span>
              <select
                value={selectedModule}
                onChange={(e) => setSelectedModule(e.target.value)}
                className="w-full min-w-0 max-w-full bg-transparent text-white font-medium focus:outline-none cursor-pointer truncate text-xs"
              >
                {DATA_MODULE_OPTIONS.map(mod => (
                  <option key={mod} value={mod} className="bg-surface-container-highest text-white">
                    {mod}
                  </option>
                ))}
              </select>
            </div>

          </div>

          {/* Sort By & Nueva Tabla Button */}
          <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
            <div className="flex-1 sm:flex-initial min-w-0 sm:min-w-[140px] flex items-center gap-1.5 bg-surface-container-highest px-2.5 sm:px-3 py-1.5 rounded-xl border border-outline-variant hover:border-outline focus-within:border-primary transition-colors overflow-hidden">
              <span className="material-symbols-outlined text-on-surface-variant text-[16px] shrink-0">sort</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full min-w-0 max-w-full bg-transparent text-white font-medium focus:outline-none cursor-pointer truncate text-xs"
              >
                <option value="recent" className="bg-surface-container-highest text-white">Más Recientes</option>
                <option value="name" className="bg-surface-container-highest text-white">Nombre de Tabla</option>
                <option value="attributes" className="bg-surface-container-highest text-white">Nº de Atributos</option>
                <option value="status" className="bg-surface-container-highest text-white">Estado Arquitectura</option>
              </select>
            </div>

            {onOpenCreateModal && (
              <button
                onClick={onOpenCreateModal}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary hover:bg-[#e09419] text-on-primary font-space font-semibold text-xs transition-all shadow-sm whitespace-nowrap cursor-pointer active:scale-[0.98] shrink-0"
                title="Diseñar nueva tabla"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                <span>Nueva Tabla</span>
              </button>
            )}
          </div>
        </div>

      </div>

      {/* ── Seccionado y Categorización por Origen ── */}
      <div className="bg-surface-container-low border border-outline-variant rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs font-space">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-on-surface-variant mr-1 flex items-center gap-1">
            <span className="material-symbols-outlined text-[15px] text-primary">category</span>
            <span>Origen:</span>
          </span>

          <button
            type="button"
            onClick={() => setSelectedOrigin('Todos')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-[11px] transition-colors cursor-pointer ${
              selectedOrigin === 'Todos'
                ? 'bg-primary text-on-primary border-primary font-bold shadow-xs'
                : 'bg-surface-container-highest border-outline-variant text-on-surface-variant hover:text-white'
            }`}
          >
            <span>Todos</span>
            <span className="font-mono text-[10px] opacity-85">({originCounts.all})</span>
          </button>

          {['usuario', ...(originCounts.ia > 0 || selectedOrigin === 'ia' ? ['ia'] : []), 'formalia'].map((key) => {
            const meta = DATA_MODEL_ORIGINS[key];
            const count = originCounts[key] || 0;
            const active = selectedOrigin === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedOrigin(key)}
                title={meta.description}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary text-on-primary border-primary font-bold shadow-xs'
                    : 'bg-surface-container-highest border-outline-variant text-on-surface-variant hover:text-white'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-on-primary' : meta.dotClass}`}></span>
                <span>{meta.label}</span>
                <span className="font-mono text-[10px] opacity-85">({count})</span>
              </button>
            );
          })}
        </div>

        {onDeleteTable && originCounts.formalia > 0 && selectedOrigin === 'formalia' && (
          <button
            type="button"
            onClick={() =>
              handleDeleteSectionTables(
                'FORMALIA Studio',
                sortedTables.filter((t) => classifyDataModelOrigin(t).key === 'formalia')
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-[11px] font-medium cursor-pointer"
            title="Limpiar entidades conceptuales generadas por FORMALIA Studio sin afectar tablas SQL de usuario"
          >
            <span className="material-symbols-outlined text-[14px]">cleaning_services</span>
            <span>Limpiar conceptuales FORMALIA ({sortedTables.length})</span>
          </button>
        )}
      </div>

      {/* ── Table Count, View Toggle & Filter Feedback ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-space px-1">
        <span className="text-on-surface-variant">
          Mostrando <strong className="text-white">{sortedTables.length}</strong> de {tables.length} entidades de datos
        </span>
        <div className="flex items-center gap-2 ml-auto">
          {(selectedOrigin !== 'Todos' || selectedStorage !== 'Todos' || selectedStatus !== 'Todos' || selectedModule !== 'Todos' || searchQuery) && (
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="text-[11px] text-primary hover:underline flex items-center gap-1 font-semibold cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">filter_alt_off</span>
              <span>Limpiar filtros</span>
            </button>
          )}
          <div className="inline-flex items-center bg-surface-container-low border border-outline-variant rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                viewMode === 'board'
                  ? 'bg-primary text-on-primary font-bold shadow-xs'
                  : 'text-on-surface-variant hover:text-white'
              }`}
              title="Vista pizarra con tarjetas comprimidas (solo claves) y relaciones conectadas"
            >
              <span className="material-symbols-outlined text-[14px]">hub</span>
              <span>Pizarra Relacional</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-primary text-on-primary font-bold shadow-xs'
                  : 'text-on-surface-variant hover:text-white'
              }`}
              title="Vista lista detallada con todas las columnas"
            >
              <span className="material-symbols-outlined text-[14px]">view_agenda</span>
              <span>Lista Detallada</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Relational Whiteboard (Default) or Detailed List ── */}
      {sortedTables.length > 0 ? (
        viewMode === 'board' ? (
          <DataModelBoard
            tables={sortedTables}
            onEditTable={onEditTable}
            onDuplicateTable={onDuplicateTable}
            onDeleteTable={onDeleteTable}
            onQuickStatusChange={onQuickStatusChange}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {selectedListTables.length > 0 && (
              <div className="bg-surface-container-low border border-primary/40 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-space sticky top-2 z-20 shadow-lg">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-primary/20 border border-primary/40 text-primary font-mono font-bold">
                    {selectedListTables.length} {selectedListTables.length === 1 ? 'tabla seleccionada' : 'tablas seleccionadas'}
                  </span>
                  <span className="text-[11px] text-on-surface-variant hidden sm:inline">
                    Arrastra sobre el área para seleccionar varias tarjetas (Shift para sumar)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopyBulkListDDL}
                    className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-white text-[11px] cursor-pointer"
                  >
                    {copiedBulkList ? '¡DDL Copiado!' : `Copiar DDL (${selectedListTables.length})`}
                  </button>
                  {onQuickStatusChange && (
                    <button
                      type="button"
                      onClick={handleApproveSelectedList}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] cursor-pointer"
                    >
                      Aprobar ({selectedListTables.length})
                    </button>
                  )}
                  {onDeleteTable && (
                    <button
                      type="button"
                      onClick={handleDeleteSelectedList}
                      className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-red-500/20 border border-outline-variant text-red-300 text-[11px] cursor-pointer"
                    >
                      Eliminar ({selectedListTables.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedListIds([])}
                    className="p-1 text-on-surface-variant hover:text-white cursor-pointer"
                    title="Limpiar selección"
                  >
                    <span className="material-symbols-outlined text-[15px]">close</span>
                  </button>
                </div>
              </div>
            )}

            <div
              ref={listContainerRef}
              onMouseDown={handleListMouseDown}
              className="relative flex flex-col gap-6 select-none"
            >
              {marqueeVisual && (
                <div
                  className="pointer-events-none absolute z-30 rounded-lg border-2 border-primary bg-primary/15 shadow-[0_0_16px_rgba(245,166,35,0.25)]"
                  style={{
                    left: `${marqueeVisual.left}px`,
                    top: `${marqueeVisual.top}px`,
                    width: `${marqueeVisual.width}px`,
                    height: `${marqueeVisual.height}px`
                  }}
                />
              )}
              {originSections.map(({ origin, tables: sectionTables }) => {
                const isCollapsed = Boolean(collapsedOrigins[origin.key]);
                return (
                  <section key={origin.key} className="flex flex-col gap-4">
                    <div
                      className={`px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${origin.sectionClass}`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleCollapseOrigin(origin.key)}
                        className="flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px] text-white/90">
                          {origin.icon}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-space text-xs sm:text-sm font-bold text-white">
                              {origin.label}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-semibold ${origin.badgeClass}`}>
                              {sectionTables.length} {sectionTables.length === 1 ? 'entidad' : 'entidades'}
                            </span>
                          </div>
                          <p className="text-[11px] text-on-surface-variant hidden sm:block">
                            {origin.description}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectSectionTables(sectionTables)}
                          className="px-2.5 py-1 rounded-lg bg-surface-container-highest hover:bg-surface-container border border-outline-variant text-[11px] text-white cursor-pointer"
                        >
                          Seleccionar sección
                        </button>
                        {onDeleteTable && origin.key === 'formalia' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSectionTables(origin.label, sectionTables)}
                            className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-[11px] text-red-300 cursor-pointer"
                          >
                            Limpiar ({sectionTables.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleCollapseOrigin(origin.key)}
                          className="p-1 rounded-lg text-on-surface-variant hover:text-white cursor-pointer"
                          title={isCollapsed ? 'Expandir sección' : 'Colapsar sección'}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {isCollapsed ? 'expand_more' : 'expand_less'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {!isCollapsed && (
                      <div className="flex flex-col gap-5">
                        {sectionTables.map((table) => (
                          <DataModelCard
                            key={table.id}
                            table={table}
                            isSelected={selectedListIdSet.has(String(table.id))}
                            onToggleSelect={handleToggleListSelect}
                            onEdit={onEditTable}
                            onDuplicate={onDuplicateTable}
                            onDelete={onDeleteTable}
                            onQuickStatusChange={onQuickStatusChange}
                            onOpenDetail={onEditTable}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )
      ) : (
        <div className="bg-surface-container-low border border-dashed border-outline-variant rounded-2xl p-12 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-surface-container-highest flex items-center justify-center text-on-surface-variant">
            <span className="material-symbols-outlined text-[28px]">search_off</span>
          </div>
          <h3 className="font-space text-base font-bold text-white">
            No se encontraron tablas con los filtros seleccionados
          </h3>
          <p className="font-jakarta text-xs text-on-surface-variant max-w-md">
            {tables.length > 0
              ? `Hay ${tables.length} entidades en este proyecto, pero los filtros activos (motor, módulo o búsqueda) las están ocultando.`
              : 'No hay entidades de datos registradas en este proyecto todavía.'}
          </p>
          {tables.length > 0 ? (
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="mt-2 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-surface font-space font-bold text-xs transition-colors shadow-sm"
            >
              <span className="material-symbols-outlined text-[16px]">filter_alt_off</span>
              <span>Mostrar Todas las Entidades ({tables.length})</span>
            </button>
          ) : (
            onOpenCreateModal && (
              <button
                type="button"
                onClick={onOpenCreateModal}
                className="mt-2 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-surface font-space font-bold text-xs transition-colors shadow-sm"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                <span>Diseñar Primera Tabla</span>
              </button>
            )
          )}
        </div>
      )}

    </div>
  );
}
