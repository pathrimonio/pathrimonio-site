import React, { useLayoutEffect, useRef, useState } from 'react';
import { lineColor } from './lines';

/**
 * Pestañas como tramo de línea: la activa lleva un tramo de 3 px de su color que se desliza.
 * Cada pestaña conserva el `id` que le pase el llamador (los tests y los enlaces dependen de ellos).
 */
export default function Tabs({ tabs, value, onChange, label, line = 'amber', size = 'md', className = '' }) {
  const listRef = useRef(null);
  const [marker, setMarker] = useState(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector('[aria-selected="true"]');
    if (!active) return undefined;
    const measure = () => setMarker({ left: active.offsetLeft, width: active.offsetWidth });
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(list);
    return () => observer?.disconnect();
  }, [value, tabs.length]);

  const focusSibling = (event, step) => {
    const enabled = tabs.filter((tab) => !tab.disabled);
    const index = enabled.findIndex((tab) => tab.id === value);
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (!next) return;
    event.preventDefault();
    onChange(next.id);
    listRef.current?.querySelector(`[data-tab-id="${next.id}"]`)?.focus();
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowRight') focusSibling(event, 1);
    if (event.key === 'ArrowLeft') focusSibling(event, -1);
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="relative flex items-end gap-1 overflow-x-auto no-scrollbar border-b border-rule"
      >
        {tabs.map((tab) => {
          const selected = tab.id === value;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              id={tab.domId || undefined}
              data-tab-id={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={tab.panelId}
              tabIndex={selected ? 0 : -1}
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={`group inline-flex shrink-0 items-center gap-2 px-3 ${size === 'sm' ? 'h-9 text-caption' : 'h-11 text-ui'} font-semibold transition-colors duration-[var(--t-quick)] disabled:opacity-40 ${
                selected ? 'text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {Icon && <Icon size={16} strokeWidth={2} aria-hidden="true" />}
              {tab.label}
              {tab.count != null && (
                <span className={`font-mono text-code tabular-nums ${selected ? 'text-ink-2' : 'text-muted'}`}>{tab.count}</span>
              )}
            </button>
          );
        })}
        {marker && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[-1px] left-0 h-[3px] transition-[transform,width] duration-[var(--t-base)] ease-in-out-route"
            style={{ width: marker.width, transform: `translateX(${marker.left}px)`, background: lineColor(line) }}
          >
            <span className="absolute -left-1 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full" style={{ background: lineColor(line) }} />
          </span>
        )}
      </div>
    </div>
  );
}
