import React, { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, ExternalLink, FolderOpen, PanelLeftClose, PanelLeftOpen, ShieldCheck } from 'lucide-react';
import ProjectSelector from './ProjectSelector';
import { NAV_GROUP_LINES, lineColor } from '../ui/lines';
import { dropDormantTabs, groupNavItems, readOpenNavGroups, rememberOpenNavGroups } from '../../lib/portal/portalNavigation';
import { getRoleDefinition, isAdminOnlyTabBlocked, normalizeRoleCode } from '../../auth/permissionsConfig';
import { withProjectRoleTabs } from '../../lib/portal/projectRoles';
import { MENU_WIDTH, useMediaQuery } from './usePortalLayout';
import { FORMALIA_ENABLED } from '../../config/siteConfig';
import Icon from '../ui/Icon';

// Una hoja vencida o por vencer pinta la insignia de rojo para que se vea sin abrir la vista.
const badgeColors = (item) => (item.urgent ? 'bg-error text-ground' : 'bg-ink text-ground');

function describeComplaintsBadge({ pending, overdue, dueSoon }) {
  const parts = [`${pending} sin responder`];
  if (overdue) parts.push(`${overdue} vencidas`);
  if (dueSoon) parts.push(`${dueSoon} por vencer`);
  return parts.join(', ');
}

