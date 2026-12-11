import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ConsolidationGroupsPanel } from '../PathcomWorkspaceInsights';
import { SEVERITY_BADGE } from './intelligenceUi';

export default function ViewsPillar({
  viewRedundancies,
  onAskPathcom,
  onNavigatePortalTab
}) {
  return (
        <div className="flex flex-col gap-5">
          <ConsolidationGroupsPanel groups={viewRedundancies.consolidationGroups || []} />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Vistas / Interfaces con Redundancia Detectada ({viewRedundancies.redundantPairs.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Detecta pantallas que repiten tablas de datos, objetivos o flujos para el mismo rol dentro de un proyecto.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('interfaces')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Abrir Interfaces de Software →
                </button>
              )}
            </div>

            {viewRedundancies.redundantPairs.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>No se detectaron pares de pantallas redundantes en este proyecto.</span>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {viewRedundancies.redundantPairs.slice(0, 12).map((pair) => (
                  <div
                    key={pair.id}
                    className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col gap-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${
                            SEVERITY_BADGE[pair.severity] || SEVERITY_BADGE.media
                          }`}
                        >
                          {pair.similarityPct}% similitud · {pair.severity}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          Proyecto: {pair.projectId}
                        </span>
                      </div>

                      {onAskPathcom && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskPathcom(
                              `Analiza cómo unificar las vistas "${pair.viewA.title}" (${pair.viewA.id}) y "${pair.viewB.title}" (${pair.viewB.id}) del proyecto ${pair.projectId}`
                            )
                          }
                          className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                        >
                          Proponer consolidación con Pathcom →
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {pair.viewA.number} · {pair.viewA.module}
                        </span>
                        <p className="font-bold text-[var(--text-primary)]">{pair.viewA.title}</p>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Roles: {pair.viewA.roles.join(', ') || 'Sin roles'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {pair.viewB.number} · {pair.viewB.module}
                        </span>
                        <p className="font-bold text-[var(--text-primary)]">{pair.viewB.title}</p>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Roles: {pair.viewB.roles.join(', ') || 'Sin roles'}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">Recomendación:</strong> {pair.recommendation}
                    </p>

                    {pair.sharedFields.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {pair.sharedFields.map((f) => (
                          <span
                            key={f}
                            className="px-2 py-0.5 rounded bg-[var(--bg-subtle)] font-mono text-[10px] text-[var(--text-secondary)]"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {(viewRedundancies.viewsWithoutRoles.length > 0 || viewRedundancies.viewsWithoutObjective.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Vistas sin roles asignados ({viewRedundancies.viewsWithoutRoles.length})
                </h4>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {viewRedundancies.viewsWithoutRoles.slice(0, 8).map((v) => (
                    <li key={v.id} className="truncate">• {v.title} ({v.projectId})</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Vistas sin objetivo definido ({viewRedundancies.viewsWithoutObjective.length})
                </h4>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {viewRedundancies.viewsWithoutObjective.slice(0, 8).map((v) => (
                    <li key={v.id} className="truncate">• {v.title} ({v.projectId})</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      
  );
}
