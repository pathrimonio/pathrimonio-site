import React, { useEffect, useRef, useState } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import EstimatorSummary from './EstimatorSummary';

export default function MobileSummaryBar({
  isOpen,
  onToggleOpen,
  onClose,
  summaryProps
}) {
  const { tarifaSocio } = summaryProps;
  const rootRef = useRef(null);
  const [estimatorInView, setEstimatorInView] = useState(false);

  useEffect(() => {
    const section = rootRef.current?.closest('section');
    if (!section || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setEstimatorInView(entry.isIntersecting), { rootMargin: '-30% 0px -30% 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="lg:hidden">
      {isOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/55" />
          <div className="relative z-10 max-h-[82vh] overflow-y-auto overscroll-contain rounded-t-lg bg-ground p-3 border-t border-rule-strong shadow-overlay">
            <EstimatorSummary {...summaryProps} onCloseMobileSheet={onClose} />
          </div>
        </div>
      )}

      <div hidden={!estimatorInView && !isOpen} className="fixed bottom-0 inset-x-0 z-40 bg-card border-t border-rule-strong px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3 max-w-2xl mx-auto">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-body font-semibold font-mono tabular-nums text-ink">$1 USD / día</span>
              {tarifaSocio && <span className="code-chip !py-0">Socio</span>}
            </div>
            <span className="text-caption text-muted block">por usuario*</span>
          </div>

          <button type="button" onClick={onToggleOpen} aria-expanded={isOpen} className="btn-accent h-11 px-4 text-ui shrink-0">
            <span>{isOpen ? 'Ocultar' : 'Ver desglose'}</span>
            {isOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}
