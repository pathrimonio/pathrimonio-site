import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import RiskAssessmentCard, { RiskLevelBadge } from '../risk/RiskAssessmentCard';
import { DECISION_STATUSES } from '../../../lib/pathcom/risk/changeRisk';

const STATUS_TONES = {
  pending_confirmation: 'text-orange-300',
  executed: 'text-emerald-300',
  confirmed_executed: 'text-emerald-300',
  cancelled: 'text-[var(--text-muted)]',
  failed: 'text-red-300',
  assessed: 'text-sky-300'
};

const SOURCE_LABELS = { chat: 'Chat', proposal: 'Propuesta', intelligence_ui: 'Inteligencia' };

const FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'pending_confirmation', label: 'Pendientes' },
  { id: 'high', label: 'Alto o crítico' },
  { id: 'applied', label: 'Aplicadas' },
  { id: 'assessed', label: 'Propuestas' }
];

const matchesFilter = (d, filter) =>
  filter === 'all' ||
  (filter === 'high' && ['alto', 'critico'].includes(d.risk_level)) ||
  (filter === 'applied' && ['executed', 'confirmed_executed'].includes(d.status)) ||
  d.status === filter;

function DecisionRow({ decision, onAskPathcom }) {
  const [open, setOpen] = useState(false);
  const date = decision.created_at ? new Date(decision.created_at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : '';
  return (
    <li className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)]">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full p-3 flex items-start gap-2 text-left cursor-pointer">
        {open ? <ChevronDown size={14} className="mt-0.5 shrink-0" /> : <ChevronRight size={14} className="mt-0.5 shrink-0" />}
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <RiskLevelBadge level={decision.risk_level} score={decision.risk_score} />
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {decision.change_label}
              {decision.target_label ? ` «${decision.target_label}»` : ''}
            </span>
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">
            <span className={STATUS_TONES[decision.status] || ''}>{DECISION_STATUSES[decision.status] || decision.status}</span>
            {' · '}
            {SOURCE_LABELS[decision.source] || decision.source} · {decision.user_name || decision.user_id} · {date}
          </span>
        </div>
      </button>
      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2">
          {decision.description && <p className="text-[11px] text-[var(--text-secondary)]">Pedido: «{decision.description}»</p>}
          {decision.result_summary && <p className="text-[11px] text-[var(--text-secondary)]">Resultado: {decision.result_summary}</p>}
          <RiskAssessmentCard assessment={decision} showHeader={false} />
          {decision.status === 'pending_confirmation' && onAskPathcom && (
            <div className="flex gap-2">
              <button type="button" onClick={() => onAskPathcom(`confirmo ${decision.id}`)} className="px-2.5 py-1 rounded-[6px] bg-red-500/90 text-[11px] font-bold text-white cursor-pointer">
                Confirmar en el chat
              </button>
              <button type="button" onClick={() => onAskPathcom(`cancelar ${decision.id}`)} className="px-2.5 py-1 rounded-[6px] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer">
                Cancelar
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export default function RisksPillar({ decisions = [], loading = false, onRefresh, onAskPathcom }) {
  const [filter, setFilter] = useState('all');
  const visible = useMemo(() => decisions.filter((d) => matchesFilter(d, filter)), [decisions, filter]);
  const pending = decisions.filter((d) => d.status === 'pending_confirmation').length;
  const high = decisions.filter((d) => ['alto', 'critico'].includes(d.risk_level)).length;

  return (
    <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Bitácora de decisiones y riesgos ({decisions.length})</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Cada cambio del software pedido a Pathcom queda con su riesgo, impacto, mitigaciones y desenlace. {pending} pendiente(s) de
            confirmación · {high} de riesgo alto o crítico.
          </p>
        </div>
        {onRefresh && (
          <button type="button" onClick={onRefresh} disabled={loading} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-50">
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Actualizar
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold cursor-pointer ${
              filter === f.id ? 'bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)]' : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          {decisions.length === 0
            ? 'Aún no hay decisiones. Pide un cambio a Pathcom o pregunta «¿qué riesgos tiene eliminar el rol X?».'
            : 'No hay decisiones con este filtro.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((d) => (
            <DecisionRow key={d.id} decision={d} onAskPathcom={onAskPathcom} />
          ))}
        </ul>
      )}
    </div>
  );
}
