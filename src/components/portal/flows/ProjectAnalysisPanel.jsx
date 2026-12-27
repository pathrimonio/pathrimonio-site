import React, { useEffect, useMemo, useState } from 'react';
import {
  ANALYSIS_STATUSES,
  FINDING_KINDS,
  FINDING_PRIORITIES,
  FINDING_SEVERITIES,
  filterFindings,
  summarizeFindings
} from '../../../lib/analysis/projectAnalysis';
import { VERSION_STATUSES, describeDiff, diffFlows, versionToFlow } from '../../../lib/flows/flowVersions';
import { analysisNarration } from '../../../lib/flows/catalogNarration';
import NarrationBrief from '../narration/NarrationBrief';
import { VERSION_STATUS_STYLE } from './FlowVersionCompare';
import { inputClass } from './flowUi';
import Icon from '../../ui/Icon';

const SEVERITY_STYLE = {
  critica: 'border-error/50 bg-error/10 text-error',
  alta: 'border-warn/50 bg-warn/10 text-warn',
  media: 'border-info/40 bg-info/10 text-info',
  baja: 'border-outline-variant text-on-surface-variant'
};

const ANALYSIS_STATUS_STYLE = {
  draft: 'border-outline-variant text-on-surface-variant',
  published: 'border-ok/40 text-ok',
  archived: 'border-outline-variant text-on-surface-variant line-through'
};

const NO_FILTERS = { priority: '', severity: '', kind: '', area: '', query: '' };

function ProposalRow({ version, flows, onCompare }) {
  const current = flows.find((f) => f.id === version.flowId) || null;
  const summary = describeDiff(diffFlows(current, versionToFlow(version, current)));
  return (
    <button
      type="button"
      onClick={() => onCompare(version)}
      className="w-full text-left px-3 py-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-primary/50 cursor-pointer flex flex-wrap items-center gap-2"
    >
      <span className="font-mono text-xs text-primary">{version.flowCode}</span>
      <span className={`px-1.5 rounded border text-xs ${VERSION_STATUS_STYLE[version.status]}`}>
        v{version.versionNumber} · {VERSION_STATUSES[version.status]}
      </span>
      <span className="text-xs text-ink font-semibold min-w-0 flex-1 truncate">{version.name || 'Sin nombre'}</span>
      <span className="text-xs text-on-surface-variant">{summary}</span>
      <Icon name="swap_horiz" className="text-[18px] text-on-surface-variant" />
    </button>
  );
}

function FindingCard({ finding }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-low">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full text-left px-3 py-2 flex flex-wrap items-center gap-1.5 cursor-pointer">
        <span className="font-mono text-xs text-primary">{finding.id}</span>
        <span className="px-1.5 rounded border border-outline-variant text-xs text-ink">{finding.priority}</span>
        <span className={`px-1.5 rounded border text-xs ${SEVERITY_STYLE[finding.severity]}`}>{FINDING_SEVERITIES[finding.severity].label}</span>
        <span className="px-1.5 rounded border border-outline-variant text-xs text-on-surface-variant">{FINDING_KINDS[finding.kind].label}</span>
        <span className="text-xs text-on-surface-variant">{finding.area}</span>
        <span className="basis-full text-xs text-ink font-semibold">{finding.title || 'Sin título'}</span>
      </button>
      {open && (
        <dl className="px-3 pb-3 grid grid-cols-[96px_1fr] gap-x-2 gap-y-1.5 text-xs">
          {finding.detail && (
            <>
              <dt className="text-on-surface-variant">Detalle</dt>
              <dd className="text-ink whitespace-pre-line">{finding.detail}</dd>
            </>
          )}
          {finding.evidence && (
            <>
              <dt className="text-on-surface-variant">Evidencia</dt>
              <dd className="text-ink font-mono break-words">{finding.evidence}</dd>
            </>
          )}
          {finding.recommendation && (
            <>
              <dt className="text-on-surface-variant">Qué hacer</dt>
              <dd className="text-ink">{finding.recommendation}</dd>
            </>
          )}
        </dl>
      )}
    </div>
  );
}

