import React from 'react';
import { Gauge, RefreshCw } from 'lucide-react';
import { describeBlockReset, describeRecoveredBlock, describeTokenMeter, formatTokenCount } from '../../lib/pathcom/usage';
import { usePopover } from './usePopover';

const RING_RADIUS = 7;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const TONE_COLORS = { ok: '#34d399', warning: '#fbbf24', blocked: '#f87171' };
const toneFor = (pct) => (pct >= 90 ? TONE_COLORS.blocked : pct >= 70 ? TONE_COLORS.warning : TONE_COLORS.ok);

function UsageRing({ pct, color }) {
  const safePct = Math.min(100, Math.max(0, pct));
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="-rotate-90">
      <circle cx="9" cy="9" r={RING_RADIUS} fill="none" stroke="var(--border-subtle)" strokeWidth="2.5" />
      <circle
        cx="9"
        cy="9"
        r={RING_RADIUS}
        fill="none"
        stroke={color || toneFor(safePct)}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - safePct / 100)}
      />
    </svg>
  );
}

function KeyUsageRow({ usageKey }) {
  const meter = describeTokenMeter(usageKey);
  return (
    <div className="flex flex-col gap-1.5 p-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">{usageKey.label}</span>
        <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase">{usageKey.tier}</span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${meter.pct}%`, background: TONE_COLORS[meter.tone] }}
        />
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
        <span>Usados: {formatTokenCount(usageKey.tokens_used)}</span>
        <span className="text-right">Tope configurado: {formatTokenCount(usageKey.daily_token_limit)}</span>
        {meter.over_tokens ? (
          <span className="text-amber-300 font-semibold">Sobre el tope: +{formatTokenCount(meter.over_tokens)}</span>
        ) : (
          <span className="text-[var(--text-primary)] font-semibold">Restan: {formatTokenCount(usageKey.remaining_tokens)}</span>
        )}
        <span className="text-right">{meter.used_pct}% del tope</span>
        <span>Llamadas: {usageKey.requests}/{usageKey.daily_request_limit}</span>
        <span className="text-right">
          ↑{formatTokenCount(usageKey.prompt_tokens)} ↓{formatTokenCount(usageKey.output_tokens)}
        </span>
        {usageKey.rpm_limit ? (
          <span>
            Último minuto: {usageKey.rpm_current}/{usageKey.rpm_limit} req
          </span>
        ) : null}
        <span className={`${usageKey.rpm_limit ? 'text-right' : ''} ${usageKey.rate_limited_count ? 'text-amber-300' : ''}`}>
          Bloqueos 429 hoy: {usageKey.rate_limited_count || 0}
        </span>
      </div>
      {meter.state === 'over_cap' && (
        <span className="text-[10px] leading-snug text-amber-200">
          Pasaste el tope que configuramos, pero el proveedor no ha bloqueado la clave: Pathcom sigue respondiendo con IA.
        </span>
      )}
      {usageKey.last_block && (
        <div
          className={`text-[10px] leading-snug rounded-[6px] px-2 py-1 border ${
            usageKey.blocked_now
              ? 'border-red-500/40 bg-red-500/10 text-red-200'
              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <span className="font-semibold">{usageKey.blocked_now ? 'Bloqueada ahora: ' : 'Último bloqueo (ya recuperada): '}</span>
          {usageKey.last_block.message}.
          {usageKey.blocked_now ? <> {describeBlockReset(usageKey.last_block)}.</> : <> {describeRecoveredBlock(usageKey.last_block)}</>}
        </div>
      )}
    </div>
  );
}

function MyQuotaRow({ me, enforced }) {
  return (
    <div className="flex flex-col gap-1.5 p-2.5 rounded-[8px] border border-[var(--accent-border)] bg-[var(--bg-page)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[var(--text-primary)]">Tu consumo hoy</span>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">tope de tu rol</span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, me.turn_pct)}%`, background: toneFor(me.turn_pct) }} />
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
        <span className="text-[var(--text-primary)] font-semibold">
          Mensajes: {me.turns}/{me.daily_limit}
        </span>
        <span className="text-right">Restan: {me.remaining_turns}</span>
        <span>Tokens: {formatTokenCount(me.total_tokens)}</span>
        <span className="text-right">Llamadas IA: {me.requests}</span>
      </div>
      <span className="text-[10px] leading-snug text-[var(--text-muted)]">
        {enforced
          ? 'Al llegar al tope Pathcom deja de responder con IA hasta el reinicio diario.'
          : 'Referencial: por ahora no se bloquea al llegar al tope. Cada mensaje puede usar varias llamadas a la IA.'}
      </span>
    </div>
  );
}

export default function PathcomTokenUsage({ usage, lastTurn = null, loading = false, onRefresh }) {
  const { open, toggle, rootRef, alignClass } = usePopover(320);
  const primary = usage?.primary || null;
  const meter = describeTokenMeter(primary);
  const title = meter ? meter.title : 'Consumo de tokens no disponible';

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
        {meter ? <UsageRing pct={meter.pct} color={TONE_COLORS[meter.tone]} /> : <Gauge size={14} className="text-[var(--text-muted)]" />}
        <span className="font-mono text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
          {meter ? meter.label : 'Tokens'}
        </span>
      </button>

      {open && (
        <div className={`absolute ${alignClass} top-full mt-2 z-30 w-[320px] max-h-[70vh] overflow-y-auto p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl flex flex-col gap-2.5`}>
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

          {usage?.me && <MyQuotaRow me={usage.me} enforced={usage.user_limits_enforced} />}

          {usage?.keys?.length ? (
            usage.keys.map((k) => <KeyUsageRow key={k.key_id} usageKey={k} />)
          ) : (
            <p className="text-[11px] text-[var(--text-secondary)]">
              {usage
                ? 'No hay claves de IA conectadas en el servidor: Pathcom responde con su router sin consumir tokens.'
                : 'No se pudo consultar el consumo: revisa tu sesión o que el servidor de Pathcom esté activo (en local, npm run dev).'}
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
              La cuota de la clave es compartida por todo el portal ({usage.timezone}, {usage.date}). Los topes configurados son referencias; el proveedor puede bloquear antes por modelo o por minuto. Se ajustan en Admin → APIs.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
