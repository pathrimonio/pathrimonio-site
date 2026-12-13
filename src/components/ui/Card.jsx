import React from 'react';
import { LINE_COLORS } from './lines';

/**
 * Tarjeta plana del sistema. La pertenencia a una línea se marca con una parada de color
 * delante del título, nunca con una barra lateral.
 */
export default function Card({ as: Tag = 'section', title, line, code, actions, interactive = false, className = '', children, ...rest }) {
  const hasHeader = title || code || actions;
  return (
    <Tag
      className={`card-minimal ${interactive ? 'cursor-pointer' : ''} p-4 sm:p-5 flex flex-col gap-3 ${className}`}
      {...rest}
    >
      {hasHeader && (
        <header className="flex items-start gap-3">
          {line && <span className="route-stop mt-1.5" style={{ '--stop-color': LINE_COLORS[line] }} aria-hidden="true" />}
          <div className="min-w-0 flex-1">
            {code && <span className="code-chip mb-1.5">{code}</span>}
            {title && <h3 className="text-h3 text-ink">{title}</h3>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </header>
      )}
      {children}
    </Tag>
  );
}
