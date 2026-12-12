import React from 'react';
import { lineColor } from './lines';

/**
 * Indicador de recorrido (componente firma): una línea con paradas.
 * stops: [{ id, label, caption?, state: 'done' | 'active' | 'next' | 'todo' }]
 * Una parada `next` se dibuja punteada: es lo que va a ocurrir y todavía no está confirmado.
 */
export default function RouteLine({ stops, line = 'amber', label, orientation = 'horizontal', onSelect, className = '' }) {
  const color = lineColor(line);
  const vertical = orientation === 'vertical';
  const activeIndex = stops.findIndex((stop) => stop.state === 'active');

  return (
    <ol
      aria-label={label}
      className={`relative flex ${vertical ? 'flex-col gap-5' : 'items-start overflow-x-auto no-scrollbar pb-1'} ${className}`}
    >
      {stops.map((stop, index) => {
        const last = index === stops.length - 1;
        const reached = stop.state === 'done' || stop.state === 'active';
        const segmentDashed = stops[index + 1]?.state === 'next';
        const Tag = onSelect ? 'button' : 'div';
        return (
          <li key={stop.id} className={`relative ${vertical ? 'pl-7' : 'flex-1 min-w-[7.5rem] pr-3'}`} aria-current={stop.state === 'active' ? 'step' : undefined}>
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute ${vertical ? 'left-[5px] top-4 -bottom-5 w-[3px]' : 'left-3 right-0 top-[5px] h-[3px]'}`}
                style={{
                  background: segmentDashed
                    ? `repeating-linear-gradient(${vertical ? '180deg' : '90deg'}, ${color} 0 4px, transparent 4px 9px)`
                    : reached && index < Math.max(activeIndex, 0)
                      ? color
                      : 'var(--rule)'
                }}
              />
            )}
            <Tag
              {...(onSelect ? { type: 'button', onClick: () => onSelect(stop) } : {})}
              className={`group relative flex ${vertical ? 'items-start gap-3 -ml-7' : 'w-full flex-col items-start gap-2'} text-left ${onSelect ? 'cursor-pointer' : ''}`}
            >
              <span
                className="route-stop relative z-[1]"
                data-state={stop.state}
                style={{ '--stop-color': color }}
                aria-hidden="true"
              />
              <span className="flex w-full min-w-0 flex-col">
                <span className={`text-ui font-semibold truncate ${stop.state === 'todo' ? 'text-muted' : 'text-ink'} ${onSelect ? 'group-hover:underline' : ''}`}>
                  {stop.label}
                </span>
                {stop.caption && <span className="text-caption text-muted truncate">{stop.caption}</span>}
              </span>
            </Tag>
          </li>
        );
      })}
    </ol>
  );
}
