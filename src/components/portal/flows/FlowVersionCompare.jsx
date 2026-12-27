import React, { useMemo, useState } from 'react';
import { FLOW_KINDS } from '../../../lib/flows/flowModel';
import { VERSION_STATUSES, describeDiff, diffFlows, formatFieldValue, stepTypeLabel, versionToFlow } from '../../../lib/flows/flowVersions';
import { versionNarration } from '../../../lib/flows/catalogNarration';
import NarrationBrief from '../narration/NarrationBrief';
import FlowDiagram from './FlowDiagram';
import Icon from '../../ui/Icon';

const NO_ISSUES = new Map();

export const VERSION_STATUS_STYLE = {
  proposed: 'border-primary/50 text-primary',
  adopted: 'border-ok/40 text-ok',
  superseded: 'border-outline-variant text-on-surface-variant',
  rejected: 'border-error/30 text-error/80 line-through'
};

function StepList({ title, steps, tone, renderExtra }) {
  if (!steps.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className={`font-space text-xs uppercase tracking-wider ${tone}`}>{title}</span>
      {steps.map((item) => {
        const step = item.step || item;
        return (
          <div key={step.id} className="px-2 py-1.5 rounded-lg bg-surface-container-high text-xs text-ink">
            <span className="text-on-surface-variant mr-1">{stepTypeLabel(step.type)}:</span>
            {step.label || 'Sin nombre'}
            {renderExtra?.(item)}
          </div>
        );
      })}
    </div>
  );
}

// Compara la versión vigente con otra (propuesta o del historial) lado a lado.
export default function FlowVersionCompare({ version, currentFlow, maps, flowsById, analysis, canDecide, onAdopt, onReject, onClose }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const candidate = useMemo(() => versionToFlow(version, currentFlow), [version, currentFlow]);
  const diff = useMemo(() => diffFlows(currentFlow, candidate), [currentFlow, candidate]);
  const narration = useMemo(() => versionNarration(version, currentFlow, { actors: maps.actors, flowsById }), [version, currentFlow, maps, flowsById]);
  const isCurrent = currentFlow && version.status === 'adopted' && currentFlow.version === version.versionNumber;
  const fmt = (field, value) => formatFieldValue(field, value, { actorsById: maps.actors, flowsById });

  const run = async (action, fn) => {
    setBusy(action);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err?.message || String(err));
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative w-full max-w-6xl max-h-[94vh] bg-surface-container border border-outline-variant rounded-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-xs text-primary">{version.flowCode}</span>
              <span className="text-xs text-on-surface-variant">{FLOW_KINDS[version.kind].label}</span>
              <span className={`px-1.5 rounded border text-xs ${VERSION_STATUS_STYLE[version.status]}`}>
                Versión {version.versionNumber} · {VERSION_STATUSES[version.status]}
              </span>
              {analysis && <span className="px-1.5 rounded border border-outline-variant text-xs text-on-surface-variant">{analysis.code}</span>}
            </div>
            <h2 className="font-space text-sm text-ink font-semibold mt-1">{version.name || 'Sin nombre'}</h2>
            {version.changeSummary && <p className="text-xs text-on-surface-variant mt-0.5">{version.changeSummary}</p>}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink cursor-pointer" aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          <div className="text-xs text-ink font-semibold">
            {isCurrent ? 'Esta es la versión vigente.' : `Frente a la vigente${currentFlow ? ` (versión ${currentFlow.version})` : ''}: ${describeDiff(diff)}`}
          </div>

          {!isCurrent && <NarrationBrief narration={narration} groupLabel="Narración de los cambios" fullLabel="Narrar cambios" />}

          {!isCurrent && diff.fields.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-outline-variant">
              <table className="w-full text-xs">
                <thead className="bg-surface-container-high text-on-surface-variant">
                  <tr>
                    <th className="text-left px-3 py-1.5 font-medium">Dato</th>
                    <th className="text-left px-3 py-1.5 font-medium">Vigente</th>
                    <th className="text-left px-3 py-1.5 font-medium">Esta versión</th>
                  </tr>
                </thead>
                <tbody>
                  {diff.fields.map((f) => (
                    <tr key={f.field} className="border-t border-outline-variant align-top">
                      <td className="px-3 py-1.5 text-on-surface-variant whitespace-nowrap">{f.label}</td>
                      <td className="px-3 py-1.5 text-ink">{fmt(f.field, f.before)}</td>
                      <td className="px-3 py-1.5 text-ink">{fmt(f.field, f.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!isCurrent && (diff.steps.added.length > 0 || diff.steps.removed.length > 0 || diff.steps.changed.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <StepList title="Pasos nuevos" steps={diff.steps.added} tone="text-ok" />
              <StepList title="Pasos quitados" steps={diff.steps.removed} tone="text-error" />
              <StepList
                title="Pasos cambiados"
                steps={diff.steps.changed}
                tone="text-warn"
                renderExtra={(item) => <span className="block text-on-surface-variant mt-0.5">Cambia: {item.fields.join(', ')}</span>}
              />
            </div>
          )}

          <div className={`grid grid-cols-1 ${currentFlow && !isCurrent ? 'lg:grid-cols-2' : ''} gap-3`}>
            {currentFlow && !isCurrent && (
              <div className="flex flex-col gap-1">
                <span className="font-space text-xs uppercase tracking-wider text-on-surface-variant">Vigente · versión {currentFlow.version}</span>
                <div className="relative w-full h-[380px] rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden">
                  <FlowDiagram flow={currentFlow} actorsById={maps.actors} interfacesById={maps.interfaces} issuesByStep={NO_ISSUES} />
                </div>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <span className="font-space text-xs uppercase tracking-wider text-primary">Versión {version.versionNumber}</span>
              <div className="relative w-full h-[380px] rounded-2xl border border-primary/40 bg-surface-container-lowest overflow-hidden">
                <FlowDiagram flow={{ ...candidate, id: `${candidate.id}-v${version.versionNumber}` }} actorsById={maps.actors} interfacesById={maps.interfaces} issuesByStep={NO_ISSUES} />
              </div>
            </div>
          </div>

          {error && <div className="px-3 py-2 rounded-lg border border-error/40 bg-error/10 text-xs text-error">{error}</div>}
        </div>

        <div className="px-5 py-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-on-surface-variant">
            {version.status === 'proposed'
              ? 'Al adoptarla, la vigente pasa al historial y esta queda como proceso oficial.'
              : version.decidedAt
                ? `Decidida el ${new Date(version.decidedAt).toLocaleDateString('es-PE')}${version.decidedBy ? ` por ${version.decidedBy}` : ''}.`
                : ''}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-on-surface-variant hover:text-ink cursor-pointer">
              Cerrar
            </button>
            {canDecide && version.status === 'proposed' && (
              <>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => window.confirm(`¿Descartar la propuesta ${version.versionNumber} de ${version.flowCode}?`) && run('reject', onReject)}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-ink hover:border-error cursor-pointer disabled:opacity-40"
                >
                  {busy === 'reject' ? 'Descartando…' : 'Descartar'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    window.confirm(
                      currentFlow
                        ? `¿Adoptar la versión ${version.versionNumber} de ${version.flowCode}? La versión ${currentFlow.version} queda en el historial.`
                        : `¿Crear el proceso ${version.flowCode} con esta versión?`
                    ) && run('adopt', onAdopt)
                  }
                  className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  {busy === 'adopt' ? 'Adoptando…' : currentFlow ? 'Adoptar esta versión' : 'Crear el proceso'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
