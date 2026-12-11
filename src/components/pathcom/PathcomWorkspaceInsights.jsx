import React, { useState } from 'react';
import { UserCircle2, UserPlus, Users, Layers, Eye, Database, BarChart3, CheckCircle2, Copy } from 'lucide-react';

const PANEL = 'p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3';
const ITEM = 'p-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)]';

function PanelHeader({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
          <Icon size={15} className="text-[var(--accent-text)]" />
          <span>{title}</span>
        </h3>
        {subtitle && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyOk({ children }) {
  return (
    <div className="p-3 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
      <CheckCircle2 size={14} />
      <span>{children}</span>
    </div>
  );
}

export function ViewerWorkspaceCard({ workspace, onNavigatePortalTab }) {
  if (!workspace) return null;
  const roleLabel = workspace.assignedActors.map((a) => a.name).join(', ') || workspace.projectRole;

  return (
    <div className="p-5 rounded-[12px] border border-[var(--accent-border)] bg-[var(--bg-surface)] flex flex-col gap-4">
      <PanelHeader
        icon={UserCircle2}
        title={`Tu espacio de trabajo · ${workspace.name}`}
        subtitle={
          roleLabel
            ? `Rol en el proyecto: ${roleLabel}`
            : 'Aún no tienes un rol asignado en este proyecto: pide que te asignen uno en Actores & Roles.'
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Stat label="Vistas a tu cargo" value={workspace.interfaces.length} />
        <Stat label="Historias pendientes" value={workspace.pendingStoriesCount} hint={`de ${workspace.storiesTotal}`} />
        <Stat label="Datos que ves" value={workspace.visibleFieldsCount} hint="campos en tus vistas" />
        <Stat
          label="Datos que no ves"
          value={workspace.hiddenRelevantFields.length}
          hint="relevantes para tu rol"
          warn={workspace.hiddenRelevantFields.length > 0}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className={ITEM}>
          <p className="text-[11px] font-mono font-semibold text-[var(--text-secondary)] mb-1.5">Próximas historias</p>
          {workspace.pendingStories.length === 0 ? (
            <p className="text-[11px] text-[var(--text-muted)]">Sin historias pendientes para tu rol.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {workspace.pendingStories.map((st) => (
                <li key={st.id} className="text-[11px] text-[var(--text-primary)] truncate">
                  <span className="font-mono text-[var(--text-muted)]">{st.id}</span> {st.action || 'Sin acción descrita'}
                  {st.status && <span className="text-[var(--text-muted)]"> · {st.status}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={ITEM}>
          <p className="text-[11px] font-mono font-semibold text-[var(--text-secondary)] mb-1.5">
            Datos registrados que tu rol debería ver
          </p>
          {workspace.hiddenRelevantFields.length === 0 ? (
            <p className="text-[11px] text-[var(--text-muted)]">Tus vistas ya muestran los datos importantes de tus áreas.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {workspace.hiddenRelevantFields.map((f) => (
                <li key={f.id} className="text-[11px] text-[var(--text-primary)] truncate">
                  <code className="font-mono">{f.tableName}.{f.attribute}</code>
                  {f.suggestedInterface && (
                    <span className="text-[var(--text-muted)]"> → {f.suggestedInterface.title}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {workspace.hiddenRelevantFields.length > 0 && onNavigatePortalTab && (
            <button
              type="button"
              onClick={() => onNavigatePortalTab('interfaces')}
              className="mt-2 text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Agregar a tus interfaces →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hint, warn = false }) {
  return (
    <div className={ITEM}>
      <span className="text-[11px] font-mono text-[var(--text-muted)] block">{label}</span>
      <span className={`text-xl font-bold font-mono tabular-nums ${warn ? 'text-amber-400' : 'text-[var(--text-primary)]'}`}>
        {value}
      </span>
      {hint && <span className="text-[11px] text-[var(--text-secondary)] block">{hint}</span>}
    </div>
  );
}

export function TeamStaffingPanel({ staffing, teamMembers = [], onAssignMember, onNavigatePortalTab }) {
  const [pickByActor, setPickByActor] = useState({});
  const [busyId, setBusyId] = useState(null);
  if (!staffing) return null;

  const assign = async (actorId, member) => {
    if (!member) return;
    setBusyId(actorId);
    try {
      await onAssignMember({ actorId, member });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={PANEL}>
      <PanelHeader
        icon={Users}
        title={`Equipo ↔ Roles (${staffing.staffedRolesPct}% con responsable)`}
        subtitle={
          staffing.hasTeamData
            ? `${staffing.teamSize} miembro(s) en el proyecto · ${staffing.staffedRolesCount} de ${staffing.activeRolesCount} roles con persona asignada.`
            : 'Este proyecto aún no tiene miembros registrados; invítalos para asignarles roles.'
        }
        action={
          onNavigatePortalTab && (
            <button
              type="button"
              onClick={() => onNavigatePortalTab('actors')}
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Abrir Actores & Roles →
            </button>
          )
        }
      />

      {staffing.unstaffedActors.length === 0 && staffing.staleAssignments.length === 0 && staffing.membersWithoutRole.length === 0 ? (
        <EmptyOk>Cada rol tiene responsable y cada miembro del equipo tiene un rol.</EmptyOk>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-mono font-semibold text-[var(--text-secondary)]">
              Roles sin responsable ({staffing.unstaffedActors.length})
            </p>
            {staffing.unstaffedActors.slice(0, 8).map((a) => {
              const picked = pickByActor[a.id] ?? a.suggestedMember?.email ?? '';
              const member = teamMembers.find((m) => m.email === picked);
              return (
                <div key={a.id} className={`${ITEM} flex flex-col gap-1.5`}>
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">{a.name}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {a.interfaceCount} vista(s) · {a.storyCount} historia(s)
                    {a.suggestedMember ? ` · sugerido: ${a.suggestedMember.name}` : ''}
                  </span>
                  {onAssignMember && teamMembers.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Asignar responsable a ${a.name}`}
                        value={picked}
                        onChange={(e) => setPickByActor((prev) => ({ ...prev, [a.id]: e.target.value }))}
                        className="flex-1 min-w-0 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                      >
                        <option value="">Elegir miembro…</option>
                        {teamMembers.map((m) => (
                          <option key={`${m.id}-${m.email}`} value={m.email}>
                            {m.name || m.email}{m.projectRole ? ` (${m.projectRole})` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!member || busyId === a.id}
                        onClick={() => assign(a.id, member)}
                        className="btn-accent inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <UserPlus size={12} />
                        <span>{busyId === a.id ? '...' : 'Asignar'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-mono font-semibold text-[var(--text-secondary)]">
              Asignados a personas fuera del equipo ({staffing.staleAssignments.length})
            </p>
            {staffing.staleAssignments.length === 0 ? (
              <p className="text-[11px] text-[var(--text-muted)]">Todas las asignaciones apuntan a miembros actuales.</p>
            ) : (
              staffing.staleAssignments.slice(0, 8).map((a) => (
                <div key={a.id} className={`${ITEM} border-amber-500/35`}>
                  <span className="text-xs font-bold text-[var(--text-primary)] block truncate">{a.name}</span>
                  <span className="text-[10px] text-[var(--text-muted)] block truncate">
                    {a.assignedWorkerName || a.assignedWorker} no es miembro del proyecto
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-mono font-semibold text-[var(--text-secondary)]">
              Miembros sin rol operativo ({staffing.membersWithoutRole.length})
            </p>
            {staffing.membersWithoutRole.length === 0 ? (
              <p className="text-[11px] text-[var(--text-muted)]">Todos los miembros tienen un rol asignado.</p>
            ) : (
              staffing.membersWithoutRole.slice(0, 8).map((m) => (
                <div key={`${m.id}-${m.email}`} className={ITEM}>
                  <span className="text-xs font-bold text-[var(--text-primary)] block truncate">{m.name}</span>
                  <span className="text-[10px] text-[var(--text-muted)] block truncate">
                    {m.projectRole ? `Acceso: ${m.projectRole}` : m.email} · sin ficha de actor asignada
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ConsolidationGroupsPanel({ groups = [] }) {
  return (
    <div className={PANEL}>
      <PanelHeader
        icon={Layers}
        title={`Grupos de vistas consolidables (${groups.length})`}
        subtitle="Vistas que se solapan entre sí agrupadas en un solo plan: menos pantallas que mantener por rol."
      />
      {groups.length === 0 ? (
        <EmptyOk>No hay vistas que convenga fusionar.</EmptyOk>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {groups.slice(0, 8).map((g) => (
            <div key={g.id} className={`${ITEM} flex flex-col gap-1.5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">{g.size} vistas · {g.avgSimilarityPct}% similitud</span>
                {g.sharedRoles.length > 0 && (
                  <span className="text-[10px] font-mono text-[var(--text-muted)] truncate">{g.sharedRoles.join(', ')}</span>
                )}
              </div>
              <ul className="flex flex-col gap-0.5">
                {g.views.map((v) => (
                  <li key={v.id} className="text-[11px] text-[var(--text-secondary)] truncate">
                    {String(v.id) === String(g.anchorView.id) ? '★ ' : '• '}
                    {v.title} <span className="text-[var(--text-muted)]">({v.module})</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-[var(--accent-text)]">{g.recommendation}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RoleDataExposurePanel({ exposure = [] }) {
  return (
    <div className={PANEL}>
      <PanelHeader
        icon={Eye}
        title="Datos visibles por rol"
        subtitle="Cuántos campos registrados recibe cada rol a través de sus vistas. Un rol con vistas pero sin datos vinculados no puede trabajar con información real."
      />
      {exposure.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">Asigna roles a tus interfaces para medir qué datos ve cada uno.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-left text-[var(--text-muted)] font-mono">
                <th className="py-1.5 pr-3 font-semibold">Rol</th>
                <th className="py-1.5 pr-3 font-semibold text-right">Vistas</th>
                <th className="py-1.5 pr-3 font-semibold text-right">Tablas</th>
                <th className="py-1.5 font-semibold text-right">Campos</th>
              </tr>
            </thead>
            <tbody>
              {exposure.slice(0, 15).map((r) => (
                <tr key={`${r.projectId}-${r.roleName}`} className="border-t border-[var(--border-subtle)]">
                  <td className="py-1.5 pr-3 text-[var(--text-primary)] font-semibold">{r.roleName}</td>
                  <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{r.interfaceCount}</td>
                  <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{r.tablesCount}</td>
                  <td className={`py-1.5 text-right font-mono tabular-nums ${r.fieldsCount === 0 ? 'text-red-400 font-bold' : ''}`}>
                    {r.fieldsCount === 0 ? 'Sin datos' : r.fieldsCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function RedundantTablesPanel({ findings = [], analyticalCount = 0, onDeprecate }) {
  const [busyId, setBusyId] = useState(null);
  const run = async (finding) => {
    setBusyId(finding.id);
    try {
      await onDeprecate(finding);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={PANEL}>
      <PanelHeader
        icon={Database}
        title={`Tablas redundantes (${findings.length})`}
        subtitle={`Copias, mismo nombre en otro esquema, singular/plural o columnas casi idénticas. Retirar una tabla la marca como "Obsoleto": no se borra.${analyticalCount ? ` ${analyticalCount} tabla(s) del esquema analítico (bi/dim/fact) se excluyen a propósito.` : ''}`}
      />
      {findings.length === 0 ? (
        <EmptyOk>No se detectaron tablas redundantes en el modelo operativo.</EmptyOk>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {findings.slice(0, 12).map((f) => {
            const canRetire = f.safeToDeprecate || f.autoMigratable;
            return (
              <div key={f.id} className={`${ITEM} flex flex-col gap-1.5 ${canRetire ? '' : 'border-amber-500/35'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    <code className="font-mono">{f.redundant.tableName}</code>
                    <span className="text-[var(--text-muted)] font-normal"> → </span>
                    <code className="font-mono">{f.canonical.tableName}</code>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">confianza {f.confidence}</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">{f.reason}</p>
                <p className="text-[11px] text-[var(--accent-text)]">
                  {f.autoMigratable
                    ? `Se repuntarán ${f.fkRepoints.length} FK hacia ${f.canonical.tableName} y se retirará ${f.redundant.tableName}.`
                    : f.recommendation}
                </p>
                {onDeprecate && canRetire && (
                  <button
                    type="button"
                    disabled={busyId === f.id}
                    onClick={() => run(f)}
                    className="btn-accent self-start inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <span>{busyId === f.id ? 'Retirando...' : f.autoMigratable ? 'Repuntar FKs y retirar' : 'Marcar obsoleta'}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SuggestedIndexesPanel({ indexes = [], onNotify }) {
  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(indexes.map((i) => i.sql).join('\n'));
      onNotify?.('SQL de índices copiado al portapapeles.');
    } catch (_) {
      onNotify?.('No se pudo copiar el SQL.');
    }
  };

  return (
    <div className={PANEL}>
      <PanelHeader
        icon={Database}
        title={`Índices sugeridos (${indexes.length})`}
        subtitle="Columnas de relación y de filtro que sostienen los JOINs y los KPIs; indexarlas evita reportes lentos al crecer los datos."
        action={
          indexes.length > 0 && (
            <button
              type="button"
              onClick={copyAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              <Copy size={12} />
              <span>Copiar SQL</span>
            </button>
          )
        }
      />
      {indexes.length === 0 ? (
        <EmptyOk>No hay columnas de relación o filtro pendientes de indexar.</EmptyOk>
      ) : (
        <div className="flex flex-col gap-1">
          {indexes.slice(0, 12).map((i) => (
            <div key={i.id} className="flex flex-wrap items-baseline justify-between gap-2 text-[11px]">
              <code className="font-mono text-[var(--text-primary)] truncate">{i.sql}</code>
              <span className="text-[var(--text-muted)]">{i.reason}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RoleDashboardGapsPanel({ gaps = [], onNavigatePortalTab }) {
  if (gaps.length === 0) return null;
  return (
    <div className={PANEL}>
      <PanelHeader
        icon={BarChart3}
        title={`Roles de decisión sin panel de indicadores (${gaps.length})`}
        subtitle="Quien dirige o controla necesita ver KPIs sin entrar a cada pantalla operativa."
        action={
          onNavigatePortalTab && (
            <button
              type="button"
              onClick={() => onNavigatePortalTab('interfaces')}
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Crear vista de panel →
            </button>
          )
        }
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {gaps.slice(0, 6).map((g) => (
          <div key={g.actorId} className={ITEM}>
            <span className="text-xs font-bold text-[var(--text-primary)] block">{g.roleName}</span>
            {g.suggestedKpis.length > 0 ? (
              <ul className="mt-1 flex flex-col gap-0.5">
                {g.suggestedKpis.map((k) => (
                  <li key={k} className="text-[11px] text-[var(--text-secondary)] truncate">• {k}</li>
                ))}
              </ul>
            ) : (
              <span className="text-[11px] text-[var(--text-muted)]">
                Registra tablas con estados, montos o fechas para proponer KPIs.
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
