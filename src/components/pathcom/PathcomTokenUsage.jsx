import React from 'react';
import { Gauge, RefreshCw } from 'lucide-react';
import { formatTokenCount } from '../../lib/pathcom/usage';
import { usePopover } from './usePopover';

const RING_RADIUS = 7;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const toneFor = (pct) => (pct >= 90 ? '#f87171' : pct >= 70 ? '#fbbf24' : '#34d399');

function UsageRing({ pct }) {
  const safePct = Math.min(100, Math.max(0, pct));
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="-rotate-90">
      <circle cx="9" cy="9" r={RING_RADIUS} fill="none" stroke="var(--border-subtle)" strokeWidth="2.5" />
      <circle
        cx="9"
        cy="9"
        r={RING_RADIUS}
        fill="none"
        stroke={toneFor(safePct)}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - safePct / 100)}
      />
    </svg>
  );
}

function KeyUsageRow({ usageKey }) {
  return (
    <div className="flex flex-col gap-1.5 p-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">{usageKey.label}</span>
        <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase">{usageKey.tier}</span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.min(100, usageKey.token_pct)}%`, background: toneFor(usageKey.token_pct) }}
        />
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
        <span>Usados: {formatTokenCount(usageKey.tokens_used)}</span>
        <span className="text-right">Límite: {formatTokenCount(usageKey.daily_token_limit)}</span>
        <span className="text-[var(--text-primary)] font-semibold">Restan: {formatTokenCount(usageKey.remaining_tokens)}</span>
        <span className="text-right">{usageKey.token_pct}% del día</span>
        <span>Llamadas: {usageKey.requests}/{usageKey.daily_request_limit}</span>
        <span className="text-right">
          ↑{formatTokenCount(usageKey.prompt_tokens)} ↓{formatTokenCount(usageKey.output_tokens)}
        </span>
      </div>
    </div>
  );
}

export default function PathcomTokenUsage({ usage, lastTurn = null, loading = false, onRefresh }) {
  const { open, toggle, rootRef, alignClass } = usePopover(300);
  const primary = usage?.primary || null;

  const title = primary
    ? `Tokens de API hoy: ${formatTokenCount(primary.tokens_used)} de ${formatTokenCount(primary.daily_token_limit)} · restan ${formatTokenCount(primary.remaining_tokens)}`
    : 'Consumo de tokens no disponible';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (toggle()) onRefresh?.();
        }}
        title={title}
        aria-label={title}
        aria-expanded={open}
        className="flex items-center gap-1.5 px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--accent-border)] cursor-pointer"
      >
        {primary ? <UsageRing pct={primary.token_pct} /> : <Gauge size={14} className="text-[var(--text-muted)]" />}
        <span className="font-mono text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
          {primary ? `${formatTokenCount(primary.remaining_tokens)} restan` : 'Tokens'}
        </span>
      </button>

      {open && (
        <div className={`absolute ${alignClass} top-full mt-2 z-30 w-[300px] p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl flex flex-col gap-2.5`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">Tokens de API · hoy</span>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Actualizar consumo"
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>

          {usage?.keys?.length ? (
            usage.keys.map((k) => <KeyUsageRow key={k.key_id} usageKey={k} />)
          ) : (
            <p className="text-[11px] text-[var(--text-secondary)]">
              {usage
                ? 'No hay claves de IA conectadas en el servidor: Pathcom responde con su router sin consumir tokens.'
                : 'Sin conexión con la API de Pathcom: el consumo solo se mide en el servidor desplegado.'}
            </p>
          )}

          {lastTurn && (
            <div className="pt-2 border-t border-[var(--border-subtle)] font-mono text-[10px] text-[var(--text-secondary)] flex flex-col gap-0.5">
              <span className="text-[var(--text-primary)] font-semibold">
                Última respuesta: {formatTokenCount(lastTurn.total_tokens)} tokens
              </span>
              <span>
                ↑{formatTokenCount(lastTurn.prompt_tokens)} entrada · ↓{formatTokenCount(lastTurn.output_tokens)} salida ·{' '}
                {lastTurn.calls} llamada(s)
              </span>
              {lastTurn.model && <span className="truncate">{lastTurn.model}</span>}
            </div>
          )}

          {usage?.date && (
            <span className="text-[10px] text-[var(--text-muted)]">
              Cuota diaria compartida por la clave ({usage.timezone}, {usage.date}). Los límites se ajustan en Admin → APIs.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
