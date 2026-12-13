import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import SectionInfoPopover from './SectionInfoPopover';
import Icon from '../ui/Icon';

export default function InterfaceControlsBar({ 
  interfaces = [],
  stories = [],
  projectActors = [],
  onNotify,
  onConfirmClientReview,
  activeProject,
  onOpenRegisterModal
}) {
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const totalInterfaces = interfaces.length;
  const approvedInterfaces = interfaces.filter(i => i.status === 'Aprobado por Cliente' || i.status === 'Aprobado').length;
  const approvalRate = totalInterfaces > 0 ? Math.round((approvedInterfaces / totalInterfaces) * 100) : 0;
  const reviewPending = interfaces.filter(i => i.status === 'En Revisión');
  const draftCount = interfaces.filter(i => i.status === 'Borrador').length;
  
  // Interfaces with linked stories coverage
  const coveredWithStories = interfaces.filter(i => i.linkedStories && i.linkedStories.length > 0).length;
  const coverageRate = totalInterfaces > 0 ? Math.round((coveredWithStories / totalInterfaces) * 100) : 0;

  // Distinct roles covered across these interfaces
  const distinctRolesInInterfaces = new Set(
    interfaces.flatMap(i => Array.isArray(i.roles) ? i.roles : (i.role ? [i.role] : []))
  );

  // Export JSON specification bundle
  const handleExportSpecsJSON = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(interfaces, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `pathrimonio_interface_specs_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      onNotify?.("Paquete de especificaciones UI exportado en formato JSON.");
    } catch (_) {
      onNotify?.("Error al exportar especificaciones.");
    }
  };

  // Confirm client review: mark all in-review interfaces as approved by the client.
  const handleConfirmReview = () => {
    const approvedCount = onConfirmClientReview?.(reviewPending) ?? 0;
    setIsReviewModalOpen(false);
    if (approvedCount > 0) {
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.3 }
      });
    }
  };

  return (
    <>
    <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4">
      <div className="w-full flex flex-col gap-y-4">
        
        {/* Top Title & Macro Meta */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-x-3.5 min-w-0">
            <div className="w-10 h-10 rounded-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 font-space shrink-0">
              <Icon name={activeProject?.icon || 'devices'} className="text-[22px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-x-2 flex-wrap">
                <h1 className="text-h2 text-ink truncate">
                  Interfaces de Software
                </h1>
                <SectionInfoPopover
                  title="Interfaces de Software"
                  description="Fichas de pantalla: Imagen de la interfaz y cuadro formal de especificación con Objetivo, Contenido, Reglas y Detalles."
                />
                <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-primary font-space text-xs font-medium tracking-wide">
                  {activeProject?.category || 'UI/UX Specs'}
                </span>
              </div>
            </div>
          </div>

          {/* Metrics & Actions */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Metric: Aprobación Cliente */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant text-xs font-space">
              <span className="w-2 h-2 rounded-full bg-ok"></span>
              <span className="text-on-surface-variant">Aprobadas por Cliente:</span>
              <span className="font-mono text-ok font-bold">{approvedInterfaces}/{totalInterfaces}</span>
              <span className="font-mono text-xs text-on-surface-variant">({approvalRate}%)</span>
            </div>

            {/* Metric: Trazabilidad US */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant text-xs font-space">
              <Icon name="hub" className="text-primary text-[15px]" />
              <span className="text-on-surface-variant">Trazabilidad con US:</span>
              <span className="font-mono text-primary font-bold">{coverageRate}%</span>
            </div>

            {/* Metric: Roles Cubiertos */}
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant text-xs font-space">
              <Icon name="badge" className="text-primary text-[15px]" />
              <span className="text-on-surface-variant">Roles Cubiertos:</span>
              <span className="font-mono text-primary font-bold">{distinctRolesInInterfaces.size}</span>
              {projectActors.length > 0 && (
                <span className="font-mono text-xs text-on-surface-variant">/{projectActors.length}</span>
              )}
            </div>

            {/* Export specs button */}
            <button
              onClick={handleExportSpecsJSON}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-high border border-outline-variant hover:border-primary text-ink hover:text-primary font-space text-xs font-semibold transition shadow-sm"
              title="Descargar especificaciones en JSON para desarrolladores"
            >
              <Icon name="file_download" className="text-[16px]" />
              <span className="hidden sm:inline">Exportar Specs</span>
            </button>

            {/* Confirm client review button */}
            <button
              onClick={() => setIsReviewModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-high border border-outline-variant hover:border-ok/50 text-ink hover:text-ok font-space text-xs font-semibold transition shadow-sm cursor-pointer"
            >
              <Icon name="fact_check" className="text-[17px] text-ok" />
              <span>Confirmar Revisión</span>
            </button>

            {/* Register new interface button */}
            {onOpenRegisterModal && (
              <button
                type="button"
                onClick={onOpenRegisterModal}
                className="btn-accent h-9 px-3.5 text-ui"
              >
                <Icon name="add_circle" className="text-[18px]" />
                <span>Registrar Interfaz</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </section>

    {isReviewModalOpen && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 animate-fadeIn"
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-review-title"
      >
        <div className="w-full max-w-lg bg-surface-container border border-outline-variant rounded-2xl overflow-hidden">
          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/60 bg-surface-container-low">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-[4px]-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 shrink-0">
                <Icon name="verified" className="text-[22px]" />
              </span>
              <div>
                <h2 id="client-review-title" className="font-space text-base font-bold text-ink">
                  Confirmar revisión con el cliente
                </h2>
                <p className="font-jakarta text-xs text-on-surface-variant">
                  Revisado por el cliente
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsReviewModalOpen(false)}
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink hover:bg-surface-container transition-colors"
              aria-label="Cerrar"
            >
              <Icon name="close" className="text-[20px]" />
            </button>
          </div>

          <div className="px-6 py-5 flex flex-col gap-4">
            <p className="font-jakarta text-sm text-on-surface leading-relaxed">
              ¿Confirmás que el cliente revisó y aprobó las interfaces en revisión de{' '}
              <strong className="text-ink">{activeProject?.name || 'este proyecto'}</strong>?
            </p>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface-container-lowest border border-outline-variant p-3 text-center">
                <span className="block font-mono text-lg font-bold text-primary">{reviewPending.length}</span>
                <span className="font-space text-xs uppercase tracking-wider text-on-surface-variant">En revisión</span>
              </div>
              <div className="rounded-xl bg-surface-container-lowest border border-outline-variant p-3 text-center">
                <span className="block font-mono text-lg font-bold text-ok">{approvedInterfaces}</span>
                <span className="font-space text-xs uppercase tracking-wider text-on-surface-variant">Aprobadas</span>
              </div>
              <div className="rounded-xl bg-surface-container-lowest border border-outline-variant p-3 text-center">
                <span className="block font-mono text-lg font-bold text-on-surface-variant">{draftCount}</span>
                <span className="font-space text-xs uppercase tracking-wider text-on-surface-variant">Borradores</span>
              </div>
            </div>

            {reviewPending.length > 0 && (
              <div className="rounded-xl bg-surface-container-lowest border border-outline-variant/60 p-3">
                <p className="font-jakarta text-xs text-on-surface-variant leading-relaxed">
                  Las {reviewPending.length} interfaces en revisión pasarán a{' '}
                  <strong className="text-ok">Aprobado por Cliente</strong> y se registrará la fecha de aprobación. Los borradores no se modifican.
                </p>
              </div>
            )}

            {reviewPending.length === 0 && (
              <p className="font-jakarta text-xs text-warn">
                No hay interfaces en revisión para confirmar. Podés aprobar fichas individualmente desde cada tarjeta.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline-variant/60 bg-surface-container-low">
            <button
              type="button"
              onClick={() => setIsReviewModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant hover:border-primary text-ink font-space text-xs font-semibold transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmReview}
              disabled={reviewPending.length === 0}
              className="btn-secondary-ghost h-9 px-3.5 text-ui"
            >
              <Icon name="verified" className="text-[18px]" />
              <span>Confirmar revisión</span>
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
