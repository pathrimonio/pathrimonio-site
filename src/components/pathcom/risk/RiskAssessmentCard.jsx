import React from 'react';
import { ShieldAlert, ShieldCheck, RotateCcw, Ban } from 'lucide-react';
import { IMPACT_NOUNS } from '../../../lib/pathcom/risk/changeRisk';

export const RISK_TONES = {
  bajo: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300',
  medio: 'bg-amber-500/10 border-amber-500/40 text-amber-300',
  alto: 'bg-orange-500/10 border-orange-500/50 text-orange-300',
  critico: 'bg-red-500/10 border-red-500/50 text-red-300'
};

const LEVEL_LABELS = { bajo: 'Bajo', medio: 'Medio', alto: 'Alto', critico: 'Crítico' };


export function RiskLevelBadge({ level, score = null }) {
  const Icon = level === 'bajo' ? ShieldCheck : ShieldAlert;
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${RISK_TONES[level] || RISK_TONES.medio}`}>
      <Icon size={11} />
      Riesgo {LEVEL_LABELS[level] || level}
      {score !== null && score !== undefined ? ` · ${score}` : ''}
    </span>
  );
}

/** Riesgos e impacto de un cambio: lo usan el chat, el diálogo de confirmación y la bitácora. */
export default function RiskAssessmentCard({ assessment, maxRisks = 6, showHeader = true }) {
  if (!assessment) return null;
  const level = assessment.level || assessment.risk_level;
  const score = assessment.score ?? assessment.risk_score;
  const risks = assessment.risks || [];
  const impact = assessment.impact || {};
  const impactParts = IMPACT_NOUNS.map(([key, one, many]) => [(impact[key] || []).length, one, many]).filter(([n]) => n > 0);

  return (
    <div className="flex flex-col gap-2 text-[11px]">
      {showHeader && (
        <div className="flex flex-wrap items-center gap-1.5">
          <RiskLevelBadge level={level} score={score} />
          {assessment.reversible === false ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-red-300">
              <Ban size={11} /> No reversible
            </span>
          ) : assessment.reversible ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
              <RotateCcw size={11} /> Reversible
            </span>
          ) : null}
          <span className="text-[10px] text-[var(--text-muted)]">
            {impactParts.length ? `Impacta ${impactParts.map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(' · ')}` : 'Sin dependencias detectadas'}
          </span>
        </div>
      )}
      <ul className="flex flex-col gap-1.5">
        {risks.slice(0, maxRisks).map((risk) => (
          <li key={risk.id || risk.title} className={`p-2 rounded-[8px] border ${RISK_TONES[risk.severity] || RISK_TONES.medio}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text-primary)]">{risk.title}</span>
              <span className="font-mono text-[9px] uppercase opacity-80 shrink-0">{risk.categoryLabel || risk.category}</span>
            </div>
            {risk.detail && <p className="text-[var(--text-secondary)] mt-0.5">{risk.detail}</p>}
            {risk.mitigation && <p className="text-[var(--text-primary)] mt-0.5">Mitigación: {risk.mitigation}</p>}
          </li>
        ))}
      </ul>
      {risks.length > maxRisks && <span className="text-[10px] text-[var(--text-muted)]">+{risks.length - maxRisks} riesgo(s) más</span>}
    </div>
  );
}
