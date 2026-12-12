import React, { useState, useMemo } from 'react';
import InterfaceMockupPreview from './InterfaceMockupPreview';
import DataUsageList from './DataUsageList';
import { getEffectiveAspect } from '../../utils/aspectRatio';
import { useImageAspect } from '../../utils/useImageAspect';
import { formatInterfaceModifiedAt, formatInterfaceModifiedFull } from '../../utils/interfaceMeta';
import Icon from '../ui/Icon';

export default function InterfaceCard({
  item,
  diffInfo = null,
  onEdit,
  onDuplicate,
  onDelete,
  onQuickStatusChange,
  isExpanded: controlledExpanded,
  onToggleExpand,
  layoutMode = 'horizontal'
}) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const isDetailsExpanded = controlledExpanded !== undefined ? controlledExpanded : localExpanded;

  const handleToggleExpand = () => {
    if (onToggleExpand) {
      onToggleExpand();
    } else {
      setLocalExpanded(prev => !prev);
    }
  };
  // Status badge styling helper
  const getStatusBadge = (status) => {
    switch (status) {
      case 'Aprobado por Cliente':
      case 'Aprobado':
        return {
          bg: 'bg-ok/10 border-ok/30 text-ok',
          dot: 'bg-ok',
          icon: 'verified',
          label: 'Aprobado por Cliente'
        };
      case 'En Revisión':
        return {
          bg: 'bg-info/10 border-info/30 text-info',
          dot: 'bg-info animate-pulse',
          icon: 'hourglass_top',
          label: 'En Revisión'
        };
      case 'Rechazado':
        return {
          bg: 'bg-error/10 border-error/30 text-error',
          dot: 'bg-error',
          icon: 'cancel',
          label: 'Requiere Ajustes'
        };
      default:
        return {
          bg: 'bg-warn/10 border-warn/30 text-warn',
          dot: 'bg-amber',
          icon: 'edit_note',
          label: 'Borrador'
        };
    }
  };

  const statusMeta = getStatusBadge(item.status);
  const fields = item.fields || {};
  const roles = Array.isArray(item.roles) ? item.roles : (item.role ? [item.role] : []);

  const currentImages = useMemo(() => {
    if (Array.isArray(item.images) && item.images.length > 0) {
      return item.images;
    }
    return item.image ? [item.image] : [];
  }, [item.images, item.image]);

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const safeImageIndex = currentImages.length > 0 ? Math.min(activeImageIndex, currentImages.length - 1) : 0;
  const currentImage = currentImages[safeImageIndex] || item.image || null;

  const detectedRatio = useImageAspect(currentImage, safeImageIndex === 0 ? item.imageAspect : null);
  const effectiveAspect = getEffectiveAspect(item, detectedRatio);
  const isPhoneLayout = effectiveAspect === 'phone';

  const hasDataUsage = Array.isArray(item.dataUsage) && item.dataUsage.length > 0;

  // ── Bloque: Cuadro de Especificación Técnica ──
  const specTableBlock = (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-space text-ink font-semibold px-1 flex items-center gap-1.5">
        <Icon name="table_chart" className="text-[16px] text-primary" />
        <span>Cuadro de Especificación Técnica:</span>
      </span>

      <div className="overflow-hidden border border-outline-variant/80 rounded-xl bg-surface-container-lowest shadow-sm">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-surface-container-high/80 text-on-surface border-b border-outline-variant/70 font-space text-xs uppercase tracking-wider">
            <tr>
              <th className="py-2.5 px-4 font-bold text-primary w-28 sm:w-36 border-r border-outline-variant/60">
                Campo
              </th>
              <th className="py-2.5 px-4 font-bold text-ink">
                Detalle
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/40 font-jakarta text-xs">
            {/* Fila: Objetivo */}
            <tr className="hover:bg-surface-container/30 transition-colors">
              <td className="py-3 px-4 font-space font-semibold text-ink bg-surface-container/20 border-r border-outline-variant/40 align-top">
                Objetivo
              </td>
              <td className="py-3 px-4 text-on-surface font-medium leading-relaxed">
                {fields.objetivo || 'Sin objetivo especificado.'}
              </td>
            </tr>

            {/* Fila: Contenido */}
            <tr className="hover:bg-surface-container/30 transition-colors">
              <td className="py-3 px-4 font-space font-semibold text-ink bg-surface-container/20 border-r border-outline-variant/40 align-top">
                Contenido
              </td>
              <td className="py-3 px-4 text-on-surface leading-relaxed">
                {fields.contenido || 'Sin contenido especificado.'}
              </td>
            </tr>

            {/* Fila: Reglas */}
            <tr className="hover:bg-surface-container/30 transition-colors">
              <td className="py-3 px-4 font-space font-semibold text-ink bg-surface-container/20 border-r border-outline-variant/40 align-top">
                Reglas
              </td>
              <td className="py-3 px-4 text-on-surface leading-relaxed">
                <span className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-ink font-mono text-xs">
                  {fields.reglas || 'Sin reglas especificadas.'}
                </span>
              </td>
            </tr>

            {/* Fila: Detalles */}
            <tr className="hover:bg-surface-container/30 transition-colors">
              <td className="py-3 px-4 font-space font-semibold text-ink bg-surface-container/20 border-r border-outline-variant/40 align-top">
                Detalles
              </td>
              <td className="py-3 px-4 text-on-surface-variant leading-relaxed">
                {fields.detalles || 'Sin detalles adicionales.'}
              </td>
            </tr>

            {/* Fila: Roles del Negocio */}
            <tr className="hover:bg-surface-container/30 transition-colors">
              <td className="py-3 px-4 font-space font-semibold text-ink bg-surface-container/20 border-r border-outline-variant/40 align-top">
                Roles de Negocio
              </td>
              <td className="py-3 px-4 text-on-surface leading-relaxed">
                {roles.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {roles.map((r, idx) => (
                      <span key={idx} className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant text-ink font-space text-xs flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                        <span>{r}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="italic text-on-surface-variant text-xs">Sin roles asignados</span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );

  // ── Bloque: Datos Utilizados en esta Interfaz ──
  const dataUsageBlock = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-space text-ink font-semibold flex items-center gap-1.5">
          <Icon name="database" className="text-[16px] text-primary" />
          <span>Datos Utilizados en esta Interfaz</span>
        </span>
        {hasDataUsage && (
          <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/30 font-semibold">
            {item.dataUsage.length} {item.dataUsage.length === 1 ? 'campo' : 'campos'}
          </span>
        )}
      </div>

      {hasDataUsage ? (
        <DataUsageList items={item.dataUsage} />
      ) : (
        <div className="overflow-hidden border border-outline-variant/80 rounded-xl bg-surface-container-lowest p-4 text-center flex flex-col items-center justify-center gap-1.5 shadow-sm min-h-[140px]">
          <Icon name="database" className="text-on-surface-variant/40 text-[26px]" />
          <span className="text-xs font-jakarta italic text-on-surface-variant/70">
            Aún no se han asociado datos del modelado a esta interfaz.
          </span>
          <button
            type="button"
            onClick={() => onEdit?.(item)}
            className="mt-1 text-xs font-space text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Icon name="add_link" className="text-sm" />
            <span>Asignar datos desde el Modelado</span>
          </button>
        </div>
      )}
    </div>
  );

  const cardWidthClass = layoutMode === 'horizontal'
    ? (isDetailsExpanded
        ? 'w-[calc(100vw-1.5rem)] sm:w-[880px] lg:w-[980px] xl:w-[1100px] shrink-0 snap-start'
        : 'w-[calc(100vw-1.5rem)] sm:w-[420px] shrink-0 snap-start')
    : 'w-full';

  return (
    <article className={`group bg-surface-container-low border border-outline-variant rounded-2xl p-6 flex flex-col gap-5 hover:border-primary/50 transition duration-300 shadow-md  ${cardWidthClass}`}>
      
      {/* ── 1. Header: Número y Título de Pantalla + Estado + Extender/Colapsar ── */}
      <div className="flex flex-col gap-3 border-b border-outline-variant/60 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-surface-container-highest border border-primary/30 flex items-center justify-center font-space font-bold text-sm text-primary">
                {item.number || 'UI'}
              </span>
              <h3 className="font-space text-lg sm:text-xl font-bold text-ink group-hover:text-primary transition-colors tracking-tight">
                {item.fullName || `${item.number}. ${item.title}`}
              </h3>
            </div>

            <span className="font-space text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-medium">
              {item.module}
            </span>

            {item.platform && (
              <span className="font-space text-xs text-on-surface-variant font-mono">
                • {item.platform}
              </span>
            )}

            {Array.isArray(item.hotspots) && item.hotspots.length > 0 && (
              <span className="font-space text-xs px-2.5 py-0.5 rounded-full bg-info/10 border border-info/30 text-info font-semibold inline-flex items-center gap-1">
                <Icon name="ads_click" className="text-caption" />
                <span>{item.hotspots.length} {item.hotspots.length === 1 ? 'Punto Interactivo' : 'Puntos Interactivos'}</span>
              </span>
            )}
          </div>

          {/* Límite derecho: Status Pill + Botón de Extender/Colapsar */}
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-space font-semibold ${statusMeta.bg}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`}></span>
              <Icon name={statusMeta.icon} className="text-[15px]" />
              <span>{statusMeta.label}</span>
            </div>

            {diffInfo && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-space font-bold uppercase ${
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

            {/* Botón de Colapsar / Extender hacia derecha e izquierda */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleExpand();
              }}
              className="p-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant hover:border-primary text-on-surface-variant hover:text-primary transition duration-200 cursor-pointer flex items-center justify-center group/exp shadow-sm"
              title={isDetailsExpanded ? 'Colapsar especificaciones y datos (hacia la izquierda)' : 'Extender especificación técnica y datos (hacia la derecha)'}
              aria-label={isDetailsExpanded ? 'Colapsar especificaciones' : 'Extender especificaciones'}
              aria-expanded={isDetailsExpanded}
            >
              <Icon name="chevron_right" className={`text-[18px] text-on-surface-variant group-hover/exp:text-primary transition-transform duration-200 ${ isDetailsExpanded ? 'rotate-180' : '' }`} />
            </button>
          </div>
        </div>

      </div>

      {/* ── 2. SECCIÓN PRINCIPAL: MOCKUP + ESPECIFICACIÓN Y DATOS ── */}
      {(() => {
        const previewBlock = (
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-on-surface-variant font-space px-1">
              <span className="flex items-center gap-1.5 font-semibold text-ink">
                <Icon name="image" className="text-[16px] text-primary" />
                <span>Vista de Interfaz</span>
                {currentImages.length > 1 && (
                  <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30 text-xs font-mono font-bold">
                    {currentImages.length} pantallas
                  </span>
                )}
                {Array.isArray(item.hotspots) && item.hotspots.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-info/20 text-info border border-info/40 text-xs font-mono font-bold flex items-center gap-1">
                    <Icon name="touch_app" className="text-xs" />
                    <span>{item.hotspots.length} interactivos</span>
                  </span>
                )}
              </span>
              <span className="text-xs font-mono text-on-surface-variant">
                {currentImages.length > 1
                  ? `Pantalla ${safeImageIndex + 1} de ${currentImages.length}`
                  : (item.image ? 'Captura / Mockup cargado' : 'Wireframe referencial UI')}
              </span>
            </div>

            <InterfaceMockupPreview
              image={currentImage}
              images={currentImages}
              activeIndex={safeImageIndex}
              onNextImage={() => setActiveImageIndex((safeImageIndex + 1) % currentImages.length)}
              onPrevImage={() => setActiveImageIndex((safeImageIndex - 1 + currentImages.length) % currentImages.length)}
              placeholderType={item.imagePlaceholder || 'dashboard'}
              title={item.fullName}
              aspectRatio={effectiveAspect}
              onImageClick={() => onEdit?.(item)}
            />

            {/* Mini Galería / Carrusel de Miniaturas cuando hay múltiples pantallas */}
            {currentImages.length > 1 && (
              <div className="flex items-center justify-between gap-2 px-1 pt-1">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {currentImages.map((imgSrc, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setActiveImageIndex(idx); }}
                      className={`w-11 h-11 rounded-lg overflow-hidden border transition cursor-pointer shrink-0 bg-surface-container ${
                        activeImageIndex === idx
                          ? 'border-primary ring-2 ring-primary/40 scale-105'
                          : 'border-outline-variant/70 opacity-60 hover:opacity-100 hover:border-outline-variant'
                      }`}
                      title={`Ver pantalla ${idx + 1}`}
                    >
                      <img src={imgSrc} alt={`Miniatura ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIndex((prev) => (prev - 1 + currentImages.length) % currentImages.length);
                    }}
                    className="p-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-ink border border-outline-variant/60 cursor-pointer"
                    title="Pantalla anterior"
                  >
                    <Icon name="chevron_left" className="text-sm" />
                  </button>
                  <span className="font-mono text-xs text-on-surface-variant px-1">
                    {activeImageIndex + 1}/{currentImages.length}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIndex((prev) => (prev + 1) % currentImages.length);
                    }}
                    className="p-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-ink border border-outline-variant/60 cursor-pointer"
                    title="Siguiente pantalla"
                  >
                    <Icon name="chevron_right" className="text-sm" />
                  </button>
                </div>
              </div>
            )}
          </div>
        );

        // Si las especificaciones están colapsadas (isDetailsExpanded === false):
        // Se ocultan Cuadro de Especificación Técnica y Datos Utilizados, dejando la vista compacta
        if (!isDetailsExpanded) {
          return (
            <div className="flex flex-col gap-4">
              {previewBlock}
              <button
                type="button"
                onClick={handleToggleExpand}
                className="w-full py-2 px-3 rounded-xl bg-surface-container-lowest/80 hover:bg-surface-container border border-outline-variant/60 hover:border-primary/40 text-on-surface-variant hover:text-ink transition flex items-center justify-between text-xs font-space cursor-pointer group/bar shadow-sm"
                title="Extender cuadro técnico y datos asociados hacia la derecha"
              >
                <span className="flex items-center gap-1.5 text-on-surface-variant group-hover/bar:text-ink">
                  <Icon name="table_chart" className="text-[15px] text-primary" />
                  <span>Especificación Técnica & Datos {hasDataUsage ? `(${item.dataUsage.length})` : ''}</span>
                </span>
                <span className="flex items-center gap-1 text-xs font-mono text-primary font-semibold">
                  <span>Extender</span>
                  <Icon name="chevron_right" className="text-[15px] group-hover/bar:translate-x-0.5 transition-transform" />
                </span>
              </button>
            </div>
          );
        }

        // Si están extendidas (isDetailsExpanded === true):
        // En flujo horizontal: se distribuye el Mockup a la izquierda y las especificaciones técnicas/datos a la derecha
        if (layoutMode === 'horizontal') {
          return (
            <div className="grid grid-cols-1 md:grid-cols-[minmax(320px,380px)_minmax(0,1fr)] gap-6 items-start">
              <div className="min-w-0">
                {previewBlock}
              </div>
              <div className="flex flex-col gap-5 min-w-0">
                {specTableBlock}
                {dataUsageBlock}
              </div>
            </div>
          );
        }

        if (isPhoneLayout) {
          return (
            <div className="grid grid-cols-1 md:grid-cols-[minmax(220px,300px)_minmax(0,1fr)] gap-5 items-start">
              {previewBlock}
              <div className="flex flex-col gap-5 min-w-0">
                {specTableBlock}
                {dataUsageBlock}
              </div>
            </div>
          );
        }

        return (
          <div className="flex flex-col gap-5">
            {previewBlock}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {specTableBlock}
              {dataUsageBlock}
            </div>
          </div>
        );
      })()}

      {/* ── 4. Footer: Trazabilidad y Acciones ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/60">
        {/* Trazabilidad y metadatos */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          {item.linkedStory && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-container border border-outline-variant font-mono text-xs">
              <span className="text-on-surface-variant">Historia:</span>
              <span className="text-primary font-bold">{item.linkedStory}</span>
            </div>
          )}
          {(() => {
            const modifiedLabel = formatInterfaceModifiedAt(item);
            const modifiedFull = formatInterfaceModifiedFull(item);
            if (!modifiedLabel) return null;
            return (
              <div
                className="flex items-center gap-1 px-2 py-1 rounded bg-surface-container border border-outline-variant/80 font-mono text-xs text-on-surface-variant"
                title={modifiedFull ? `Última modificación: ${modifiedFull}` : 'Última fecha de modificación'}
              >
                <Icon name="schedule" className="text-caption text-primary" />
                <span>Mod. {modifiedLabel}</span>
              </div>
            );
          })()}
          <span className="text-on-surface-variant font-space text-xs">
            {item.version || 'v1.0'} • {item.author || 'Equipo'}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Quick status change for client */}
          {item.status !== 'Aprobado por Cliente' ? (
            <button
              onClick={() => onQuickStatusChange?.(item.id, 'Aprobado por Cliente')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok/10 border border-ok/30 hover:bg-ok/20 text-ok font-space text-xs font-semibold transition-colors"
              title="Aprobar formalmente con el cliente"
            >
              <Icon name="verified" className="text-[15px]" />
              <span>Aprobar</span>
            </button>
          ) : (
            <button
              onClick={() => onQuickStatusChange?.(item.id, 'En Revisión')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-info/10 border border-info/30 hover:bg-info/20 text-info font-space text-xs font-semibold transition-colors"
              title="Solicitar revisión técnica"
            >
              <Icon name="sync" className="text-[15px]" />
              <span>Reabrir</span>
            </button>
          )}

          <button
            onClick={() => onDuplicate?.(item)}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink hover:bg-surface-container transition-colors"
            title="Duplicar ficha de interfaz"
          >
            <Icon name="content_copy" className="text-[17px]" />
          </button>

          <button
            onClick={() => onDelete?.(item.id)}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-surface-container transition-colors"
            title="Eliminar interfaz"
          >
            <Icon name="delete" className="text-[17px]" />
          </button>

          {/* Edit / Formalize button */}
          <button
            onClick={() => onEdit?.(item)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant hover:border-primary text-ink hover:text-primary font-space text-xs font-semibold transition shadow-sm"
          >
            <Icon name="edit_note" className="text-[15px]" />
            <span>Editar Ficha</span>
          </button>
        </div>
      </div>

    </article>
  );
}
