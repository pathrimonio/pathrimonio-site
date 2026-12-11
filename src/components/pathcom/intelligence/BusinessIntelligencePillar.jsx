import React from 'react';
import { ArrowRight, CheckCircle2, TrendingUp } from 'lucide-react';
import { ViewerWorkspaceCard, RoleDashboardGapsPanel } from '../PathcomWorkspaceInsights';
import { SEVERITY_BADGE } from './intelligenceUi';

export default function BusinessIntelligencePillar({
  businessIntelligence,
  priorityActions,
  report,
  setActivePillar,
  onNavigatePortalTab
}) {
  return (
        <div className="flex flex-col gap-6">
          <ViewerWorkspaceCard workspace={report.viewerWorkspace} onNavigatePortalTab={onNavigatePortalTab} />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <TrendingUp size={15} className="text-[var(--accent-text)]" />
                <span>Prioridades de Alto Impacto ({priorityActions.length})</span>
              </h3>
            </div>

            {priorityActions.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={15} />
                <span>Sin alertas críticas abiertas en este alcance. Tu arquitectura SDD está equilibrada.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {priorityActions.map((act) => (
                  <div
                    key={act.id}
                    className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${
                            SEVERITY_BADGE[act.severity] || SEVERITY_BADGE.media
                          }`}
                        >
                          Prioridad {act.severity}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">{act.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {act.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePillar(act.targetTab)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline self-start cursor-pointer"
                    >
                      <span>Revisar hallazgos</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Equipo y roles</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.staffedRolesPct}%
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                roles con responsable · {businessIntelligence.kpis.teamSize} miembro(s)
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Historias completadas</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.storiesCompletionPct}%
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                {businessIntelligence.kpis.storiesCompleted} de {businessIntelligence.kpis.storiesTotal}
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Interfaces aprobadas</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.interfacesApprovalPct}%
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                {businessIntelligence.kpis.interfacesApproved} de {businessIntelligence.kpis.interfacesTotal} · {businessIntelligence.kpis.analyticalInterfacesCount} analíticas
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Automatización Formalia</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.formaliaManualBottlenecks}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                cuellos manuales en {businessIntelligence.kpis.formaliaTotalSteps} pasos ({businessIntelligence.kpis.automationOpportunityPct}%)
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Operación & Comunidad</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.totalMinutesLogged} min
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                {businessIntelligence.kpis.validatedMarketCount} rutas Market · {businessIntelligence.kpis.openBugsCount} bugs abiertos
              </span>
            </div>
          </div>

          <RoleDashboardGapsPanel
            gaps={businessIntelligence.roleDashboardGaps || []}
            onNavigatePortalTab={onNavigatePortalTab}
          />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  KPIs de Inteligencia de Negocios derivables del Modelo de Datos
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Indicadores calculables con tus tablas registradas; verifica cuáles ya se muestran en paneles UI y cuáles conviene agregar.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('interfaces')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Ir a Interfaces →
                </button>
              )}
            </div>

            {businessIntelligence.recommendedBiMetrics.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Registra tablas con estados, fechas o métricas numéricas en Modelado de Datos para generar recomendaciones BI.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {businessIntelligence.recommendedBiMetrics.slice(0, 12).map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          {m.dimensionType}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            m.coveredInUi
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {m.coveredInUi ? 'Visible en UI BI' : 'Sin vista BI dedicada'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{m.kpiTitle}</p>
                      <code className="text-[11px] font-mono text-[var(--text-muted)] block mt-0.5 truncate">
                        {m.formula}
                      </code>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      
  );
}
