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
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-lg border border-rule-strong bg-card p-5 flex flex-col gap-3"
      >
        <div>
          <h3 id="risk-dialog-title" className="text-sm font-bold text-ink">
            Este cambio tiene riesgo {assessment.levelLabel?.toLowerCase()}
          </h3>
          <p className="text-xs text-ink-2 mt-1">{assessment.summary}</p>
        </div>
        <RiskAssessmentCard assessment={assessment} />
        <div className="flex justify-end gap-2 pt-1">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-[8px] border border-rule text-xs font-semibold text-ink-2 hover:text-ink cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 rounded-[8px] bg-error/90 hover:bg-error text-xs font-bold text-ink cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
