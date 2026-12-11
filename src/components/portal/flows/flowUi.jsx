import React from 'react';

export const STEP_STYLE = {
  start: { icon: 'play_circle', className: 'border-emerald-400/60 bg-emerald-500/10 text-emerald-300', color: '#34d399' },
  task: { icon: 'person', className: 'border-sky-400/60 bg-sky-500/10 text-sky-200', color: '#38bdf8' },
  system: { icon: 'memory', className: 'border-violet-400/60 bg-violet-500/10 text-violet-200', color: '#a78bfa' },
  decision: { icon: 'call_split', className: 'border-amber-400/70 bg-amber-500/10 text-amber-200', color: '#fbbf24' },
  end: { icon: 'flag', className: 'border-rose-400/60 bg-rose-500/10 text-rose-200', color: '#fb7185' }
};

export const ISSUE_STYLE = {
  alta: 'border-red-500/40 bg-red-500/10 text-red-300',
  media: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  baja: 'border-sky-500/40 bg-sky-500/10 text-sky-300'
};

export const FLOW_STATUS_STYLE = {
  draft: 'border-outline-variant text-on-surface-variant',
  validated: 'border-sky-500/40 text-sky-300',
  implemented: 'border-emerald-500/40 text-emerald-300',
  obsolete: 'border-red-500/30 text-red-300/80 line-through'
};

export const inputClass =
  'w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-white font-inter focus:outline-none focus:border-primary';

export const labelClass = 'font-space text-[10px] uppercase tracking-wider text-on-surface-variant';

export function Field({ label, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}

/**
 * Selector múltiple compacto: chips con los elegidos y un desplegable para añadir.
 */
export function ChipMultiSelect({ options, value = [], onChange, placeholder = 'Añadir…', emptyLabel = 'Sin opciones' }) {
  const selected = new Set(value.map(String));
  const byId = new Map(options.map((o) => [String(o.id), o]));
  const available = options.filter((o) => !selected.has(String(o.id)));
  return (
    <div className="flex flex-col gap-1.5">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[11px] text-white"
            >
              {byId.get(String(id))?.label || `${id} (no existe)`}
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => String(v) !== String(id)))}
                className="text-on-surface-variant hover:text-red-300 cursor-pointer"
                aria-label="Quitar"
              >
                <span className="material-symbols-outlined text-[13px] leading-none">close</span>
              </button>
            </span>
          ))}
        </div>
      )}
      <select
        className={inputClass}
        value=""
        disabled={available.length === 0}
        onChange={(e) => e.target.value && onChange([...value, e.target.value])}
      >
        <option value="">{options.length === 0 ? emptyLabel : available.length === 0 ? 'Todo seleccionado' : placeholder}</option>
        {available.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
