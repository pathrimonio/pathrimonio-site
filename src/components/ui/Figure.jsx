import React from 'react';

/**
 * Cifra con etiqueta, sin caja: dígitos tabulares de ancho fijo. Al cambiar el valor,
 * la `key` reinicia el relevo para que se vea que el número se actualizó.
 */
export default function Figure({ value, label, unit, tone = 'ink', className = '' }) {
  const toneClass = { ink: 'text-ink', amber: 'text-amber-text', ok: 'text-ok', warn: 'text-warn', error: 'text-error' }[tone] || 'text-ink';
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <span className={`font-mono text-[1.375rem] leading-none font-semibold tabular-nums ${toneClass}`}>
        <span key={String(value)} className="digit-swap">{value}</span>
        {unit && <span className="ml-1 text-caption font-medium text-muted">{unit}</span>}
      </span>
      <span className="text-caption text-muted">{label}</span>
    </div>
  );
}
