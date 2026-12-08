import React from 'react';
import ProjectSelector from './ProjectSelector';
import { getRoleDefinition, normalizeRoleCode } from '../../auth/permissionsConfig';
import { MENU_WIDTH, useMediaQuery } from './usePortalLayout';
import { FORMALIA_ENABLED } from '../../config/siteConfig';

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
  collapsed = false,
  onToggleCollapsed
}) {
  // En móvil el menú es un cajón a pantalla completa: la versión comprimida solo existe en escritorio.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const compact = collapsed && isDesktop;

  const allNavItems = [
    { id: 'actors', label: 'Actores & Roles', icon: 'badge', badge: 'ROL' },
    { id: 'stories', label: 'Historias de Usuario', icon: 'view_kanban', badge: 'US' },
    { id: 'interfaces', label: 'Interfaces de Software', icon: 'devices', badge: 'UI/UX' },
    { id: 'flows', label: 'Procesos y Flujos', icon: 'schema', badge: 'BPM' },
    ...(FORMALIA_ENABLED ? [{ id: 'formalia', label: 'FORMALIA (Flujos → HUs)', icon: 'auto_awesome', badge: 'IA' }] : []),
    { id: 'pathcom', label: 'Pathcom & Market', icon: 'route', badge: 'OPS' },
    { id: 'inbox', label: 'Buzón de Proyecto', icon: 'inbox', badge: 'FEED' },
    { id: 'agentTasks', label: 'Tareas para Agentes', icon: 'smart_toy', badge: 'AGENT' },
    { id: 'implementationStatus', label: 'Estado & Diffs Web', icon: 'rocket_launch', badge: 'DIFF' },
    { id: 'partnerPanel', label: 'Panel de Socio', icon: 'workspace_premium', badge: 'SOCIO' },
    { id: 'presalesReview', label: 'Preventa & Cotizaciones', icon: 'assignment_turned_in', badge: 'TECH' },
    {
      id: 'projectsManager',
      label: 'Manejo de Proyectos',
      icon: 'deployed_code_update',
      badge: outdatedProjectsCount > 0 ? `${outdatedProjectsCount}` : 'SYNC'
    },
    { id: 'architecture', label: 'Arquitectura de Software', icon: 'account_tree', badge: 'ARCH' },
    { id: 'dataModel', label: 'Arquitectura de Datos', icon: 'database', badge: 'DB' },
    { id: 'files', label: 'Archivos & Manifiestos', icon: 'folder_open', badge: 'FILES' },
    { id: 'backlog', label: 'Backlog', icon: 'format_list_bulleted' },
    { id: 'sprints', label: 'Sprints & Ciclos', icon: 'timelapse' },
    { id: 'docs', label: 'Docs de Arquitectura', icon: 'article', badge: 'DOCS' },
    { id: 'settings', label: 'Administración & RBAC', icon: 'admin_panel_settings', badge: 'ADMIN' }
  ];

  // Restricción estricta según el rol y matriz de permisos
  const userRole = currentUser?.role || 'Usuario Registrado';
  const roleCode = normalizeRoleCode(userRole);
  const roleConfig = getRoleDefinition(userRole, roleDefinitions);
  const allowedTabs = roleConfig?.allowedTabs || ['actors', 'stories', 'interfaces', 'formalia', 'implementationStatus'];

  const navItems = allNavItems.filter(item => allowedTabs.includes(item.id));
  const projectsManagerItem = navItems.find(item => item.id === 'projectsManager');
  const mainNavItems = navItems.filter(item => item.id !== 'projectsManager');
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const renderNavItem = (item) => {
    const isActive = activeTab === item.id;
    const select = () => {
      onSelectTab(item.id);
      if (window.innerWidth < 1024) setSidebarOpen(false);
    };

    if (compact) {
      const alert = item.id === 'projectsManager' && outdatedProjectsCount > 0;
      return (
        <button
          key={item.id}
          type="button"
          onClick={select}
          title={item.label}
          aria-label={item.label}
          aria-current={isActive ? 'page' : undefined}
          className={`relative w-10 h-9 mx-auto flex items-center justify-center rounded transition-colors ${
            isActive
              ? 'text-primary bg-surface-container border-l-2 border-primary'
              : 'text-on-surface-variant hover:bg-surface-container-low hover:text-white'
          }`}
        >
          <span className="material-symbols-outlined text-[19px]">{item.icon}</span>
          {alert && (
            <span className="absolute top-0.5 right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-primary text-on-primary font-mono text-[8px] font-bold leading-[14px] text-center">
              {outdatedProjectsCount}
            </span>
          )}
        </button>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={select}
        aria-current={isActive ? 'page' : undefined}
        className={`flex items-center justify-between px-3 py-2 rounded font-space text-xs tracking-wide transition-all text-left ${
          isActive
            ? 'text-white bg-surface-container border-l-2 border-primary font-semibold shadow-sm'
            : 'text-on-surface-variant hover:bg-surface-container-low hover:text-white'
        }`}
      >
        <div className="flex items-center gap-x-2.5 min-w-0">
          <span className={`material-symbols-outlined text-[18px] ${isActive ? 'text-primary' : ''}`}>
            {item.icon}
          </span>
          <span className="truncate">{item.label}</span>
        </div>
        {item.badge && (
          <span className={`px-1.5 py-0.2 rounded font-mono text-[9px] uppercase tracking-wider ${
            isActive
              ? 'bg-primary/20 text-primary border border-primary/40 font-bold'
              : 'bg-surface-container-high text-on-surface-variant'
          }`}>
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  const collapseToggle = onToggleCollapsed && (
    <button
      type="button"
      onClick={onToggleCollapsed}
      aria-label={compact ? 'Expandir menú' : 'Comprimir menú'}
      title={compact ? 'Expandir menú' : 'Comprimir menú'}
      className="hidden lg:flex p-1 rounded text-on-surface-variant hover:text-white hover:bg-surface-container-low transition-colors"
    >
      <span className="material-symbols-outlined text-[18px]">{compact ? 'left_panel_open' : 'left_panel_close'}</span>
    </button>
  );

  return (
    <>
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden backdrop-blur-sm"
        />
      )}

      <aside
        style={{ width: compact ? MENU_WIDTH.collapsed : MENU_WIDTH.expanded }}
        className={`fixed left-0 top-0 bottom-0 bg-surface-container-lowest z-40 flex flex-col justify-between border-r border-outline-variant transition-[transform,width] duration-300 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className={`flex flex-col gap-y-3 min-h-0 overflow-y-auto overflow-x-hidden ${compact ? 'py-3 px-2' : 'p-3'}`}>

          {/* Logo Brand Bar */}
          {compact ? (
            <div className="flex flex-col items-center gap-2 border-b border-outline-variant/60 pb-3">
              <button
                type="button"
                onClick={onReturnHome}
                title="Volver a la portada de Pathrimonio"
                aria-label="Volver a la portada de Pathrimonio"
                className="w-8 h-8 rounded bg-surface-container-high border border-outline-variant flex items-center justify-center hover:border-primary transition-colors"
              >
                <img src="/assets/images/logo.png" alt="" className="w-4 h-4 object-contain" />
              </button>
              {collapseToggle}
            </div>
          ) : (
            <div className="flex items-center justify-between px-2 py-1.5 border-b border-outline-variant/60 pb-3">
              <div
                onClick={onReturnHome}
                className="flex items-center gap-x-2.5 cursor-pointer group"
                title="Volver a la portada de Pathrimonio"
              >
                <div className="w-7 h-7 rounded bg-surface-container-high border border-outline-variant flex items-center justify-center group-hover:border-primary transition-colors shrink-0">
                  <img src="/assets/images/logo.png" alt="Pathrimonio" className="w-4 h-4 object-contain" />
                </div>
                <img
                  src="/assets/images/Banner_PATHRIMONIO_COMPANY.png"
                  alt="Pathrimonio Company"
                  className="h-7 w-auto max-w-[118px] object-contain shrink-0"
                />
              </div>

              <div className="flex items-center gap-0.5">
                {collapseToggle}
              </div>
            </div>
          )}

          {projectsManagerItem && (
            <div className="pt-0.5">
              {renderNavItem(projectsManagerItem)}
            </div>
          )}

          {/* Project Switcher Selector */}
          {compact ? (
            <button
              type="button"
              onClick={onToggleCollapsed}
              title={`Proyecto: ${activeProject?.name || 'Todos los proyectos'} · expandir para cambiar`}
              aria-label={`Proyecto activo: ${activeProject?.name || 'Todos los proyectos'}. Expandir menú para cambiar`}
              className="w-10 h-9 mx-auto flex items-center justify-center rounded border border-outline-variant text-on-surface-variant hover:text-white hover:border-primary/50 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">folder_special</span>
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
            <div className="mx-1 my-1 p-2 rounded-md bg-amber-500/10 border border-amber-500/30 flex items-center gap-2 text-amber-300 font-space text-[10px]">
              <span className="material-symbols-outlined text-[15px] shrink-0">shield_person</span>
              <span className="font-semibold leading-tight">
                {roleCode === 'partner'
                  ? 'Socio / Cliente · 45 IA/día + Billetera'
                  : roleCode === 'collaborator'
                    ? 'Colaborador · Preventa, Archifly & Files'
                    : 'Cuenta PYME · 4 Vistas + Tracking Web'}
              </span>
            </div>
          )}
          <nav className="flex flex-col gap-y-1 pt-1" aria-label="Módulos del portal">
            {mainNavItems.map(renderNavItem)}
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
              className="w-10 h-9 flex items-center justify-center rounded bg-surface-container border border-outline-variant hover:border-primary/40 text-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            </button>
            <span
              title="Sincronización local · almacenamiento activo en memoria"
              className="w-2 h-2 rounded-full bg-primary shadow-[0_0_8px_rgba(245,166,35,0.7)] animate-pulse"
            />
          </div>
        ) : (
          <div className="p-3 flex flex-col gap-2">
            {/* Back to public site button */}
            <button
              type="button"
              onClick={onReturnHome}
              className="w-full flex items-center justify-between px-3 py-2 rounded bg-surface-container border border-outline-variant hover:border-primary/40 text-on-surface-variant hover:text-white font-space text-xs transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary">arrow_back</span>
                <span>Sitio Institucional</span>
              </span>
              <span className="material-symbols-outlined text-[14px]">open_in_new</span>
            </button>

            {/* Sync indicator status box */}
            <div className="p-2.5 rounded bg-surface-container-low border border-outline-variant/60 flex flex-col gap-y-1">
              <div className="flex items-center justify-between text-on-surface-variant font-space text-[11px]">
                <span>Sincronización Local</span>
                <span className="w-2 h-2 rounded-full bg-primary shadow-[0_0_8px_rgba(245,166,35,0.7)] animate-pulse"></span>
              </div>
              <p className="text-on-surface-variant font-jakarta text-[11px]">
                Almacenamiento activo en memoria
              </p>
            </div>
          </div>
        )}

      </aside>
    </>
  );
}