export default function Sidebar({
  activeTab,
  onSelectTab,
  onReturnHome,
  sidebarOpen,
  setSidebarOpen,
  projects = [],
  activeProjectId,
  onSelectProject,
  onOpenNewProjectModal,
  currentUser,
  roleDefinitions,
  outdatedProjectsCount = 0,
  implementationRequestCount = 0,
  complaintsSummary = null,
  differencesCount = 0,
  projectRole = null,
  collapsed = false,
  onToggleCollapsed
}) {
  // En móvil el menú es un cajón a pantalla completa: la versión comprimida solo existe en escritorio.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const compact = collapsed && isDesktop;

  const [openGroups, setOpenGroups] = useState(readOpenNavGroups);
  const toggleGroup = (groupId) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      rememberOpenNavGroups(next);
      return next;
    });
  };

  // Solo los contadores que piden una acción llevan insignia; las etiquetas fijas por módulo eran ruido.
  const allNavItems = [
    { id: 'actors', label: 'Actores & Roles', icon: 'badge' },
    { id: 'stories', label: 'Historias de Usuario', icon: 'view_kanban' },
    { id: 'interfaces', label: 'Interfaces de Software', icon: 'devices' },
    { id: 'flows', label: 'Procesos y Flujos', icon: 'schema' },
    ...(FORMALIA_ENABLED ? [{ id: 'formalia', label: 'FORMALIA (Flujos → HUs)', icon: 'auto_awesome' }] : []),
    { id: 'pathcom', label: 'Pathcom & Market', icon: 'route' },
    { id: 'activity', label: 'Actividad', icon: 'timeline' },
    { id: 'plans', label: 'Planes', icon: 'checklist' },
    { id: 'agentTasks', label: 'Tareas para Agentes', icon: 'smart_toy' },
    {
      id: 'differences',
      label: 'Diferencias',
      icon: 'difference',
      badge: differencesCount > 0 ? `${differencesCount}` : null,
      badgeLabel: differencesCount > 0 ? `${differencesCount} por resolver` : null
    },
    {
      id: 'complaints',
      label: 'Reclamos',
      icon: 'gavel',
      badge: complaintsSummary?.pending > 0 ? `${complaintsSummary.pending}` : null,
      urgent: Boolean(complaintsSummary && (complaintsSummary.overdue > 0 || complaintsSummary.dueSoon > 0)),
      badgeLabel: complaintsSummary?.pending > 0 ? describeComplaintsBadge(complaintsSummary) : null
    },
    { id: 'implementationStatus', label: 'Estado & Diffs Web', icon: 'rocket_launch' },
    { id: 'partnerPanel', label: 'Panel de Socio', icon: 'workspace_premium' },
    { id: 'presalesReview', label: 'Preventa & Cotizaciones', icon: 'assignment_turned_in' },
    {
      id: 'projectsManager',
      label: 'Manejo de Proyectos',
      icon: 'deployed_code_update',
      badge: outdatedProjectsCount > 0 ? `${outdatedProjectsCount}` : null
    },
    { id: 'architecture', label: 'Arquitectura de Software', icon: 'account_tree' },
    { id: 'dataModel', label: 'Arquitectura de Datos', icon: 'database' },
    { id: 'files', label: 'Archivos & Manifiestos', icon: 'folder_open' },
    { id: 'settings', label: 'Administración & RBAC', icon: 'admin_panel_settings' }
  ];

  // Restricción estricta según el rol y matriz de permisos
  const userRole = currentUser?.role || 'Usuario Registrado';
  const roleCode = normalizeRoleCode(userRole);
  const roleConfig = getRoleDefinition(userRole, roleDefinitions);
  const allowedTabs = withProjectRoleTabs(
    roleConfig?.allowedTabs || ['actors', 'stories', 'interfaces', 'formalia', 'implementationStatus'],
    projectRole
  );

  const navItems = dropDormantTabs(
    allNavItems.filter((item) => allowedTabs.includes(item.id) && !isAdminOnlyTabBlocked(userRole, item.id)),
    { formaliaEnabled: FORMALIA_ENABLED, implementationRequestCount }
  );
  const navGroups = groupNavItems(navItems);
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const renderNavItem = (item, color, isLast) => {
    const isActive = activeTab === item.id;
    const select = () => {
      onSelectTab(item.id);
      if (window.innerWidth < 1024) setSidebarOpen(false);
    };

    if (compact) {
      return (
        <button
          key={item.id}
          type="button"
          onClick={select}
          title={item.badgeLabel ? `${item.label}: ${item.badgeLabel}` : item.label}
          aria-label={item.badgeLabel ? `${item.label}: ${item.badgeLabel}` : item.label}
          aria-current={isActive ? 'page' : undefined}
          className={`relative w-10 h-10 mx-auto flex items-center justify-center rounded-[4px] transition-colors duration-[var(--t-quick)] ${
            isActive ? 'bg-raised text-ink' : 'text-ink-2 hover:bg-raised hover:text-ink'
          }`}
        >
          <Icon name={item.icon} className="text-[20px]" />
          {isActive && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-amber" />}
          {item.badge && (
            <span aria-hidden="true" className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-xs font-semibold leading-[18px] text-center tabular-nums ${badgeColors(item)}`}>
              {item.badge}
            </span>
          )}
        </button>
      );
    }

    return (
      <li key={item.id} className="relative">
        {!isLast && <span aria-hidden="true" className="absolute left-[14.5px] top-1/2 h-[calc(100%+2px)] w-[3px]" style={{ background: color }} />}
        <button
          type="button"
          onClick={select}
          aria-current={isActive ? 'page' : undefined}
          className={`group relative flex w-full min-h-[40px] items-center gap-3 rounded-[4px] pl-2 pr-2 text-left text-ui transition-colors duration-[var(--t-quick)] ${
            isActive ? 'bg-raised text-ink font-semibold' : 'text-ink-2 hover:bg-raised/70 hover:text-ink'
          }`}
        >
          <span className="flex w-[14px] justify-center shrink-0 ml-[1px]">
            <span className="route-stop" data-state={isActive ? 'active' : undefined} style={{ '--stop-color': color }} aria-hidden="true" />
          </span>
          <span className="truncate flex-1">{item.label}</span>
          {item.badge && (
            <span
              title={item.badgeLabel || undefined}
              className={`min-w-[20px] h-5 px-1.5 rounded-full font-mono text-xs font-semibold leading-5 text-center tabular-nums ${badgeColors(item)}`}
            >
              {item.badge}
              {item.badgeLabel && <span className="sr-only">: {item.badgeLabel}</span>}
            </span>
          )}
        </button>
      </li>
    );
  };

  const renderNavGroup = (group, index) => {
    const color = lineColor(NAV_GROUP_LINES[group.id] || 'gray');
    if (compact) {
      return (
        <div key={group.id} className={`flex flex-col gap-y-1 ${index > 0 ? 'pt-2 mt-1 border-t border-rule' : ''}`}>
          {group.items.map((item) => renderNavItem(item, color))}
        </div>
      );
    }

    const containsActive = group.items.some((item) => item.id === activeTab);
    const isOpen = !group.collapsible || containsActive || Boolean(openGroups[group.id]);
    const pendingCount = group.items.reduce((sum, item) => sum + (Number(item.badge) || 0), 0);
    const pendingUrgent = group.items.some((item) => item.urgent);
    const headingId = `nav-group-${group.id}`;
    const heading = (
      <span id={headingId} className="flex items-center gap-2 line-label text-muted">
        <span aria-hidden="true" className="h-[3px] w-3 rounded-full" style={{ background: color }} />
        {group.label}
      </span>
    );

    return (
      <div key={group.id} role="group" aria-labelledby={headingId} className={`flex flex-col gap-y-0.5 ${index > 0 ? 'pt-4' : ''}`}>
        {group.collapsible ? (
          <button
            type="button"
            onClick={() => toggleGroup(group.id)}
            disabled={containsActive}
            aria-expanded={isOpen}
            className="flex min-h-[32px] items-center justify-between px-2 rounded-[4px] hover:bg-raised/70 disabled:hover:bg-transparent transition-colors"
          >
            {heading}
            <span className="flex items-center gap-1.5">
              {!isOpen && pendingCount > 0 && (
                <span className={`min-w-[20px] h-5 px-1.5 rounded-full font-mono text-xs font-semibold leading-5 text-center tabular-nums ${badgeColors({ urgent: pendingUrgent })}`}>
                  {pendingCount}
                </span>
              )}
              {!containsActive && (isOpen ? <ChevronUp size={16} className="text-muted" aria-hidden="true" /> : <ChevronDown size={16} className="text-muted" aria-hidden="true" />)}
            </span>
          </button>
        ) : (
          <div className="flex min-h-[32px] items-center px-2">{heading}</div>
        )}
        {isOpen && <ul className="flex flex-col gap-y-0.5">{group.items.map((item, i) => renderNavItem(item, color, i === group.items.length - 1))}</ul>}
      </div>
    );
  };

  const collapseToggle = onToggleCollapsed && (
    <button
      type="button"
      onClick={onToggleCollapsed}
      aria-label={compact ? 'Expandir menú' : 'Comprimir menú'}
      title={compact ? 'Expandir menú' : 'Comprimir menú'}
      className="btn-ghost hidden lg:inline-flex h-9 w-9 p-0"
    >
      {compact ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
    </button>
  );

  return (
    <>
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/55 lg:hidden"
        />
      )}

      <aside
        style={{ width: compact ? MENU_WIDTH.collapsed : MENU_WIDTH.expanded }}
        aria-label="Menú del portal"
        className={`fixed left-0 top-0 bottom-0 bg-card z-40 flex flex-col justify-between border-r border-rule transition-[transform,width] duration-[var(--t-base)] ease-out lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className={`flex flex-col gap-y-3 min-h-0 overflow-y-auto overflow-x-hidden ${compact ? 'py-3 px-2' : 'p-3'}`}>

          {/* Logo Brand Bar */}
          {compact ? (
            <div className="flex flex-col items-center gap-2 border-b border-rule pb-3">
              <button
                type="button"
                onClick={onReturnHome}
                title="Volver a la portada de Pathrimonio"
                aria-label="Volver a la portada de Pathrimonio"
                className="w-9 h-9 rounded-[4px] border border-rule flex items-center justify-center hover:border-rule-strong transition-colors"
              >
                <img src="/assets/images/favicon-512.png" alt="" className="w-full h-full object-cover rounded" />
              </button>
              {collapseToggle}
            </div>
          ) : (
            <div className="flex items-center justify-between px-1 py-1 border-b border-rule pb-3">
              <button
                type="button"
                onClick={onReturnHome}
                className="flex items-center gap-x-2.5 rounded-[4px]"
                title="Volver a la portada de Pathrimonio"
                aria-label="Volver a la portada de Pathrimonio"
              >
                <span className="w-7 h-7 rounded-[4px] border border-rule flex items-center justify-center shrink-0">
                  <img src="/assets/images/favicon-512.png" alt="" className="w-full h-full object-cover rounded-[4px]" />
                </span>
                {/* Sin prop de tema aquí: el selector [data-theme] del <html> elige la variante del logo. */}
                <img
                  src="/assets/images/Banner_PATHRIMONIO_COMPANY.png"
                  alt="Pathrimonio Company"
                  className="h-7 w-auto max-w-[118px] object-contain shrink-0 [[data-theme=light]_&]:hidden"
                />
                <img
                  src="/assets/images/Banner_Blanco_PATHRIMONIO_COMPANY.png"
                  alt=""
                  className="hidden h-7 w-auto max-w-[118px] object-contain shrink-0 [[data-theme=light]_&]:block"
                />
              </button>

              <div className="flex items-center gap-0.5">
                {collapseToggle}
              </div>
            </div>
          )}

          {/* Project Switcher Selector */}
          {compact ? (
            <button
              type="button"
              onClick={onToggleCollapsed}
              title={`Proyecto: ${activeProject?.name || 'Todos los proyectos'} · expandir para cambiar`}
              aria-label={`Proyecto activo: ${activeProject?.name || 'Todos los proyectos'}. Expandir menú para cambiar`}
              className="w-10 h-10 mx-auto flex items-center justify-center rounded-[4px] border border-rule text-ink-2 hover:text-ink hover:border-rule-strong transition-colors"
            >
              <FolderOpen size={18} aria-hidden="true" />
            </button>
          ) : (
            <div className="pt-0.5 pb-1">
              <ProjectSelector
                projects={projects}
                activeProjectId={activeProjectId}
                onSelectProject={onSelectProject}
                onOpenNewProjectModal={onOpenNewProjectModal}
              />
            </div>
          )}

          {/* Role Identity Banner */}
          {roleCode !== 'admin' && !compact && (
            <div className="mx-1 my-1 px-2.5 py-2 rounded-[4px] border border-rule flex items-center gap-2 text-ink-2 text-caption">
              <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
              <span className="font-semibold leading-tight">
                {roleCode === 'partner'
                  ? 'Socio / Cliente · 45 IA/día + Billetera'
                  : roleCode === 'collaborator'
                    ? 'Colaborador · Preventa, Archifly & Files'
                    : 'Cuenta PYME · 4 Vistas + Tracking Web'}
              </span>
            </div>
          )}
          <nav className="flex flex-col pt-1" aria-label="Módulos del portal">
            {navGroups.map(renderNavGroup)}
          </nav>
        </div>

        {/* Sidebar Footer info */}
        {compact ? (
          <div className="py-3 px-2 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onReturnHome}
              title="Sitio Institucional"
              aria-label="Volver al sitio institucional"
              className="w-10 h-10 flex items-center justify-center rounded-[4px] border border-rule hover:border-rule-strong text-ink-2 hover:text-ink transition-colors"
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="p-3 flex flex-col gap-2 border-t border-rule">
            {/* Back to public site button */}
            <button
              type="button"
              onClick={onReturnHome}
              className="w-full min-h-[40px] flex items-center justify-between px-3 rounded-[4px] border border-rule hover:border-rule-strong text-ink-2 hover:text-ink text-ui transition-colors"
            >
              <span className="flex items-center gap-2">
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Sitio Institucional</span>
              </span>
              <ExternalLink size={14} aria-hidden="true" />
            </button>
          </div>
        )}

      </aside>
    </>
  );
}
