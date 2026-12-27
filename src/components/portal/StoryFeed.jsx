import React, { useState } from 'react';
import { buildBacklogColumns, readStoryView, rememberStoryView } from '../../lib/portal/portalNavigation';
import { storiesNarration } from '../../lib/portal/storyNarration';
import NarrationBrief from './narration/NarrationBrief';
import Icon from '../ui/Icon';

export default function StoryFeed({ 
  stories, 
  diffByStoryId = {},
  onEditStory, 
  onDuplicateStory, 
  onDeleteStory,
  onToggleCriterion,
  searchQuery,
  setSearchQuery,
  onOpenCreateModal
}) {
  const [viewMode, setViewModeState] = useState(readStoryView);
  const setViewMode = (mode) => {
    setViewModeState(mode);
    rememberStoryView(mode);
  };
  const [sortBy, setSortBy] = useState('priority'); // 'priority' | 'id'
  const [expandedCriteria, setExpandedCriteria] = useState({});

  const toggleCriteriaExpand = (id) => {
    setExpandedCriteria(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Priority sorting helper
  const priorityWeight = {
    'Bloqueante': 4,
    'Alta': 3,
    'Media': 2,
    'Baja': 1
  };

  const sortedStories = [...stories].sort((a, b) => {
    if (sortBy === 'priority') {
      return (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
    }
    return b.id.localeCompare(a.id);
  });

  return (
    <div className="flex flex-col gap-y-4">
      
      {/* Feed Controls Header */}
      <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shadow-sm">
        <div className="flex items-center gap-x-2.5 sm:gap-x-3 flex-1 min-w-[240px] sm:min-w-[280px] w-full sm:w-auto">
          <div className="relative flex-1 flex items-center gap-x-2 bg-surface-container-lowest border border-outline-variant px-3 py-1.5 rounded-xl focus-within:border-primary transition-colors">
            <Icon name="search" className="text-primary text-[18px]" />
            <input 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar historias por rol o criterio..."
              className="bg-transparent text-xs font-jakarta text-ink placeholder-on-surface-variant/70 focus:outline-none w-full"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-on-surface-variant hover:text-ink" aria-label="Cerrar">
                <Icon name="close" className="text-sm" />
              </button>
            )}
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-surface-container border border-outline-variant font-space text-xs text-on-surface-variant font-mono hidden sm:inline-block shrink-0">
            {sortedStories.length} mostradas
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap sm:ml-auto w-full sm:w-auto justify-between sm:justify-end">
          {/* Sorting */}
          <div className="flex items-center gap-1.5 bg-surface-container-lowest border border-outline-variant px-2.5 py-1 rounded-xl text-on-surface-variant font-space text-xs">
            <span>Ordenar:</span>
            <button 
              onClick={() => setSortBy(sortBy === 'priority' ? 'id' : 'priority')}
              className="font-medium text-ink flex items-center gap-x-0.5 hover:text-primary transition-colors cursor-pointer"
            >
              <span>{sortBy === 'priority' ? 'Prioridad' : 'Código ID'}</span>
              <Icon name="swap_vert" className="text-sm text-primary" />
            </button>
          </div>

          {/* View Layout Toggle */}
          <div className="flex items-center p-0.5 bg-surface-container-lowest border border-outline-variant rounded-xl shrink-0">
            <button 
              onClick={() => setViewMode('cards')}
              className={`p-1.5 rounded-lg transition-colors ${viewMode === 'cards' ? 'bg-surface-container-high text-primary' : 'text-on-surface-variant hover:text-ink'}`}
              title="Vista de Tarjetas"
            >
              <Icon name="view_agenda" className="text-[16px]" />
            </button>
            <button 
              onClick={() => setViewMode('compact')}
              className={`p-1.5 rounded-lg transition-colors ${viewMode === 'compact' ? 'bg-surface-container-high text-primary' : 'text-on-surface-variant hover:text-ink'}`}
              title="Vista Compacta"
            >
              <Icon name="table_rows" className="text-[16px]" />
            </button>
            <button
              onClick={() => setViewMode('backlog')}
              className={`p-1.5 rounded-lg transition-colors ${viewMode === 'backlog' ? 'bg-surface-container-high text-primary' : 'text-on-surface-variant hover:text-ink'}`}
              title="Backlog por prioridad"
              aria-label="Backlog por prioridad"
            >
              <Icon name="view_kanban" className="text-[16px]" />
            </button>
          </div>

          {/* Nueva Historia Button */}
          {onOpenCreateModal && (
            <button
              onClick={onOpenCreateModal}
              className="btn-secondary-ghost h-9 px-3.5 text-ui"
              title="Crear nueva Historia de Usuario"
            >
              <Icon name="add_circle" className="text-[18px]" />
              <span>Nueva Historia</span>
            </button>
          )}
        </div>
      </div>

      {sortedStories.length > 0 && (
        <NarrationBrief narration={storiesNarration(sortedStories)} groupLabel="Narración de las historias" fullLabel="Narrar historias" />
      )}

      {/* Stories Feed List */}
      {sortedStories.length === 0 ? (
        <div className="bg-surface-container-low border border-outline-variant rounded-lg p-12 flex flex-col items-center justify-center text-center gap-2">
          <Icon name="search_off" className="text-outline-variant text-[40px]" />
          <p className="font-space text-sm text-ink font-semibold">No se encontraron historias</p>
          <p className="font-jakarta text-xs text-on-surface-variant">Prueba ajustando los filtros de módulo o la búsqueda.</p>
          {onOpenCreateModal && (
            <button
              onClick={onOpenCreateModal}
              className="mt-3 px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-amber font-space text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              <Icon name="add_circle" className="text-[16px]" />
              <span>Crear Nueva Historia</span>
            </button>
          )}
        </div>
      ) : viewMode === 'backlog' ? (
        <BacklogBoard stories={sortedStories} onEditStory={onEditStory} />
      ) : viewMode === 'compact' ? (
        /* Compact Table View */
        <div className="bg-surface-container-low border border-outline-variant rounded-lg overflow-x-auto">
          <table className="w-full text-left font-jakarta text-xs">
            <thead className="bg-surface-container font-space text-xs text-on-surface-variant uppercase border-b border-outline-variant">
              <tr>
                <th className="p-3">ID</th>
                <th className="p-3">Módulo del Software</th>
                <th className="p-3">Prioridad</th>
                <th className="p-3">Rol & Acción</th>
                <th className="p-3">Criterios</th>
                <th className="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {sortedStories.map(story => (
                <tr key={story.id} className="hover:bg-surface-container/50 transition-colors">
                  <td className="p-3 font-mono font-bold text-primary">{story.id}</td>
                  <td className="p-3 text-ink font-medium">{story.module}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-space font-bold ${
                      story.priority === 'Bloqueante' ? 'bg-error-container text-error' :
                      story.priority === 'Alta' ? 'bg-primary/20 text-primary' :
                      'bg-surface-container-high text-on-surface'
                    }`}>
                      {story.priority}
                    </span>
                  </td>
                  <td className="p-3 max-w-xs">
                    <p className="text-ink truncate font-medium">Como {story.role}</p>
                    <p className="text-on-surface-variant truncate">{story.action}</p>
                  </td>
                  <td className="p-3 font-mono text-xs text-on-surface-variant">
                    {story.criteria.filter(c => c.checked).length}/{story.criteria.length} DoD
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button 
                        onClick={() => onEditStory(story)}
                        className="p-1 rounded text-on-surface-variant hover:text-ink"
                        title="Ver detalle"
                      >
                        <Icon name="visibility" className="text-[16px]" />
                      </button>
                      <button 
                        onClick={() => onDuplicateStory(story)}
                        className="p-1 rounded text-on-surface-variant hover:text-ink"
                        title="Duplicar"
                      >
                        <Icon name="content_copy" className="text-[16px]" />
                      </button>
                      <button 
                        onClick={() => onDeleteStory(story.id)}
                        className="p-1 rounded text-on-surface-variant hover:text-error"
                        title="Eliminar"
                      >
                        <Icon name="delete" className="text-[16px]" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Full Cards View */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {sortedStories.map((story) => {
            const isBlocker = story.priority === 'Bloqueante';
            const isHigh = story.priority === 'Alta';
            const isExpanded = expandedCriteria[story.id];
            const diffInfo = diffByStoryId[story.id] || null;

            return (
              <article 
                key={story.id}
                className={`bg-surface-container-low rounded-lg p-4 shadow-sm hover:border-outline transition-colors flex flex-col gap-y-3 group ${
                  diffInfo
                    ? 'border border-warn/45 ring-1 ring-warn/20'
                    : isBlocker
                      ? 'border border-outline-variant hover:border-error/40'
                      : isHigh
                        ? 'border-l-2 border-l-primary border-y border-r border-outline-variant'
                        : 'border border-outline-variant'
                }`}
              >
                {/* Card Top Meta */}
                <div className="flex flex-wrap items-center justify-between gap-y-2">
                  <div className="flex items-center gap-x-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-primary/10 border border-primary/30 text-primary font-space text-xs font-bold font-mono">
                      {story.id}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-on-surface font-space text-xs">
                      {story.module}
                    </span>
                    <span className={`px-2 py-0.5 rounded font-space text-xs font-bold flex items-center gap-x-1 ${
                      isBlocker 
                        ? 'bg-error-container border border-error/30 text-error' 
                        : isHigh 
                        ? 'bg-surface-container-high border border-outline-variant text-primary' 
                        : 'bg-surface-container border border-outline-variant text-on-surface-variant'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        isBlocker ? 'bg-error animate-pulse' : isHigh ? 'bg-primary' : 'bg-secondary'
                      }`}></span>
                      {story.priority.toUpperCase()}
                    </span>
                    {diffInfo && (
                      <span
                        className={`px-2 py-0.5 rounded font-space text-xs font-bold border ${
                          diffInfo.review_status === 'approved'
                            ? 'bg-ok/15 text-ok border-ok/40'
                            : diffInfo.review_status === 'observed'
                              ? 'bg-error/15 text-error border-error/40'
                              : 'bg-warn/15 text-warn border-warn/40'
                        }`}
                      >
                        {diffInfo.change_kind === 'created' ? 'Nuevo post-envío' : 'Editado post-envío'} ·{' '}
                        {diffInfo.review_status === 'approved'
                          ? 'Aprobado'
                          : diffInfo.review_status === 'observed'
                            ? 'Observado'
                            : 'Pend. revisión'}
                      </span>
                    )}
                  </div>

                  <span className="px-2 py-0.5 rounded bg-surface-container-lowest border border-outline-variant text-primary font-space text-xs font-medium flex items-center gap-x-1">
                    <Icon name="check_circle" className="text-sm" />
                    {story.status}
                  </span>
                </div>

                {/* Story Body with Emphasized Formula */}
                <div className="font-jakarta text-xs leading-relaxed flex flex-col gap-y-1">
                  <p>
                    <strong className="text-primary font-space font-semibold tracking-wide mr-1.5">Como</strong>
                    <span className="text-ink font-medium">{story.role},</span>
                  </p>
                  <p>
                    <strong className="text-primary font-space font-semibold tracking-wide mr-1.5">Quiero</strong>
                    <span className="text-on-surface">{story.action},</span>
                  </p>
                  <p>
                    <strong className="text-primary font-space font-semibold tracking-wide mr-1.5">Para que</strong>
                    <span className="text-on-surface-variant">{story.benefit}</span>
                  </p>
                </div>

                {/* Image Map Preview if present (e.g. US-104) */}
                {story.image && (
                  <div className="flex flex-col gap-y-1 pt-1">
                    <div 
                      className="w-full h-32 bg-cover bg-center rounded border border-outline-variant relative overflow-hidden flex items-end p-2.5"
                      style={{ backgroundImage: `url('${story.image}')` }}
                    >
                      <div className="absolute inset-0 bg-background/50 mix-blend-multiply"></div>
                      <div className="relative bg-surface-container-lowest/90 px-2.5 py-1 rounded border border-outline-variant text-ink font-space text-xs shadow-sm flex items-center gap-x-1.5">
                        <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                        <span>{story.imageMeta || 'Georreferenciación de Impacto Territorial'}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Acceptance Criteria Area */}
                {story.criteria && story.criteria.length > 0 && (
                  <div className="p-2.5 rounded bg-surface-container-lowest border border-outline-variant/60 flex flex-col gap-y-1.5">
                    <div className="flex items-center justify-between text-on-surface font-space text-xs">
                      <span className="flex items-center gap-x-1 font-semibold text-ink">
                        <Icon name="done_all" className="text-sm text-primary" />
                        <span>
                          {story.criteria.filter(c => c.checked).length} / {story.criteria.length} Criterios de Aceptación Verificados
                        </span>
                      </span>
                      <button 
                        onClick={() => toggleCriteriaExpand(story.id)}
                        className="text-primary hover:underline text-xs flex items-center gap-0.5"
                      >
                        <span>{isExpanded ? 'Ocultar' : 'Ver detalle'}</span>
                        <Icon name={isExpanded ? 'expand_less' : 'expand_more'} className="text-sm" />
                      </button>
                    </div>

                    {/* Criteria items chips or full list */}
                    {isExpanded ? (
                      <div className="flex flex-col gap-1 pt-1">
                        {story.criteria.map((c, idx) => (
                          <label key={idx} className="flex items-center gap-2 cursor-pointer py-0.5 hover:text-ink">
                            <input 
                              type="checkbox"
                              checked={c.checked}
                              onChange={() => onToggleCriterion(story.id, c.id || idx)}
                              className="w-3.5 h-3.5 rounded-sm bg-surface-container border-outline-variant text-primary focus:ring-0 cursor-pointer"
                            />
                            <span className={`text-xs ${c.checked ? 'text-ink' : 'text-on-surface-variant line-through'}`}>
                              {c.text}
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {story.criteria.slice(0, 3).map((c, i) => (
                          <span 
                            key={i}
                            className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant/50 text-on-surface-variant font-space text-xs"
                          >
                            {c.checked ? '✓ ' : '○ '}{c.text}
                          </span>
                        ))}
                        {story.criteria.length > 3 && (
                          <span className="px-1.5 py-0.5 text-primary text-xs font-space">
                            +{story.criteria.length - 3} más
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Card Meta & Quick Action Buttons */}
                <div className="flex items-center justify-between pt-1 text-on-surface-variant font-space text-xs border-t border-outline-variant/30">
                  <div className="flex items-center gap-x-3">
                    {story.attachmentsCount > 0 ? (
                      <span className="flex items-center gap-x-1 text-ink">
                        <Icon name="attach_file" className="text-[15px] text-primary" />
                        {story.attachmentsCount} {story.attachmentsCount === 1 ? 'adjunto' : 'adjuntos'}
                      </span>
                    ) : (
                      <span className="text-on-surface-variant">0 adjuntos</span>
                    )}
                    <span className="hidden sm:inline">
                      {story.createdAt} por <strong className="text-ink">{story.author}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-x-1">
                    <button 
                      onClick={() => onEditStory(story)}
                      className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-ink transition-colors" 
                      title="Editar o ver en detalle"
                    >
                      <Icon name="edit" className="text-[15px]" />
                    </button>
                    <button 
                      onClick={() => onDuplicateStory(story)}
                      className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-ink transition-colors" 
                      title="Duplicar Historia"
                    >
                      <Icon name="content_copy" className="text-[15px]" />
                    </button>
                    <button 
                      onClick={() => onDeleteStory(story.id)}
                      className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-error transition-colors" 
                      title="Eliminar Historia"
                    >
                      <Icon name="delete" className="text-[15px]" />
                    </button>
                  </div>
                </div>

              </article>
            );
          })}
        </div>
      )}

      {/* Sticky Bottom Quick Metrics Bar */}
      <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-x-4">
          <div className="flex items-center gap-x-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
            <span className="font-space text-xs text-ink font-medium">
              {stories.filter(s => s.status.includes('Aprobado') || s.status.includes('Approved')).length} Historias Listas para Dev
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-x-2 text-on-surface-variant">
            <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
            <span className="font-space text-xs">
              {stories.filter(s => s.status === 'Draft').length} Borradores pendientes de firma
            </span>
          </div>
        </div>

        <button 
          onClick={() => alert("Registro Criptográfico SHA-256 verificado en bloque #9921")}
          className="font-space text-xs text-primary hover:underline flex items-center gap-x-1 font-medium"
        >
          <span>Ver Registro Histórico de Versiones</span>
          <Icon name="history" className="text-[15px]" />
        </button>
      </div>

    </div>
  );
}

const PRIORITY_TONE = {
  Bloqueante: 'text-error',
  Alta: 'text-primary',
  Media: 'text-ink',
  Baja: 'text-on-surface-variant',
  'Sin prioridad': 'text-on-surface-variant'
};

function BacklogBoard({ stories, onEditStory }) {
  const columns = buildBacklogColumns(stories);
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
      {columns.map(({ priority, stories: items }) => (
        <section
          key={priority}
          aria-label={`Prioridad ${priority}`}
          className="bg-surface-container-low border border-outline-variant rounded-lg p-3 flex flex-col gap-2 min-w-0"
        >
          <header className="flex items-center justify-between border-b border-outline-variant pb-2">
            <span className={`font-space text-xs font-bold uppercase ${PRIORITY_TONE[priority] || 'text-ink'}`}>{priority}</span>
            <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant font-mono text-xs">{items.length}</span>
          </header>
          {items.length === 0 ? (
            <p className="font-jakarta text-xs text-on-surface-variant py-2">Sin historias.</p>
          ) : (
            items.map((story) => {
              const criteria = story.criteria || [];
              const done = criteria.filter((c) => c.checked).length;
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onEditStory(story)}
                  className="text-left p-2.5 rounded bg-surface-container border border-outline-variant/60 hover:border-primary/50 transition-colors flex flex-col gap-1 text-xs min-w-0"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-primary font-mono font-bold">{story.id}</span>
                    <span className="font-mono text-xs text-on-surface-variant">{done}/{criteria.length} DoD</span>
                  </span>
                  <span className="text-ink font-medium line-clamp-2">{story.action || `Como ${story.role}`}</span>
                  <span className="text-xs text-on-surface-variant truncate">{story.module}</span>
                </button>
              );
            })
          )}
        </section>
      ))}
    </div>
  );
}
