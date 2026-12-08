import React from 'react';
import SectionInfoPopover from './SectionInfoPopover';
import BusinessAreasPopover from './BusinessAreasPopover';
import { ACTOR_KINDS, analyzeActorRoleMapping, splitActorsByKind } from '../../lib/actors/actorKinds';

export const ACTOR_SECTION_TABS = [
  { id: 'business', label: ACTOR_KINDS.business.plural, icon: ACTOR_KINDS.business.icon },
  { id: 'software_role', label: ACTOR_KINDS.software_role.plural, icon: ACTOR_KINDS.software_role.icon },
  { id: 'matrix', label: 'Matriz Actor ↔ Rol', icon: 'table_chart' }
];

export default function ActorsControlsBar({
  actors = [],
  stories = [],
  projectUsers = [],
  interfaces = [],
  onManageUsers,
  activeTab = 'business',
  onTabChange
}) {
  const { business, softwareRoles } = splitActorsByKind(actors);
  const mapping = analyzeActorRoleMapping({ actors, interfaces, stories });
  const mappingGaps = mapping.actorsWithoutRole.length + mapping.rolesWithoutActor.length + mapping.brokenLinks.length;
  const tabCounts = { business: business.length, software_role: softwareRoles.length, matrix: mappingGaps };

  // Unique system areas covered
  const coveredAreas = new Set();
  actors.forEach(a => {
    (a.systemAreas || []).forEach(area => coveredAreas.add(area));
  });
  const totalAreasCovered = coveredAreas.size;

  // Real portal users with access to the active project.
  const collaboratorsCount = projectUsers.length;

  // Stories linked to any actor
  const storiesLinkedCount = stories.filter(s => 
    actors.some(a => a.name.toLowerCase() === (s.role || '').toLowerCase())
  ).length;

  return (
    <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4">
      <div className="w-full flex flex-col gap-y-4">
        
        {/* Top Title & Macro Meta */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-x-3.5 min-w-0">
            <div className="w-10 h-10 rounded bg-primary/10 border border-primary/30 flex items-center justify-center text-primary font-space shrink-0 shadow-sm">
              <span className="material-symbols-outlined text-[22px]">badge</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-x-2 flex-wrap">
                <h1 className="font-space text-base sm:text-lg text-white font-semibold tracking-tight truncate">
                  Actores & Roles
                </h1>
                <SectionInfoPopover
                  title="Actores del negocio y roles de usuario del software"
                  description={
                    <>
                      Los <strong>actores del negocio</strong> son quienes participan en el proceso (vendedor, cliente, proveedor), usen o no el sistema.{' '}
                      Los <strong>roles de usuario del software</strong> son los perfiles de acceso del sistema que se construye (administrador, cajero), con sus permisos y pantallas.{' '}
                      <span>La matriz indica con qué rol inicia sesión cada actor. Ambos aparecen en el <strong>Combobox</strong> de Historias de Usuario.</span>
                    </>
                  }
                />
                <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-primary font-space text-[11px] font-medium tracking-wide">
                  Formalización de Requerimientos
                </span>
              </div>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
            <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant px-3 py-1.5 rounded-xl">
              <span className="material-symbols-outlined text-[18px] text-emerald-400">groups</span>
              <div className="flex flex-col">
                <span className="font-space text-[10px] text-on-surface-variant uppercase tracking-wider">Actores · Roles</span>
                <span className="font-mono text-xs font-bold text-white">
                  {business.length} · {softwareRoles.length}
                </span>
              </div>
            </div>

            <div
              className="flex items-center gap-2 bg-surface-container-low border border-outline-variant px-3 py-1.5 rounded-xl"
              title="Actores que usan el sistema y ya tienen rol de usuario asignado"
            >
              <span className="material-symbols-outlined text-[18px] text-sky-400">link</span>
              <div className="flex flex-col">
                <span className="font-space text-[10px] text-on-surface-variant uppercase tracking-wider">Mapeo</span>
                <span className={`font-mono text-xs font-bold ${mapping.mappedPct < 100 ? 'text-amber-300' : 'text-white'}`}>
                  {mapping.mappedPct}% con rol
                </span>
              </div>
            </div>

            {/* Metric 2: Áreas de negocio cubiertas (con popover detallado) */}
            <BusinessAreasPopover actors={actors} />

            {/* Metric 3: Usuarios del proyecto */}
            <button
              type="button"
              onClick={onManageUsers}
              disabled={!onManageUsers}
              className="flex items-center gap-2 bg-surface-container-low border border-outline-variant px-3 py-1.5 rounded-xl text-left enabled:cursor-pointer enabled:hover:border-primary/50 transition-colors disabled:cursor-default"
              title="Usuarios del portal con acceso real a este proyecto"
            >
              <span className="material-symbols-outlined text-[18px] text-tertiary">group</span>
              <div className="flex flex-col">
                <span className="font-space text-[10px] text-on-surface-variant uppercase tracking-wider">Colaboradores</span>
                <span className="font-mono text-xs font-bold text-white">{collaboratorsCount} Usuarios</span>
              </div>
            </button>

            {/* Metric 4: HU vinculadas */}
            <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant px-3 py-1.5 rounded-xl">
              <span className="material-symbols-outlined text-[18px] text-emerald-400">task_alt</span>
              <div className="flex flex-col">
                <span className="font-space text-[10px] text-on-surface-variant uppercase tracking-wider">HU Vinculadas</span>
                <span className="font-mono text-xs font-bold text-white">{storiesLinkedCount} Historias</span>
              </div>
            </div>
          </div>
        </div>

        {onTabChange && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Actores y roles">
            {ACTOR_SECTION_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-space text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-primary/15 border-primary text-primary'
                      : 'bg-surface-container-low border-outline-variant text-on-surface-variant hover:text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 rounded ${
                      tab.id === 'matrix' && tabCounts.matrix > 0 ? 'bg-amber-500/20 text-amber-300' : 'bg-surface-container-high'
                    }`}
                    title={tab.id === 'matrix' ? 'Huecos de mapeo detectados' : undefined}
                  >
                    {tabCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
