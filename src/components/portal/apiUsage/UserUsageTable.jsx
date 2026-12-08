import React from 'react';

const ROLE_LABELS = {
  guest: 'Visitante',
  user: 'Usuario',
  partner: 'Socio / Cliente',
  collaborator: 'Colaborador',
  admin: 'Administrador'
};

function formatNumber(n = 0) {
  return new Intl.NumberFormat('es-PE').format(Number(n) || 0);
}

function barClass(pct = 0) {
  if (pct >= 90) return 'bg-rose-500';
  if (pct >= 70) return 'bg-amber-400';
  return 'bg-primary';
}

function formatTime(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
  } catch {
    return '—';
  }
}

export default function UserUsageTable({ userLimits }) {
  if (!userLimits) return null;
  const users = userLimits.users;
  const policy = userLimits.policy || [];

  return (
    <div className="rounded-xl bg-surface-container border border-outline-variant overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-outline-variant/80 bg-surface-container-low flex flex-col gap-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-space text-sm font-bold text-white">Consumo por Usuario · Hoy</h3>
          <span
            className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
              userLimits.enforced
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                : 'bg-surface-container text-on-surface-variant border-outline-variant'
            }`}
          >
            {userLimits.enforced ? 'Tope aplicado' : 'Tope informativo · no bloquea'}
          </span>
        </div>
        <p className="font-jakarta text-xs text-on-surface-variant">
          Tope diario de mensajes a la IA según el rol. Un mensaje puede gastar varias llamadas al proveedor (herramientas o
          reintentos con otro modelo), por eso se muestran aparte las llamadas y los tokens.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {policy.map((p) => (
            <span
              key={p.role}
              className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant font-mono text-[10px] text-on-surface"
            >
              {p.label}: {p.daily_limit} msg/día {p.scope}
            </span>
          ))}
        </div>
      </div>

      {!Array.isArray(users) ? (
        <div className="p-6 text-center text-xs font-jakarta text-on-surface-variant">
          El detalle por usuario solo se muestra a administradores y colaboradores con sesión iniciada.
        </div>
      ) : users.length === 0 ? (
        <div className="p-6 text-center text-xs font-jakarta text-on-surface-variant">
          Aún no hay consumo atribuido a usuarios hoy. Se registra desde el chat de Pathcom.
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[360px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant/70 bg-surface-container-low/60 text-[10px] font-space text-on-surface-variant uppercase tracking-wider">
                <th className="py-2.5 px-3">Usuario</th>
                <th className="py-2.5 px-3">Rol</th>
                <th className="py-2.5 px-3 min-w-[160px]">Mensajes / tope</th>
                <th className="py-2.5 px-3 text-right">Llamadas</th>
                <th className="py-2.5 px-3 text-right">Tokens</th>
                <th className="py-2.5 px-3 text-right">429</th>
                <th className="py-2.5 px-3 text-right">Último uso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40 text-xs font-jakarta">
              {users.map((u) => (
                <tr key={u.user_key} className="hover:bg-surface-container-low/40">
                  <td className="py-2 px-3 text-white text-[11px] max-w-[220px] truncate" title={u.label}>
                    {u.label}
                  </td>
                  <td className="py-2 px-3 text-[11px] text-on-surface-variant whitespace-nowrap">{ROLE_LABELS[u.role] || u.role}</td>
                  <td className="py-2 px-3">
                    <div className="flex flex-col gap-1">
                      <span className={`font-mono text-[11px] ${u.over_limit ? 'text-rose-300 font-bold' : 'text-white'}`}>
                        {u.turns} / {u.daily_limit}
                        {u.over_limit ? ' · excede' : ` · restan ${u.remaining_turns}`}
                      </span>
                      <div className="w-full h-1 rounded-full bg-surface-container-highest overflow-hidden">
                        <div className={`h-full rounded-full ${barClass(u.turn_pct)}`} style={{ width: `${Math.max(2, u.turn_pct)}%` }} />
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-[11px] text-white">{u.requests}</td>
                  <td className="py-2 px-3 text-right font-mono text-[11px] text-white whitespace-nowrap" title={`Entrada ${formatNumber(u.prompt_tokens)} · Salida ${formatNumber(u.output_tokens)}`}>
                    {formatNumber(u.total_tokens)}
                  </td>
                  <td className={`py-2 px-3 text-right font-mono text-[11px] ${u.rate_limited ? 'text-rose-300' : 'text-on-surface-variant'}`}>
                    {u.rate_limited}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-[11px] text-on-surface-variant">{formatTime(u.last_used_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
