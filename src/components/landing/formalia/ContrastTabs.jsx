import React from 'react';

export const CONTRAST_TABS = [
  { id: 'process', label: 'Proceso de negocio' },
  { id: 'software', label: 'Flujo de software' }
];

export default function ContrastTabs({ active, onChange, contrast }) {
  return (
    <div role="tablist" aria-label="Qué comparar" className="flex gap-4 border-b border-outline-variant">
      {CONTRAST_TABS.map((tab) => {
        const selected = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`-mb-px border-b-[3px] pb-1.5 text-xs font-semibold cursor-pointer ${
              selected ? 'border-primary text-ink' : 'border-transparent text-on-surface-variant hover:text-ink'
            }`}
          >
            {tab.label}
            {!contrast[tab.id].hasChanges && <span className="font-normal"> · sin cambios</span>}
          </button>
        );
      })}
    </div>
  );
}
