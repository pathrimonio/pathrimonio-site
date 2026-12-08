import React, { useEffect, useRef } from 'react';
import RiskAssessmentCard from './RiskAssessmentCard';

export default function RiskConfirmDialog({ assessment, onConfirm, onCancel, confirmLabel = 'Aplicar asumiendo el riesgo' }) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!assessment) return undefined;
    cancelRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assessment]);

  if (!assessment) return null;
  return (
    <div className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="risk-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 flex flex-col gap-3 shadow-2xl"
      >
        <div>
          <h3 id="risk-dialog-title" className="text-sm font-bold text-[var(--text-primary)]">
            Este cambio tiene riesgo {assessment.levelLabel?.toLowerCase()}
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1">{assessment.summary}</p>
        </div>
        <RiskAssessmentCard assessment={assessment} />
        <div className="flex justify-end gap-2 pt-1">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-[8px] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 rounded-[8px] bg-red-500/90 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
