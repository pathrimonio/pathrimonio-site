import React, { useMemo } from 'react';
import { analyzeActorRoleMapping, splitActorsByKind } from '../../../lib/actors/actorKinds';

function GapCard({ title, icon, items, empty, render, tone = 'amber' }) {
  const toneClass = items.length ? (tone === 'red' ? 'text-red-300' : 'text-amber-300') : 'text-emerald-300';
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-space text-xs text-white font-semibold flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-on-surface-variant">{icon}</span>
          {title}
        </span>
        <span className={`font-mono text-[11px] font-bold ${toneClass}`}>{items.length}</span>
      </div>
      {items.length === 0 ? (
        <span className="text-[11px] text-on-surface-variant">{empty}</span>
      ) : (
        <ul className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
          {items.map((item, i) => (
            <li key={i} className="text-[11px] text-on-surface-variant">
              {render(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ActorRoleMatrix({
  actors = [],
  interfaces = [],
  stories = [],
  canEdit = false,
  onToggleRole,
  onToggleUsesSystem,
  onDeriveRole,
  onOpenCreate
}) {
  const { business, softwareRoles } = useMemo(() => splitActorsByKind(actors), [actors]);
  const mapping = useMemo(() => analyzeActorRoleMapping({ actors, interfaces, stories }), [actors, interfaces, stories]);
  const legacyIds = new Set(mapping.legacyActorsWithAccess.map((a) => a.id));

  if (business.length === 0 && softwareRoles.length === 0) {
    return (
      <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-10 text-center flex flex-col items-center gap-2">
        <span className="material-symbols-outlined text-[32px] text-on-surface-variant">table_chart</span>
        <h3 className="font-space text-sm font-bold text-white">La matriz aparece cuando hay actores y roles</h3>
        <p className="font-jakarta text-xs text-on-surface-variant max-w-md">
          Registra los actores del negocio y los roles de usuario del software; aquí indicarás con qué rol inicia sesión cada actor.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs font-space">
        <span className="px-3 py-1.5 rounded-xl bg-surface-container-low border border-outline-variant text-white">
          <strong>{mapping.mappedPct}%</strong> de los actores que usan el sistema tienen rol
        </span>
        <span className="px-3 py-1.5 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface-variant">
          {mapping.counts.actorsOutsideSystem} actor(es) participan sin iniciar sesión
        </span>
      </div>

      <div className="rounded-2xl border border-outline-variant overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-surface-container-high text-on-surface-variant font-space text-[10px] uppercase tracking-wider">
            <tr>
              <th className="text-left px-3 py-2 min-w-[180px]">Actor del negocio</th>
              <th className="px-2 py-2 text-center">Usa el sistema</th>
              {softwareRoles.map((role) => (
                <th key={role.id} className="px-2 py-2 text-center min-w-[96px]" title={role.description || role.name}>
                  <span className="block text-sky-200 normal-case tracking-normal font-semibold">{role.name}</span>
                  {role.roleKey && <code className="block text-[9px] normal-case text-on-surface-variant">{role.roleKey}</code>}
                </th>
              ))}
              {softwareRoles.length === 0 && (
                <th className="px-3 py-2 text-left normal-case tracking-normal">
                  {onOpenCreate ? (
                    <button type="button" onClick={onOpenCreate} className="text-primary hover:underline cursor-pointer">
                      + Registrar el primer rol de usuario
                    </button>
                  ) : (
                    'Sin roles de usuario'
                  )}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {business.map((actor) => {
              const usesSystem = actor.usesSystem !== false;
              const missing = usesSystem && !(actor.softwareRoleIds || []).length;
              return (
                <tr key={actor.id} className="border-t border-outline-variant">
                  <td className="px-3 py-2">
                    <div className="flex flex-col gap-0.5">
                      <span className={`font-semibold ${missing ? 'text-amber-300' : 'text-white'}`}>{actor.name}</span>
                      {legacyIds.has(actor.id) && canEdit && onDeriveRole && (
                        <button
                          type="button"
                          onClick={() => onDeriveRole(actor)}
                          className="self-start text-[10px] text-primary hover:underline cursor-pointer"
                          title="Este actor tiene permisos de acceso registrados: se crea un rol del software con ellos y se vincula"
                        >
                          Crear rol del software con sus permisos
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={usesSystem}
                      disabled={!canEdit}
                      onChange={() => onToggleUsesSystem?.(actor)}
                      aria-label={`${actor.name} usa el sistema`}
                      className="rounded border-outline-variant text-primary focus:ring-0 disabled:opacity-50"
                    />
                  </td>
                  {softwareRoles.map((role) => {
                    const checked = (actor.softwareRoleIds || []).includes(role.id);
                    return (
                      <td key={role.id} className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canEdit || !usesSystem}
                          onChange={() => onToggleRole?.(actor, role.id)}
                          aria-label={`${actor.name} usa el rol ${role.name}`}
                          className="rounded border-outline-variant text-sky-500 focus:ring-0 disabled:opacity-30"
                        />
                      </td>
                    );
                  })}
                  {softwareRoles.length === 0 && <td />}
                </tr>
              );
            })}
            {business.length === 0 && (
              <tr>
                <td colSpan={softwareRoles.length + 2} className="px-3 py-6 text-center text-on-surface-variant">
                  Registra los actores del negocio para mapearlos a estos roles.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        <GapCard
          title="Actores que usan el sistema sin rol"
          icon="person_alert"
          items={mapping.actorsWithoutRole}
          empty="Cada actor que inicia sesión tiene su rol."
          render={(a) => a.name}
        />
        <GapCard
          title="Roles que ningún actor usa"
          icon="no_accounts"
          items={mapping.rolesWithoutActor}
          empty="Todos los roles representan a algún actor."
          render={(r) => r.name}
        />
        <GapCard
          title="Roles sin pantallas asignadas"
          icon="web_asset_off"
          items={mapping.rolesWithoutScreens}
          empty="Cada rol tiene al menos una interfaz."
          render={(r) => r.name}
        />
        <GapCard
          title="Pantallas asignadas a un actor, no a un rol"
          icon="swap_horiz"
          items={mapping.screensWithBusinessActor}
          empty="Las interfaces se asignan a roles del software."
          render={(s) => `${s.title || s.interfaceId} → «${s.roleName}»`}
        />
        <GapCard
          title="Vínculos a roles eliminados"
          icon="link_off"
          tone="red"
          items={mapping.brokenLinks}
          empty="Sin vínculos rotos."
          render={(l) => `${l.actorName} → ${l.roleId}`}
        />
      </div>
    </div>
  );
}
