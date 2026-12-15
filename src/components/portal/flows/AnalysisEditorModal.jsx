import React, { useState } from 'react';
import {
  ANALYSIS_STATUSES,
  FINDING_KINDS,
  FINDING_PRIORITIES,
  FINDING_SEVERITIES,
  normalizeAnalysis,
  normalizeFinding,
  validateAnalysis
} from '../../../lib/analysis/projectAnalysis';
import { Field, inputClass } from './flowUi';
import Icon from '../../ui/Icon';

const nextFindingId = (findings) => {
  const max = findings.reduce((acc, f) => {
    const m = /^H-(\d+)$/i.exec(f.id);
    return m ? Math.max(acc, Number(m[1])) : acc;
  }, 0);
  return `H-${String(max + 1).padStart(2, '0')}`;
};

function FindingEditor({ finding, onChange, onRemove }) {
  const update = (patch) => onChange({ ...finding, ...patch });
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="font-mono text-xs text-primary shrink-0">{finding.id}</span>
        <input className={inputClass} value={finding.title} placeholder="Qué pasa, en una línea" onChange={(e) => update({ title: e.target.value })} />
        <button type="button" onClick={onRemove} className="p-1.5 rounded-lg text-on-surface-variant hover:text-error cursor-pointer shrink-0" aria-label="Quitar hallazgo">
          <Icon name="delete" className="text-[18px]" />
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Field label="Área">
          <input className={inputClass} value={finding.area} onChange={(e) => update({ area: e.target.value })} />
        </Field>
        <Field label="Tipo">
          <select className={inputClass} value={finding.kind} onChange={(e) => update({ kind: e.target.value })}>
            {Object.entries(FINDING_KINDS).map(([k, def]) => (
              <option key={k} value={k}>
                {def.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Gravedad">
          <select className={inputClass} value={finding.severity} onChange={(e) => update({ severity: e.target.value })}>
            {Object.entries(FINDING_SEVERITIES).map(([k, def]) => (
              <option key={k} value={k}>
                {def.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Prioridad">
          <select className={inputClass} value={finding.priority} onChange={(e) => update({ priority: e.target.value })}>
            {Object.entries(FINDING_PRIORITIES).map(([k, label]) => (
              <option key={k} value={k}>
                {k} · {label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Detalle">
        <textarea className={`${inputClass} min-h-[44px]`} value={finding.detail} onChange={(e) => update({ detail: e.target.value })} />
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Field label="Evidencia">
          <textarea className={`${inputClass} min-h-[40px]`} value={finding.evidence} onChange={(e) => update({ evidence: e.target.value })} />
        </Field>
        <Field label="Qué hacer">
          <textarea className={`${inputClass} min-h-[40px]`} value={finding.recommendation} onChange={(e) => update({ recommendation: e.target.value })} />
        </Field>
      </div>
    </div>
  );
}

export default function AnalysisEditorModal({ initialAnalysis, onSave, onClose }) {
  const [analysis, setAnalysis] = useState(() => normalizeAnalysis(initialAnalysis));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const update = (patch) => setAnalysis((prev) => ({ ...prev, ...patch }));
  const problems = validateAnalysis(analysis);

  const addFinding = () => update({ findings: [...analysis.findings, normalizeFinding({ id: nextFindingId(analysis.findings) })] });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (problems.length) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(analysis);
    } catch (err) {
      setError(err?.message || String(err));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <form onSubmit={handleSubmit} className="relative w-full max-w-3xl max-h-[92vh] bg-surface-container border border-outline-variant rounded-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-space text-sm text-ink font-semibold truncate">
              Análisis del proyecto · <span className="font-mono text-primary">{analysis.code}</span>
            </h2>
            <p className="text-xs text-on-surface-variant">Solo lo ven el equipo y los miembros del proyecto.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink cursor-pointer" aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Título *" className="sm:col-span-2">
              <input className={inputClass} value={analysis.title} required autoFocus onChange={(e) => update({ title: e.target.value })} />
            </Field>
            <Field label="Estado">
              <select className={inputClass} value={analysis.status} onChange={(e) => update({ status: e.target.value })}>
                {Object.entries(ANALYSIS_STATUSES).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Qué se revisó" className="sm:col-span-3">
              <textarea className={`${inputClass} min-h-[44px]`} value={analysis.scope} onChange={(e) => update({ scope: e.target.value })} />
            </Field>
            <Field label="Conclusión" className="sm:col-span-3">
              <textarea className={`${inputClass} min-h-[60px]`} value={analysis.summary} onChange={(e) => update({ summary: e.target.value })} />
            </Field>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="font-space text-xs text-ink font-semibold">Hallazgos ({analysis.findings.length})</span>
            <button type="button" onClick={addFinding} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-outline-variant text-xs text-ink hover:border-primary cursor-pointer">
              <Icon name="add" className="text-sm" /> Hallazgo
            </button>
          </div>
          <div className="flex flex-col gap-2.5">
            {analysis.findings.map((finding, index) => (
              <FindingEditor
                key={`${finding.id}-${index}`}
                finding={finding}
                onChange={(next) => update({ findings: analysis.findings.map((f, i) => (i === index ? next : f)) })}
                onRemove={() => update({ findings: analysis.findings.filter((_, i) => i !== index) })}
              />
            ))}
          </div>
          {error && <div className="px-3 py-2 rounded-lg border border-error/40 bg-error/10 text-xs text-error">No se guardó: {error}</div>}
        </div>

        <div className="px-5 py-3 border-t border-outline-variant flex items-center justify-between gap-3">
          <span className="text-xs text-warn">{problems[0] || ''}</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-on-surface-variant hover:text-ink cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={problems.length > 0 || saving} className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-40 cursor-pointer">
              {saving ? 'Guardando…' : 'Guardar análisis'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
