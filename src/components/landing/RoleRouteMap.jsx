import React, { useState } from 'react';
import { CORE_ROLES } from './rolesData';
import { lineColor } from '../ui/lines';

// Geometría del plano en el viewBox 560×380: cada rol sale del mismo pedido y corre por su línea.
const ORIGIN_X = 64;
const SPLIT_X = 104;
const END_X = 528;
const LINE_Y = { gerencia: 70, caja: 150, almacen: 230, despacho: 310 };
const ORIGIN_Y = 190;
const STOP_X = [330, 450];

function routePath(index, y) {
  const startY = ORIGIN_Y - 9 + index * 6;
  const diagonalEnd = SPLIT_X + Math.abs(y - startY);
  return `M${ORIGIN_X} ${startY} H${SPLIT_X} L${diagonalEnd} ${y} H${END_X}`;
}

/**
 * Plano de roles: una línea por rol. Elegir un rol (clic, foco o cursor) ilumina su
 * recorrido y muestra lo que ve ese rol en su pantalla. Sin JS el plano se ve completo.
 */
export default function RoleRouteMap({ surface = 'card' }) {
  const surfaceClass = surface === 'ground' ? 'bg-ground' : 'bg-card';
  const [selected, setSelected] = useState('caja');
  const [hovered, setHovered] = useState(null);
  const active = hovered || selected;
  const role = CORE_ROLES.find((item) => item.id === active) || CORE_ROLES[1];

  return (
    <div className="w-full flex flex-col gap-4">
      <div role="group" aria-label="Elige un rol para ver su recorrido" className="flex flex-wrap gap-2">
        {CORE_ROLES.map((item) => {
          const pressed = item.id === selected;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={pressed}
              onClick={() => setSelected(item.id)}
              onMouseEnter={() => setHovered(item.id)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(item.id)}
              onBlur={() => setHovered(null)}
              className={`inline-flex h-10 max-sm:h-11 items-center gap-2 rounded-[4px] border px-3 text-ui font-semibold transition-colors duration-[var(--t-quick)] ${
                pressed ? 'border-ink bg-ink text-ground' : `border-rule-strong ${surfaceClass} text-ink hover:bg-raised`
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: lineColor(item.line) }} aria-hidden="true" />
              {item.title}
            </button>
          );
        })}
      </div>

      <figure className={`relative rounded-lg border border-rule ${surfaceClass} p-3 sm:p-5`}>
        <svg viewBox="0 36 560 324" className="w-full h-auto" role="img" aria-labelledby="role-map-title">
          <title id="role-map-title">
            Plano de una PYME: el pedido se reparte en cuatro líneas, una por rol (Gerencia, Caja, Almacén y Despacho), cada una con sus paradas.
          </title>
          {CORE_ROLES.map((item, index) => {
            const y = LINE_Y[item.id];
            const isActive = item.id === active;
            return (
              <g
                key={item.id}
                style={{ opacity: isActive ? 1 : 0.32, transition: 'opacity var(--t-base) var(--ease-out)' }}
                onMouseEnter={() => setHovered(item.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setSelected(item.id)}
                className="cursor-pointer"
              >
                <path
                  d={routePath(index, y)}
                  pathLength="1"
                  fill="none"
                  stroke={lineColor(item.line)}
                  strokeWidth={isActive ? 8 : 6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="route-draw"
                  style={{ '--route-length': 1, animationDelay: `${120 + index * 110}ms`, transition: 'stroke-width var(--t-base) var(--ease-out)' }}
                />
                {item.stops.map((stop, stopIndex) => (
                  <g key={stop}>
                    <circle cx={STOP_X[stopIndex]} cy={y} r="7" fill="var(--surface)" stroke={lineColor(item.line)} strokeWidth="3.5" />
                    <text
                      x={STOP_X[stopIndex]}
                      y={y - 16}
                      textAnchor="middle"
                      className="max-sm:hidden"
                      style={{ font: '600 13px var(--font-sans)', fill: 'var(--ink)' }}
                    >
                      {stop}
                    </text>
                  </g>
                ))}
                <rect x={END_X - 6} y={y - 11} width="12" height="22" rx="6" fill="var(--surface)" stroke={lineColor(item.line)} strokeWidth="3.5" />
                <text x={END_X - 16} y={y + 26} textAnchor="end" className="max-sm:hidden" style={{ font: '700 12px var(--font-sans)', letterSpacing: '0.06em', fill: 'var(--muted)' }}>
                  {item.title.toUpperCase()}
                </text>
              </g>
            );
          })}
          <rect x={ORIGIN_X - 12} y={ORIGIN_Y - 24} width="24" height="48" rx="12" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
          <text x={ORIGIN_X - 14} y={ORIGIN_Y + 50} className="max-sm:hidden" style={{ font: '600 13px var(--font-sans)', fill: 'var(--ink)' }}>
            Pedido
          </text>
          <text x={ORIGIN_X - 14} y={ORIGIN_Y + 66} className="max-sm:hidden" style={{ font: '400 12px var(--font-sans)', fill: 'var(--muted)' }}>
            por WhatsApp
          </text>
        </svg>

        <figcaption aria-live="polite" className="mt-3 grid gap-4 border-t border-rule pt-4 sm:grid-cols-[minmax(9rem,auto)_1fr] sm:gap-8">
          <div className="order-2 sm:order-1">
            <span key={role.id} className="digit-swap font-mono text-[1.75rem] leading-none font-semibold tabular-nums text-ink">
              {role.screenPreview.metric}
            </span>
            <p className="mt-1 text-caption text-muted">{role.screenPreview.metricLabel}</p>
          </div>
          <div className="min-w-0 order-1 sm:order-2">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted">
              <span className="font-semibold text-ink">Pantalla de {role.title}</span>
              <span aria-hidden="true">·</span>
              {role.screenPreview.header}
              <span className="code-chip !py-0 ml-auto">Ejemplo</span>
            </p>
            <ul className="mt-2 flex flex-col gap-1">
              {role.screenPreview.rows.map((row) => (
                <li key={row.label} className="flex justify-between gap-4 text-ui">
                  <span className="text-ink-2 truncate">{row.label}</span>
                  <span className="font-mono text-code text-ink shrink-0">{row.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </figcaption>
      </figure>
    </div>
  );
}
