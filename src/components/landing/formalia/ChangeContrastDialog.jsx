import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { buildContrast } from '../../../lib/formalia/changeProposal';
import FlowDiagram from '../../portal/flows/FlowDiagram';
import ContrastTable from './ContrastTable';
import ContrastTabs from './ContrastTabs';

const EMPTY = new Map();

function DiagramSide({ title, flow, statusById, emptyText }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="text-[13px] font-bold text-ink">
        {title}
        {flow && <span className="font-normal text-on-surface-variant"> · {flow.steps.filter((s) => s.type !== 'start' && s.type !== 'end').length} pasos</span>}
      </h4>
      <div className="h-[340px] overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
        {flow ? (
          <FlowDiagram
            flow={flow}
            actorsById={EMPTY}
            interfacesById={EMPTY}
            issuesByStep={EMPTY}
            selectedStepId={null}
            changesByStep={statusById}
          />
        ) : (
          <p className="flex h-full items-center justify-center p-4 text-center text-[13px] text-on-surface-variant">{emptyText}</p>
        )}
      </div>
    </div>
  );
}

export default function ChangeContrastDialog({ session, proposal, disabled = false, onApply, onDiscard, onClose }) {
  const [tab, setTab] = useState('process');
  const [showSame, setShowSame] = useState(true);
  const closeRef = useRef(null);
  const contrast = useMemo(() => buildContrast(session, proposal.patches), [session.process_graph, session.canvas_title, proposal]);

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, []);

  const flows = contrast.flows[tab];
  const statusById = new Map(contrast[tab].steps.filter((row) => row.status !== 'same').map((row) => [row.id, row.status]));
  const emptyBefore = tab === 'process' ? 'El lienzo todavía no tiene pasos.' : 'Hoy no hay ningún paso que ejecute un software.';
  const emptyAfter = tab === 'process' ? 'El proceso quedaría sin pasos.' : 'La propuesta no incluye pasos de software.';

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-2 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contraste-titulo"
        className="flex max-h-full w-full max-w-6xl flex-col rounded-lg border border-outline-variant bg-surface shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <h3 id="contraste-titulo" className="text-lg font-bold text-ink">
            Actual y propuesto
          </h3>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Cerrar comparación" className="rounded p-2 text-ink hover:bg-surface-container cursor-pointer">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="px-4 pt-2 sm:px-5">
          <ContrastTabs active={tab} onChange={setTab} contrast={contrast} />
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <DiagramSide key={`before-${tab}`} title="Actual" flow={flows.before} statusById={statusById} emptyText={emptyBefore} />
            <DiagramSide key={`after-${tab}`} title="Propuesto" flow={flows.after} statusById={statusById} emptyText={emptyAfter} />
          </div>
          <label className="inline-flex items-center gap-2 text-[13px] text-ink cursor-pointer">
            <input type="checkbox" checked={showSame} onChange={(e) => setShowSame(e.target.checked)} />
            Mostrar también lo que no cambia
          </label>
          <ContrastTable diff={contrast[tab]} detailed showSame={showSame} stepsTitle={tab === 'process' ? 'Pasos del proceso' : 'Pasos del software'} />
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-outline-variant px-4 py-3 sm:px-5">
          <button type="button" onClick={onDiscard} disabled={disabled} className="h-11 sm:h-10 rounded border border-outline px-4 text-sm font-semibold text-ink cursor-pointer disabled:opacity-50">
            Descartar
          </button>
          <button
            type="button"
            onClick={onApply}
            disabled={disabled}
            className="inline-flex h-11 sm:h-10 items-center gap-1.5 rounded bg-primary px-4 text-sm font-semibold text-on-primary cursor-pointer disabled:opacity-50"
          >
            <Check size={16} aria-hidden="true" />
            Aplicar cambios
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
