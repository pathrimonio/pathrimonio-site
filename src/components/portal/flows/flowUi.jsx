import React from 'react';
import Icon from '../../ui/Icon';

export const STEP_STYLE = {
  start: { icon: 'play_circle', className: 'border-ok/60 bg-ok/10 text-ok', color: 'var(--line-green)' },
  task: { icon: 'person', className: 'border-info/60 bg-info/10 text-info', color: 'var(--line-blue)' },
  system: { icon: 'memory', className: 'border-line-magenta/60 bg-line-magenta/10 text-line-magenta', color: 'var(--line-magenta)' },
  decision: { icon: 'call_split', className: 'border-warn/70 bg-warn/10 text-warn', color: 'var(--warn)' },
  end: { icon: 'flag', className: 'border-error/60 bg-error/10 text-error', color: 'var(--error)' }
};

export const ISSUE_STYLE = {
  alta: 'border-error/40 bg-error/10 text-error',
  media: 'border-warn/40 bg-warn/10 text-warn',
  baja: 'border-info/40 bg-info/10 text-info'
};

export const FLOW_STATUS_STYLE = {
  draft: 'border-outline-variant text-on-surface-variant',
  validated: 'border-info/40 text-info',
  implemented: 'border-ok/40 text-ok',
  obsolete: 'border-error/30 text-error/80 line-through'
};

export const inputClass =
  'w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-ink font-inter focus:outline-none focus:border-primary';

export const labelClass = 'font-space text-xs uppercase tracking-wider text-on-surface-variant';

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
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-xs text-ink"
            >
              {byId.get(String(id))?.label || `${id} (no existe)`}
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => String(v) !== String(id)))}
                className="text-on-surface-variant hover:text-error cursor-pointer"
                aria-label="Quitar"
              >
                <Icon name="close" className="text-caption leading-none" />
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