export default function ProjectAnalysisPanel({ api, flows, canEdit, onNewAnalysis, onEditAnalysis, onDeleteAnalysis, onCompareVersion, onProposeNewFlow }) {
  const { enabled, analyses, versions, loading, error, reload } = api;
  const [selectedId, setSelectedId] = useState(null);
  const [filters, setFilters] = useState(NO_FILTERS);

  useEffect(() => {
    if (!analyses.some((a) => a.id === selectedId)) setSelectedId(analyses[0]?.id || null);
  }, [analyses, selectedId]);

  useEffect(() => setFilters(NO_FILTERS), [selectedId]);

  const selected = analyses.find((a) => a.id === selectedId) || null;
  const summary = useMemo(() => summarizeFindings(selected?.findings || []), [selected]);
  const visibleFindings = useMemo(() => filterFindings(selected?.findings || [], filters), [selected, filters]);
  const narration = useMemo(() => selected && analysisNarration(selected, visibleFindings), [selected, visibleFindings]);
  const pending = versions.filter((v) => v.status === 'proposed');
  const linkedVersions = selected ? versions.filter((v) => v.analysisId === selected.id) : [];
  const setFilter = (key) => (e) => setFilters((prev) => ({ ...prev, [key]: e.target.value }));

  if (!enabled) {
    return (
      <div className="p-10 rounded-2xl border border-dashed border-outline-variant text-center text-xs text-on-surface-variant">
        Elige un proyecto concreto para ver sus análisis y las versiones propuestas de sus procesos.
      </div>
    );
  }
  if (loading) return <div className="p-10 text-center text-xs font-space text-on-surface-variant">Cargando análisis…</div>;
  if (error) {
    return (
      <div className="px-3 py-3 rounded-lg border border-error/40 bg-error/10 text-xs text-error flex flex-wrap items-center justify-between gap-2">
        <span>No se pudieron cargar los análisis: {error}</span>
        <button type="button" onClick={reload} className="px-2 py-1 rounded-lg border border-error/40 cursor-pointer">
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {pending.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <span className="font-space text-xs uppercase tracking-wider text-primary">Versiones propuestas pendientes ({pending.length})</span>
          {pending.map((v) => (
            <ProposalRow key={v.id} version={v} flows={flows} onCompare={onCompareVersion} />
          ))}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 items-start">
        <aside className="flex flex-col gap-2">
          {canEdit && (
            <button type="button" onClick={onNewAnalysis} className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer">
              <Icon name="add" className="text-[16px]" /> Nuevo análisis
            </button>
          )}
          {canEdit && onProposeNewFlow && (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => onProposeNewFlow('business')} className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-outline-variant text-xs text-ink hover:border-primary cursor-pointer" title="Proponer un proceso de negocio que aún no existe">
                <Icon name="add" className="text-[15px]" /> Proceso nuevo
              </button>
              <button type="button" onClick={() => onProposeNewFlow('software')} className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-outline-variant text-xs text-ink hover:border-primary cursor-pointer" title="Proponer un flujo de software que aún no existe">
                <Icon name="add" className="text-[15px]" /> Flujo nuevo
              </button>
            </div>
          )}
          {analyses.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-outline-variant text-xs text-on-surface-variant">
              Sin análisis. Un análisis registra qué falla, qué falta y qué confunde en el proyecto, y de él salen las versiones nuevas de los procesos.
            </div>
          ) : (
            analyses.map((a) => {
              const s = summarizeFindings(a.findings);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className={`text-left p-3 rounded-xl border cursor-pointer ${
                    a.id === selectedId ? 'border-primary/60 bg-primary/10' : 'border-outline-variant bg-surface-container-low hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs text-primary">{a.code}</span>
                    <span className={`px-1.5 rounded border text-xs ${ANALYSIS_STATUS_STYLE[a.status]}`}>{ANALYSIS_STATUSES[a.status]}</span>
                  </div>
                  <div className="text-xs text-ink font-semibold mt-1 line-clamp-2">{a.title}</div>
                  <div className="text-xs text-on-surface-variant mt-0.5">
                    {s.total} hallazgos · {s.byPriority.P0} urgentes
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {selected ? (
          <div className="flex flex-col gap-3 min-w-0">
            <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-xs text-primary">{selected.code}</span>
                    <span className={`px-1.5 rounded border text-xs ${ANALYSIS_STATUS_STYLE[selected.status]}`}>{ANALYSIS_STATUSES[selected.status]}</span>
                    {selected.createdAt && <span className="text-xs text-on-surface-variant">{new Date(selected.createdAt).toLocaleDateString('es-PE')}</span>}
                  </div>
                  <h2 className="font-space text-base text-ink font-semibold mt-1">{selected.title}</h2>
                </div>
                {canEdit && (
                  <div className="flex gap-1">
                    <button type="button" onClick={() => onEditAnalysis(selected)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink cursor-pointer" title="Editar">
                      <Icon name="edit" className="text-[18px]" />
                    </button>
                    <button type="button" onClick={() => onDeleteAnalysis(selected)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-error cursor-pointer" title="Eliminar">
                      <Icon name="delete" className="text-[18px]" />
                    </button>
                  </div>
                )}
              </div>
              {selected.summary && <p className="text-xs text-ink whitespace-pre-line">{selected.summary}</p>}
              {selected.scope && <p className="text-xs text-on-surface-variant">Qué se revisó: {selected.scope}</p>}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Object.entries(FINDING_PRIORITIES).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, priority: prev.priority === k ? '' : k }))}
                    className={`px-2 py-1 rounded-lg border text-xs cursor-pointer ${filters.priority === k ? 'border-primary/60 bg-primary/10 text-primary' : 'border-outline-variant text-ink'}`}
                  >
                    {k} {label}: <span className="font-semibold">{summary.byPriority[k]}</span>
                  </button>
                ))}
              </div>
            </div>

            <NarrationBrief narration={narration} groupLabel="Narración del análisis" />

            {linkedVersions.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <span className="font-space text-xs uppercase tracking-wider text-on-surface-variant">Procesos propuestos en este análisis</span>
                {linkedVersions.map((v) => (
                  <ProposalRow key={v.id} version={v} flows={flows} onCompare={onCompareVersion} />
                ))}
              </section>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input className={`${inputClass} col-span-2 sm:col-span-4`} placeholder="Buscar hallazgo…" value={filters.query} onChange={setFilter('query')} />
              <select className={inputClass} value={filters.severity} onChange={setFilter('severity')}>
                <option value="">Toda gravedad</option>
                {Object.entries(FINDING_SEVERITIES).map(([k, def]) => (
                  <option key={k} value={k}>
                    {def.label} ({summary.bySeverity[k]})
                  </option>
                ))}
              </select>
              <select className={inputClass} value={filters.kind} onChange={setFilter('kind')}>
                <option value="">Todo tipo</option>
                {Object.entries(FINDING_KINDS).map(([k, def]) => (
                  <option key={k} value={k}>
                    {def.label} ({summary.byKind[k]})
                  </option>
                ))}
              </select>
              <select className={`${inputClass} col-span-2`} value={filters.area} onChange={setFilter('area')}>
                <option value="">Todas las áreas</option>
                {summary.areas.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-on-surface-variant">
              {visibleFindings.length} de {summary.total} hallazgos
            </div>
            <div className="flex flex-col gap-1.5">
              {visibleFindings.map((f) => (
                <FindingCard key={f.id} finding={f} />
              ))}
            </div>
          </div>
        ) : (
          <div className="p-10 rounded-2xl border border-dashed border-outline-variant text-center text-xs text-on-surface-variant">
            Selecciona o crea un análisis.
          </div>
        )}
      </div>
    </div>
  );
}
