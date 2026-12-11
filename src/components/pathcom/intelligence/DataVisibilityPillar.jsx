import React, { useState } from 'react';
import { CheckCircle2, Link2 } from 'lucide-react';
import { RoleDataExposurePanel } from '../PathcomWorkspaceInsights';

export default function DataVisibilityPillar({
  dataVisibility,
  busyActionId,
  runAction,
  interfacesByProject,
  effectiveInterfaces,
  onBindDataToInterface
}) {
  const [dataCatFilter, setDataCatFilter] = useState('todos');
  const [customTargetByFieldId, setCustomTargetByFieldId] = useState({});
  const filteredUnexposed = (dataVisibility.unexposedImportantFields || []).filter(
    (f) => dataCatFilter === 'todos' || f.category === dataCatFilter
  );

  return (
        <div className="flex flex-col gap-5">
          <RoleDataExposurePanel exposure={dataVisibility.roleDataExposure || []} />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Datos Registrados Importantes que no se muestran en Interfaces ({dataVisibility.unexposedCount})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Campos clave de negocio (estados, métricas, fechas SLA, contactos o obligatorios) sin mapeo en <code className="font-mono">interface_data_usage</code>.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['todos', 'estado', 'metrica', 'trazabilidad', 'negocio', 'obligatorio'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDataCatFilter(cat)}
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-mono capitalize cursor-pointer ${
                      dataCatFilter === cat
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)] font-bold'
                        : 'bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredUnexposed.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>Todos los campos relevantes filtrados ya están vinculados a sus interfaces.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredUnexposed.slice(0, 18).map((field) => {
                  const projectIfaces = interfacesByProject.get(String(field.projectId)) || effectiveInterfaces;
                  const targetInterfaceId =
                    customTargetByFieldId[field.id] || field.suggestedInterface?.id || projectIfaces[0]?.id || '';

                  return (
                    <div
                      key={field.id}
                      className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <code className="text-xs font-mono font-bold text-[var(--accent-text)]">
                            {field.tableName}.{field.attribute}
                          </code>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                            {field.dataType}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">
                            {field.category}
                          </span>
                          {field.mentionedInTextOnly && (
                            <span className="font-mono text-[10px] text-sky-400">
                              mencionado en texto pero sin mapear
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {field.importanceReason} · Tabla: {field.tableLabel} ({field.projectId})
                        </p>
                      </div>

                      {onBindDataToInterface && projectIfaces.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            value={targetInterfaceId}
                            onChange={(e) =>
                              setCustomTargetByFieldId((prev) => ({ ...prev, [field.id]: e.target.value }))
                            }
                            className="rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] max-w-[230px]"
                          >
                            {projectIfaces.map((iface) => (
                              <option key={iface.id} value={iface.id}>
                                {iface.title}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={!targetInterfaceId || busyActionId === field.id}
                            onClick={() =>
                              runAction(field.id, () =>
                                onBindDataToInterface({ ...field, targetInterfaceId })
                              )
                            }
                            className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Link2 size={12} />
                            <span>{busyActionId === field.id ? 'Vinculando...' : 'Mostrar en interfaz'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {dataVisibility.interfacesWithoutDataUsage.length > 0 && (
            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                Interfaces sin ningún dato registrado mapeado ({dataVisibility.interfacesWithoutDataUsage.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {dataVisibility.interfacesWithoutDataUsage.slice(0, 9).map((v) => (
                  <div key={v.id} className="p-2.5 rounded bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                    <span className="font-semibold text-[var(--text-primary)] block truncate">{v.title}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {v.module} · {v.projectId}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      
  );
}
