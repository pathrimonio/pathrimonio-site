import React from 'react';
import { CheckCircle2, AlertTriangle, Wrench } from 'lucide-react';
import { SuggestedIndexesPanel, RedundantTablesPanel } from '../PathcomWorkspaceInsights';

export default function DataModelPillar({
  dataModelHealth,
  busyActionId,
  runAction,
  isStaff,
  onNavigatePortalTab,
  onApplyDataModelFix,
  onDeprecateRedundantTable,
  onNotify
}) {
  return (
        <div className="flex flex-col gap-5">
          <RedundantTablesPanel
            findings={dataModelHealth.redundantTables || []}
            analyticalCount={dataModelHealth.analyticalTablesCount || 0}
            onDeprecate={onDeprecateRedundantTable ? (f) => runAction(f.id, () => onDeprecateRedundantTable(f)) : null}
          />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Claves Foráneas Inferidas sin Relación Explícita ({dataModelHealth.inferredMissingForeignKeys.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Columnas <code className="font-mono">*_id</code> que coinciden con tablas del mismo proyecto pero no aparecen conectadas en la pizarra relacional.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('dataModel')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Abrir Pizarra Relacional →
                </button>
              )}
            </div>

            {dataModelHealth.inferredMissingForeignKeys.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>Todas las columnas *_id detectables ya tienen relación FK explícita.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dataModelHealth.inferredMissingForeignKeys.slice(0, 12).map((fk) => (
                  <div
                    key={fk.id}
                    className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <code className="text-xs font-mono font-bold text-[var(--text-primary)] block truncate">
                        {fk.tableName}.{fk.attribute}
                      </code>
                      <span className="text-[11px] font-mono text-cyan-400">
                        → {fk.suggestedForeignKey}
                      </span>
                    </div>

                    {isStaff && onApplyDataModelFix && (
                      <button
                        type="button"
                        disabled={busyActionId === fk.id}
                        onClick={() =>
                          runAction(fk.id, () =>
                            onApplyDataModelFix({
                              dataModelId: fk.dataModelId,
                              attribute: fk.attribute,
                              fixType: 'set_foreign_key',
                              foreignKey: fk.suggestedForeignKey
                            })
                          )
                        }
                        className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Wrench size={12} />
                        <span>{busyActionId === fk.id ? 'Aplicando...' : 'Vincular FK'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2 flex items-center gap-1.5">
                <AlertTriangle size={13} className="text-amber-400" />
                <span>Tablas sin Clave Primaria ({dataModelHealth.tablesWithoutPrimaryKey.length})</span>
              </h4>
              {dataModelHealth.tablesWithoutPrimaryKey.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Todas las tablas definen PK.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dataModelHealth.tablesWithoutPrimaryKey.slice(0, 6).map((t) => (
                    <li key={t.dataModelId} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[var(--text-primary)] truncate">{t.tableName}</span>
                      {isStaff && onApplyDataModelFix && t.suggestedPkAttribute && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(`pk-${t.dataModelId}`, () =>
                              onApplyDataModelFix({
                                dataModelId: t.dataModelId,
                                attribute: t.suggestedPkAttribute,
                                fixType: 'set_primary_key'
                              })
                            )
                          }
                          className="text-[10px] font-bold text-[var(--accent-text)] hover:underline cursor-pointer shrink-0"
                        >
                          Marcar {t.suggestedPkAttribute} PK
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                Tablas aisladas ({dataModelHealth.isolatedTables.length})
              </h4>
              {dataModelHealth.isolatedTables.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Todas las tablas participan en relaciones o UI.</p>
              ) : (
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {dataModelHealth.isolatedTables.slice(0, 8).map((t) => (
                    <li key={t.dataModelId} className="truncate font-mono">
                      • {t.tableName} ({t.projectId})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                Higiene & Normalización ({dataModelHealth.missingAuditColumns.length} sin fechas)
              </h4>
              <p className="text-[11px] text-[var(--text-secondary)] mb-2">
                Tablas sin columnas de auditoría <code className="font-mono">created_at/updated_at</code> o con atributos repetidos.
              </p>
              {dataModelHealth.repeatedColumnsCandidates.slice(0, 4).map((c, idx) => (
                <div key={idx} className="text-[11px] text-[var(--text-muted)] truncate">
                  • Columna <code className="font-mono text-[var(--text-primary)]">{c.column}</code> repetida en {c.tableCount} tablas
                </div>
              ))}
            </div>
          </div>
          <SuggestedIndexesPanel indexes={dataModelHealth.suggestedIndexes || []} onNotify={onNotify} />
        </div>
      
  );
}
