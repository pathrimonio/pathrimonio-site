import React from 'react';
import { lineColor } from './lines';

/**
 * Estado vacío como "próxima parada": la línea llega punteada a una parada abierta.
 * Una frase sobre qué falta y, como mucho, una acción.
 */
export default function EmptyState({ title, description, action, line = 'gray', compact = false, className = '' }) {
  const color = lineColor(line);
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'gap-3 py-8 px-4' : 'gap-4 py-14 px-6'} rounded-lg border border-rule bg-card ${className}`}>
      <svg width="120" height="16" viewBox="0 0 120 16" aria-hidden="true" className="overflow-visible">
        <line x1="0" y1="8" x2="48" y2="8" stroke={color} strokeWidth="3" strokeLinecap="round" />
        <line x1="54" y1="8" x2="104" y2="8" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray="2 7" />
        <circle cx="112" cy="8" r="5.5" fill="var(--surface)" stroke={color} strokeWidth="2.5" strokeDasharray="3 2.4" />
      </svg>
      <div className="flex flex-col gap-1 max-w-[46ch]">
        <p className="text-h3 text-ink">{title}</p>
        {description && <p className="text-ui text-ink-2">{description}</p>}
      </div>
      {action}
    </div>
  );
}
