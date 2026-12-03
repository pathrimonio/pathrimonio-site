import React from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { TeamStaffingPanel } from '../PathcomWorkspaceInsights';

export default function RolesPillar({
  rolesGovernance,
  busyActionId,
  runAction,
  teamMembers,
  onNavigatePortalTab,
  onRegisterMissingActor,
  onAssignMember
}) {
  return (
        <div className="flex flex-col gap-5">
          <TeamStaffingPanel
            staffing={rolesGovernance.teamStaffing}
            teamMembers={teamMembers}
            onAssignMember={onAssignMember}
            onNavigatePortalTab={onNavigatePortalTab}
          />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Roles referenciados en Interfaces/Historias sin ficha en Actores ({rolesGovernance.ghostRoles.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Formaliza cada rol para definir su nivel de acceso, áreas del sistema y responsable asignado.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('actors')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Abrir Actores & Roles →
                </button>
              )}
            </div>

            {rolesGovernance.ghostRoles.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>No hay roles huérfanos sin ficha formal.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {rolesGovernance.ghostRoles.map((g) => (
                  <div
                    key={g.key}
                    className="p-3.5 rounded-[10px] border border-amber-500/35 bg-[var(--bg-page)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {g.roleName}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {g.usedInInterfaces.length} interfaz(es) · {g.usedInStories.length} historia(s) · Proyecto: {g.projectId}
                      </p>
                      {g.suggestedActor.systemAreas.length > 0 && (
                        <p className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5 truncate">
                          Áreas: {g.suggestedActor.systemAreas.join(', ')}
                        </p>
                      )}
                    </div>
                    {onRegisterMissingActor && (
                      <button
                        type="button"
                        disabled={busyActionId === g.key}
                        onClick={() => runAction(g.key, () => onRegisterMissingActor(g))}
                        className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Plus size={12} />
                        <span>{busyActionId === g.key ? 'Creando...' : 'Crear ficha'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {(rolesGovernance.overlappingRoles.length > 0 || rolesGovernance.orphanActors.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Actores sin vistas ni historias ({rolesGovernance.orphanActors.length})
                </h4>
                {rolesGovernance.orphanActors.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Todos los actores participan en al menos 1 flujo.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {rolesGovernance.orphanActors.slice(0, 8).map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">{a.name}</span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">{a.projectId}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Posible solapamiento de roles ({rolesGovernance.overlappingRoles.length})
                </h4>
                {rolesGovernance.overlappingRoles.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Sin solapamientos detectados.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {rolesGovernance.overlappingRoles.slice(0, 6).map((ov, i) => (
                      <li key={i} className="p-2 rounded bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {ov.actorA.name} ↔ {ov.actorB.name}
                        </span>
                        <span className="block text-[11px] text-[var(--text-secondary)]">{ov.reason}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">
              Matriz de Cobertura de Actores ({rolesGovernance.actors.length})
            </h3>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Rol / Actor</th>
                  <th className="py-2 px-3">Proyecto</th>
                  <th className="py-2 px-3">Permiso</th>
                  <th className="py-2 px-3 text-center">Vistas</th>
                  <th className="py-2 px-3 text-center">HUs</th>
                  <th className="py-2 pl-3">Áreas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rolesGovernance.actors.slice(0, 20).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3 font-semibold text-[var(--text-primary)]">{a.name}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-muted)]">{a.projectId}</td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">{a.permissionLevel || 'Sin definir'}</td>
                    <td className="py-2.5 px-3 text-center font-mono">{a.interfaceCount}</td>
                    <td className="py-2.5 px-3 text-center font-mono">{a.storyCount}</td>
                    <td className="py-2.5 pl-3 text-[11px] text-[var(--text-muted)]">
                      {a.systemAreas.slice(0, 3).join(', ') || 'Sin áreas'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      
  );
}
