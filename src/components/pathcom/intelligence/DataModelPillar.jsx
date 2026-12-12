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

          <div className="p-5 rounded-lg border border-rule bg-card flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Claves Foráneas Inferidas sin Relación Explícita ({dataModelHealth.inferredMissingForeignKeys.length})
                </h3>
                <p className="text-xs text-ink-2">
                  Columnas <code className="font-mono">*_id</code> que coinciden con tablas del mismo proyecto pero no aparecen conectadas en la pizarra relacional.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('dataModel')}
                  className="text-xs font-semibold text-amber-text hover:underline cursor-pointer"
                >
                  Abrir Pizarra Relacional →
                </button>
              )}
            </div>

            {dataModelHealth.inferredMissingForeignKeys.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-ok/10 border border-ok/30 text-xs text-ok flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>Todas las columnas *_id detectables ya tienen relación FK explícita.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dataModelHealth.inferredMissingForeignKeys.slice(0, 12).map((fk) => (
                  <div
                    key={fk.id}
                    className="p-3.5 rounded-lg border border-rule bg-ground flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <code className="text-xs font-mono font-bold text-ink block truncate">
                        {fk.tableName}.{fk.attribute}
                      </code>
                      <span className="text-xs font-mono text-info">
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
                        className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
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
            <div className="p-4 rounded-lg border border-rule bg-card">
              <h4 className="text-xs font-bold text-ink mb-2 flex items-center gap-1.5">
                <AlertTriangle size={13} className="text-warn" />
                <span>Tablas sin Clave Primaria ({dataModelHealth.tablesWithoutPrimaryKey.length})</span>
              </h4>
              {dataModelHealth.tablesWithoutPrimaryKey.length === 0 ? (
                <p className="text-xs text-muted">Todas las tablas definen PK.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dataModelHealth.tablesWithoutPrimaryKey.slice(0, 6).map((t) => (
                    <li key={t.dataModelId} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-ink truncate">{t.tableName}</span>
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
                          className="text-xs font-bold text-amber-text hover:underline cursor-pointer shrink-0"
                        >
                          Marcar {t.suggestedPkAttribute} PK
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-4 rounded-lg border border-rule bg-card">
              <h4 className="text-xs font-bold text-ink mb-2">
                Tablas aisladas ({dataModelHealth.isolatedTables.length})
              </h4>
              {dataModelHealth.isolatedTables.length === 0 ? (
                <p className="text-xs text-muted">Todas las tablas participan en relaciones o UI.</p>
              ) : (
                <ul className="space-y-1 text-xs text-ink-2">
                  {dataModelHealth.isolatedTables.slice(0, 8).map((t) => (
                    <li key={t.dataModelId} className="truncate font-mono">
                      • {t.tableName} ({t.projectId})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-4 rounded-lg border border-rule bg-card">
              <h4 className="text-xs font-bold text-ink mb-2">
                Higiene & Normalización ({dataModelHealth.missingAuditColumns.length} sin fechas)
              </h4>
              <p className="text-xs text-ink-2 mb-2">
                Tablas sin columnas de auditoría <code className="font-mono">created_at/updated_at</code> o con atributos repetidos.
              </p>
              {dataModelHealth.repeatedColumnsCandidates.slice(0, 4).map((c, idx) => (
                <div key={idx} className="text-xs text-muted truncate">
                  • Columna <code className="font-mono text-ink">{c.column}</code> repetida en {c.tableCount} tablas
                </div>
              ))}
            </div>
          </div>
          <SuggestedIndexesPanel indexes={dataModelHealth.suggestedIndexes || []} onNotify={onNotify} />
        </div>
      
  );
}
