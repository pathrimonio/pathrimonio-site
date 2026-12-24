import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Columns2, GitCompareArrows, Loader2, RotateCcw } from 'lucide-react';
import { PROPOSAL_STATUS, buildContrast, describeDiff } from '../../../lib/formalia/changeProposal';
import ContrastTable, { CHANGE_STYLE } from './ContrastTable';
import ContrastTabs from './ContrastTabs';

const VISIBLE_CHANGES = 5;
const ACTION_LABELS = { created: 'creado', updated: 'actualizado', unchanged: 'ya estaba al día' };

function ChangeList({ lines }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? lines : lines.slice(0, VISIBLE_CHANGES);
  return (
    <div>
      <ul className="space-y-1">
        {visible.map((line) => {
          const { icon: Icon, label, className } = CHANGE_STYLE[line.status];
          return (
            <li key={line.text} className="flex items-start gap-1.5 text-xs leading-snug text-ink">
              <Icon size={12} className={`mt-0.5 shrink-0 ${className}`} aria-label={label} />
              <span className="min-w-0 break-words">{line.text}</span>
            </li>
          );
        })}
      </ul>
      {lines.length > VISIBLE_CHANGES && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 text-xs font-semibold text-ink underline cursor-pointer">
          {expanded ? 'Ver menos' : `Ver los ${lines.length} cambios`}
        </button>
      )}
    </div>
  );
}

function RegistryStatus({ proposal, busy, onRetry }) {
  const registry = proposal.registry;
  if (!registry) {
    return busy ? (
      <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
        Actualizando Procesos y Flujos…
      </p>
    ) : null;
  }
  return (
    <div className="space-y-1 text-xs text-on-surface-variant">
      {registry.status === 'registered' &&
        registry.flows.map((flow) => (
          <p key={flow.id} className="flex items-start gap-1.5">
            <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />
            <span>
              <span className="font-mono text-ink">{flow.code}</span> {flow.name}: {ACTION_LABELS[flow.action]}
            </span>
          </p>
        ))}
      {registry.status === 'registered' && registry.rules > 0 && (
        <p>{registry.rules === 1 ? '1 regla de negocio actualizada.' : `${registry.rules} reglas de negocio actualizadas.`}</p>
      )}
      {registry.conflicts?.map((flow) => (
        <p key={flow.id} className="flex items-start gap-1.5">
          <AlertTriangle size={12} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
          <span>
            <span className="font-mono text-ink">{flow.code}</span> tiene el mismo nombre y se modeló a mano: no se modificó. Cambia el
            título del lienzo si quieres un registro aparte.
          </span>
        </p>
      ))}
      {registry.status === 'no_project' && (
        <p>Este lienzo no pertenece a un proyecto. Asígnalo a uno para registrarlo en Procesos y Flujos.</p>
      )}
      {registry.status === 'empty' && <p>Procesos y Flujos se actualiza cuando el lienzo tenga al menos un paso.</p>}
      {registry.status === 'failed' && (
        <p className="flex items-start gap-1.5 text-error" role="alert">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>El lienzo cambió, pero Procesos y Flujos no se actualizó. {registry.error}</span>
        </p>
      )}
      {(registry.status === 'failed' || registry.status === 'no_project') && (
        <button
          type="button"
          onClick={onRetry}
          disabled={busy}
          className="inline-flex items-center gap-1 font-semibold text-ink underline cursor-pointer disabled:opacity-50"
        >
          <RotateCcw size={12} aria-hidden="true" />
          Registrar ahora
        </button>
      )}
    </div>
  );
}

const TITLES = {
  [PROPOSAL_STATUS.PENDING]: 'Sugerencia de cambio',
  [PROPOSAL_STATUS.APPLIED]: 'Cambios aplicados',
  [PROPOSAL_STATUS.DISCARDED]: 'Sugerencia descartada',
  [PROPOSAL_STATUS.SUPERSEDED]: 'Incluida en la sugerencia siguiente'
};

export default function ChangeProposalCard({ message, session, busy = false, disabled = false, onApply, onDiscard, onOpenContrast, onRetryRegistry }) {
  const { proposal } = message;
  const pending = proposal.status === PROPOSAL_STATUS.PENDING;
  const applied = proposal.status === PROPOSAL_STATUS.APPLIED;
  const [tab, setTab] = useState('process');
  const [showDetail, setShowDetail] = useState(false);

  const contrast = useMemo(
    () => (pending ? buildContrast(session, proposal.patches) : applied ? proposal.diff : null),
    [pending, applied, session.process_graph, session.canvas_title, proposal]
  );

  if (!contrast) {
    return <p className="text-xs text-on-surface-variant">{TITLES[proposal.status]}</p>;
  }

  return (
    <section
      aria-label={TITLES[proposal.status]}
      className={`w-full space-y-3 rounded-lg border bg-surface p-3 ${pending ? 'border-dashed border-outline' : 'border-outline-variant'}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
          {applied ? <Check size={14} className="text-ok" aria-hidden="true" /> : <GitCompareArrows size={14} aria-hidden="true" />}
          {TITLES[proposal.status]}
          {proposal.version_label && <span className="font-mono text-xs font-medium text-on-surface-variant">{proposal.version_label}</span>}
        </h4>
      </header>

      <ChangeList lines={describeDiff(contrast.process, { groupNotes: true })} />
      {applied && <RegistryStatus proposal={proposal} busy={busy} onRetry={onRetryRegistry} />}

      {applied && (
        <button type="button" onClick={() => setShowDetail((v) => !v)} aria-expanded={showDetail} className="text-xs font-semibold text-ink underline cursor-pointer">
          {showDetail ? 'Ocultar comparación' : 'Ver comparación'}
        </button>
      )}
      {pending && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onApply}
            disabled={disabled}
            className="inline-flex h-11 sm:h-9 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check size={14} aria-hidden="true" />
            Aplicar cambios
          </button>
          <button
            type="button"
            onClick={onDiscard}
            disabled={disabled}
            className="h-11 sm:h-9 rounded border border-outline px-3 text-xs font-semibold text-ink cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            Descartar
          </button>
          <button
            type="button"
            onClick={onOpenContrast}
            className="inline-flex h-11 sm:h-9 items-center gap-1.5 rounded px-2 text-xs font-semibold text-ink hover:bg-surface-container cursor-pointer"
          >
            <Columns2 size={14} aria-hidden="true" />
            Ampliar comparación
          </button>
        </div>
      )}

      {(pending || showDetail) && (
        <>
          <ContrastTabs active={tab} onChange={setTab} contrast={contrast} />
          <div role="tabpanel" aria-label="Comparación entre lo actual y lo propuesto">
            <ContrastTable diff={contrast[tab]} />
          </div>
        </>
      )}
    </section>
  );
}
