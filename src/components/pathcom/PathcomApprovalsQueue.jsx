import React, { useState } from 'react';
import { Check, X, ShieldAlert, Clock } from 'lucide-react';
import { formatPathTimestamp } from '../../services/pathcomService';

export default function PathcomApprovalsQueue({
  approvals = [],
  actor,
  onResolveApproval
}) {
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});

  const pendingItems = approvals.filter((a) => a.status === 'PENDING');
  const resolvedItems = approvals.filter((a) => a.status !== 'PENDING');

  const handleDecision = async (item, status) => {
    setBusyId(item.id);
    try {
      await onResolveApproval({
        id: item.id,
        status,
        review_note: notes[item.id] || ''
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-ink">
            Bandeja de Aprobaciones Human-in-the-Loop
          </h3>
          <p className="text-xs text-ink-2">
            Ningún cambio CMS o certificación comercial llega a producción sin aprobación explícita.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-[4px] bg-raised border border-rule-strong text-amber-text font-mono tabular-nums text-xs font-bold">
          {pendingItems.length} pendiente(s)
        </span>
      </div>

      {pendingItems.length === 0 ? (
        <div className="p-6 rounded-lg border border-dashed border-rule-strong bg-card text-xs text-ink-2 text-center">
          No hay solicitudes pendientes en <code className="font-mono">pathcom_action_queue</code>.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {pendingItems.map((item) => {
            const payload = item.payload_json || {};
            const prev = payload.previous_live;
            const next = payload.proposed_live;
            const ts = formatPathTimestamp(item.created_at);
            const adminOnlyBlocked =
              payload.requires_admin_certification && actor?.roleCode !== 'admin';

            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 rounded-lg border border-rule-strong bg-card flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-text">
                      {item.id}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-raised font-mono text-xs text-ink">
                      {item.tool_name}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-muted inline-flex items-center gap-1">
                      <Clock size={11} />
                      <span>{ts.compact}</span>
                    </span>
                  </div>
                  <span className="text-xs font-mono text-ink-2">
                    Solicitado por {item.requested_by_email || item.requested_by_role}
                  </span>
                </div>

                <p className="text-sm font-semibold text-ink">
                  {item.action_summary}
                </p>

                {next && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-[8px] bg-ground border border-rule">
                      <span className="font-mono text-xs uppercase text-muted block mb-1">
                        Estado actual en vivo
                      </span>
                      <div className="font-semibold text-ink">
                        {prev?.name || 'Sin publicación previa'}
                      </div>
                      <p className="text-ink-2 mt-1">
                        {prev?.public_summary || '—'}
                      </p>
                    </div>
                    <div className="p-3 rounded-[8px] bg-ground border border-rule-strong">
                      <span className="font-mono text-xs uppercase text-amber-text block mb-1">
                        Cambio propuesto tras aprobar
                      </span>
                      <div className="font-semibold text-ink">
                        {next.name} ({next.status})
                      </div>
                      <p className="text-ink-2 mt-1">{next.public_summary}</p>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-rule">
                  <input
                    type="text"
                    value={notes[item.id] || ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [item.id]: e.target.value }))}
                    placeholder="Nota opcional de revisión..."
                    className="flex-1 rounded-[4px] bg-ground border border-rule px-3 py-1.5 text-xs text-ink focus:outline-none focus:border-ink"
                  />

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDecision(item, 'REJECTED')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-error/40 bg-error/10 text-error text-xs font-semibold hover:bg-error/20 cursor-pointer disabled:opacity-50"
                    >
                      <X size={13} />
                      <span>Rechazar</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === item.id || adminOnlyBlocked}
                      title={
                        adminOnlyBlocked
                          ? 'La certificación comercial PATRIMONIO_VALIDADO requiere rol Admin'
                          : 'Aprobar y aplicar cambio'
                      }
                      onClick={() => handleDecision(item, 'APPROVED')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-amber hover:bg-amber-hover text-amber-on text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check size={13} strokeWidth={2.5} />
                      <span>{busyId === item.id ? 'Aplicando...' : 'Aprobar'}</span>
                    </button>
                  </div>
                </div>

                {adminOnlyBlocked && (
                  <div className="flex items-center gap-1.5 text-xs text-warn">
                    <ShieldAlert size={13} />
                    <span>Requiere rol Admin para aprobar esta certificación comercial.</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {resolvedItems.length > 0 && (
        <div className="pt-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-muted mb-2">
            Historial reciente ({resolvedItems.length})
          </h4>
          <div className="space-y-2">
            {resolvedItems.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="px-3.5 py-2.5 rounded-[8px] border border-rule bg-card flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="text-ink font-medium">{item.action_summary}</span>
                <span
                  className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                    item.status === 'APPROVED'
                      ? 'bg-ok/15 text-ok'
                      : 'bg-error/15 text-error'
                  }`}
                >
                  {item.status} · {item.reviewed_by || 'staff'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
