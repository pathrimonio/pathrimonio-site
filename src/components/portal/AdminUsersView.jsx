import React, { useState } from 'react';
import { 
  SYSTEM_MODULES, 
  SYSTEM_ACTIONS, 
  DEFAULT_ROLE_DEFINITIONS,
  ASSIGNABLE_PRIMARY_ROLES,
  getRoleDefinition,
  isActionAllowedForRole,
  saveRoleDefinitions 
} from '../../auth/permissionsConfig';
import SectionInfoPopover from './SectionInfoPopover';
import AdminApiUsageView from './AdminApiUsageView';
import {
  AdminPricingPanel,
  AdminReferralsPanel,
  AdminImpactPanel,
  AdminAuditPanel
} from './AdminGovernancePanels';
import Icon from '../ui/Icon';

export default function AdminUsersView({
  currentUser,
  portalUsers = [],
  onUpdatePortalUsers,
  roleDefinitions,
  onUpdateRoleDefinitions,
  pricingConfig = null,
  communityImpact = null,
  onSavePricingConfig,
  onSaveCommunityImpact,
  onDeletePortalUser,
  onNotify
}) {
  const [activeAdminTab, setActiveAdminTab] = useState('users'); // 'users' | 'pricing' | 'referrals' | 'impact' | 'audit' | 'matrix' | 'api_usage'
  const [searchUser, setSearchUser] = useState('');
  const [roleFilter, setRoleFilter] = useState('Todos');
  const [selectedRoleForMatrix, setSelectedRoleForMatrix] = useState('Usuario Registrado');

  // Modal para agregar nuevo usuario
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserOrg, setNewUserOrg] = useState('');
  const [newUserRole, setNewUserRole] = useState('Colaborador');

  const canEditPricing = isActionAllowedForRole(currentUser?.role, 'canEditPricingConfig', roleDefinitions);
  const canApproveReferrals = isActionAllowedForRole(currentUser?.role, 'canApproveReferrals', roleDefinitions);
  const canPublishImpact = isActionAllowedForRole(currentUser?.role, 'canPublishImpact', roleDefinitions);
  const canDeletePartners = isActionAllowedForRole(currentUser?.role, 'canDeletePartners', roleDefinitions);

  // Roles disponibles
  const availableRoles = Array.from(
    new Set([
      ...ASSIGNABLE_PRIMARY_ROLES,
      ...Object.keys(roleDefinitions || DEFAULT_ROLE_DEFINITIONS)
    ])
  );

  // Filtrado de usuarios
  const filteredUsers = portalUsers.filter(u => {
    const matchSearch = 
      (u.name || '').toLowerCase().includes(searchUser.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchUser.toLowerCase()) ||
      (u.organization || '').toLowerCase().includes(searchUser.toLowerCase());
    const matchRole = roleFilter === 'Todos' || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  // Cambiar rol de un usuario
  const handleRoleChange = (userId, newRole) => {
    const updated = portalUsers.map(u => {
      if (u.id === userId) {
        return { ...u, role: newRole };
      }
      return u;
    });
    onUpdatePortalUsers(updated);
    const targetUser = portalUsers.find(u => u.id === userId);
    onNotify?.(`Rol de ${targetUser?.name || 'usuario'} actualizado a "${newRole}".`);
  };

  // Alternar estado de activación
  const handleToggleUserStatus = (userId) => {
    const updated = portalUsers.map(u => {
      if (u.id === userId) {
        const nextStatus = u.status === 'suspended' ? 'active' : 'suspended';
        return { ...u, status: nextStatus };
      }
      return u;
    });
    onUpdatePortalUsers(updated);
    onNotify?.(`Estado del usuario actualizado.`);
  };

  // Agregar nuevo usuario manualmente
  const handleCreateUser = (e) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim()) return;

    const initials = newUserName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0]?.toUpperCase())
      .join('') || 'US';

    const newUser = {
      id: `user_${Date.now()}`,
      name: newUserName.trim(),
      email: newUserEmail.trim(),
      organization: newUserOrg.trim() || 'Pathrimonio Colaboradores',
      role: newUserRole,
      avatar: initials,
      color: newUserRole === 'Admin' ? 'bg-primary' : 'bg-warn',
      status: 'active',
      permissions: ['read', 'write']
    };

    const updated = [newUser, ...portalUsers];
    onUpdatePortalUsers(updated);
    setIsAddUserModalOpen(false);
    setNewUserName('');
    setNewUserEmail('');
    setNewUserOrg('');
    setNewUserRole('Colaborador');
    onNotify?.(`Usuario ${newUser.name} registrado con rol ${newUserRole}.`);
  };

  // Alternar módulo permitido para un rol en la matriz
  const handleToggleModuleForRole = (roleKey, moduleId) => {
    if (roleKey === 'Admin' && moduleId === 'settings') {
      onNotify?.('El rol Administrador debe conservar acceso al módulo de administración.');
      return;
    }

    const currentDefs = { ...roleDefinitions };
    const targetRole = { ...currentDefs[roleKey] };
    const currentTabs = targetRole.allowedTabs || [];

    let updatedTabs;
    if (currentTabs.includes(moduleId)) {
      updatedTabs = currentTabs.filter(t => t !== moduleId);
    } else {
      updatedTabs = [...currentTabs, moduleId];
    }

    targetRole.allowedTabs = updatedTabs;
    currentDefs[roleKey] = targetRole;

    onUpdateRoleDefinitions(currentDefs);
    saveRoleDefinitions(currentDefs);
    onNotify?.(`Permisos de módulo actualizados para el rol ${roleKey}.`);
  };

  // Alternar acción permitida para un rol en la matriz
  const handleToggleActionForRole = (roleKey, actionId) => {
    if (roleKey === 'Admin' && actionId === 'canManageUsers') {
      onNotify?.('El rol Administrador debe conservar permiso de gestión de usuarios.');
      return;
    }

    const currentDefs = { ...roleDefinitions };
    const targetRole = { ...currentDefs[roleKey] };
    const currentActions = { ...(targetRole.actions || {}) };

    currentActions[actionId] = !currentActions[actionId];
    targetRole.actions = currentActions;
    currentDefs[roleKey] = targetRole;

    onUpdateRoleDefinitions(currentDefs);
    saveRoleDefinitions(currentDefs);
    onNotify?.(`Acción "${actionId}" actualizada para el rol ${roleKey}.`);
  };

  // Restablecer valores predeterminados
  const handleResetDefaults = () => {
    if (window.confirm('¿Deseas restablecer la matriz de roles y permisos a los valores estándar de Pathrimonio?')) {
      onUpdateRoleDefinitions(DEFAULT_ROLE_DEFINITIONS);
      saveRoleDefinitions(DEFAULT_ROLE_DEFINITIONS);
      onNotify?.('Matriz de permisos restablecida a valores estándar.');
    }
  };

  const activeRoleConfig = roleDefinitions[selectedRoleForMatrix] || roleDefinitions['Colaborador'];

  return (
    <div className="flex flex-col gap-6 w-full px-3 sm:px-4 lg:px-5 py-4 sm:py-5">
      {/* Header Superior */}
      <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3.5 pb-4 border-b border-outline-variant">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <Icon name="admin_panel_settings" className="text-primary text-[22px] shrink-0" />
            <h1 className="text-h2 text-ink whitespace-nowrap">
              Administración de Pathrimonio
            </h1>
            <SectionInfoPopover
              title="Administración de Pathrimonio"
              description="Manejo integral de cuentas de usuario, asignación de roles, matriz de permisos y monitoreo del consumo diario y límites de las claves API conectadas."
            />
            <span className="px-2 py-0.5 rounded font-mono text-xs font-bold uppercase tracking-wider bg-primary/20 text-primary border border-primary/40 whitespace-nowrap">
              Control de Accesos &amp; APIs
            </span>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center self-start 2xl:self-auto bg-surface-container-low p-1 rounded-lg border border-outline-variant gap-1 max-w-full">
          {[
            { id: 'users', label: 'Usuarios', icon: 'group', badge: portalUsers.length },
            ...(canEditPricing ? [{ id: 'pricing', label: 'pricing-config', icon: 'payments', badge: 'USD' }] : []),
            ...(canApproveReferrals ? [{ id: 'referrals', label: 'Referidos & Créditos', icon: 'verified' }] : []),
            ...(canPublishImpact ? [{ id: 'impact', label: 'Impacto Comunitario', icon: 'volunteer_activism' }] : []),
            { id: 'matrix', label: 'Matriz RBAC', icon: 'security' },
            { id: 'audit', label: 'Auditoría', icon: 'history' },
            { id: 'api_usage', label: 'APIs', icon: 'monitoring', badge: 'API' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveAdminTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-space text-xs font-semibold transition cursor-pointer ${
                activeAdminTab === tab.id
                  ? 'bg-ink text-ground font-semibold'
                  : 'text-on-surface-variant hover:text-ink'
              }`}
            >
              <Icon name={tab.icon} className="text-[15px]" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full text-xs font-mono bg-current/15 text-current">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {activeAdminTab === 'pricing' && canEditPricing && (
        <AdminPricingPanel
          pricingConfig={pricingConfig}
          onSavePricingConfig={onSavePricingConfig}
          currentUser={currentUser}
          onNotify={onNotify}
        />
      )}

      {activeAdminTab === 'referrals' && canApproveReferrals && (
        <AdminReferralsPanel
          currentUser={currentUser}
          portalUsers={portalUsers}
          pricingConfig={pricingConfig}
          onUpdatePortalUsers={onUpdatePortalUsers}
          onNotify={onNotify}
        />
      )}

      {activeAdminTab === 'impact' && canPublishImpact && (
        <AdminImpactPanel
          communityImpact={communityImpact}
          onSaveCommunityImpact={onSaveCommunityImpact}
          currentUser={currentUser}
          onNotify={onNotify}
        />
      )}

      {activeAdminTab === 'audit' && <AdminAuditPanel />}

      {/* ══════════════════════════════════════════
          TAB: CONSUMO DIARIO DE API Y LÍMITES DE CLAVES
      ══════════════════════════════════════════ */}
      {activeAdminTab === 'api_usage' && (
        <AdminApiUsageView currentUser={currentUser} onNotify={onNotify} />
      )}

      {/* ══════════════════════════════════════════
          TAB 1: MANEJO DE USUARIOS
      ══════════════════════════════════════════ */}
      {activeAdminTab === 'users' && (
        <div className="flex flex-col gap-5">
          {/* Controls Bar: Search, Filters, Add Button (Adaptive Width) */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3 w-full lg:w-auto flex-1">
              {/* Buscador (Adaptive Width) */}
              <div className="relative flex-1 min-w-[240px] sm:min-w-[280px] w-full">
                <Icon name="search" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]" />
                <input
                  type="text"
                  value={searchUser}
                  onChange={(e) => setSearchUser(e.target.value)}
                  placeholder="Buscar por nombre, email o entidad..."
                  className="w-full bg-surface-container-highest border border-outline-variant rounded-xl pl-10 pr-9 py-2 font-jakarta text-xs text-ink focus:outline-none focus:border-primary placeholder-on-surface-variant/50 transition-colors"
                />
                {searchUser && (
                  <button
                    onClick={() => setSearchUser('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-ink" aria-label="Limpiar búsqueda">
                    <Icon name="close" className="text-[16px]" />
                  </button>
                )}
              </div>

              {/* Filtro por Rol */}
              <div className="w-full sm:w-auto min-w-0 sm:min-w-[180px] flex items-center gap-1.5 bg-surface-container-highest px-3 py-1.5 rounded-xl border border-outline-variant focus-within:border-primary transition-colors overflow-hidden">
                <Icon name="badge" className="text-primary text-[16px] shrink-0" />
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-full min-w-0 max-w-full bg-transparent font-space text-xs text-ink focus:outline-none cursor-pointer truncate"
                >
                  <option value="Todos" className="bg-surface-container-highest text-ink">Todos los roles ({portalUsers.length})</option>
                  {availableRoles.map(r => (
                    <option key={r} value={r} className="bg-surface-container-highest text-ink">{r}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Botón Nuevo Usuario */}
            <button
              type="button"
              onClick={() => setIsAddUserModalOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-primary text-on-primary hover:bg-amber font-space text-xs font-semibold shadow-sm transition whitespace-nowrap cursor-pointer active:scale-[0.98] shrink-0 sm:ml-auto"
            >
              <Icon name="person_add" className="text-[16px]" />
              <span>Registrar / Asignar Usuario</span>
            </button>
          </div>

          {/* Banner de Política de Seguridad: 5 Roles RBAC */}
          <div className="p-4 rounded-lg bg-warn/10 border border-warn/30 flex items-start gap-3">
            <Icon name="shield_person" className="text-warn text-[20px] shrink-0 mt-0.5" />
            <div className="flex flex-col gap-0.5 text-xs">
              <span className="font-space font-bold text-ink">
                Política de Acceso RBAC (5 Roles de Pathrimonio)
              </span>
              <p className="font-jakarta text-on-surface-variant leading-relaxed">
                Los registros públicos (FORMALIA y Login) nacen como <strong className="text-warn">Usuario Registrado</strong> (15 turnos/día, Workspaces permanentes, "Implementar en solución web" y 4 subvistas del Portal + Estado/Diff). Como <strong className="text-ink">Administrador</strong> puedes promover cuentas a <span className="text-ok font-medium">Socio / Cliente</span> (45 IA/día + Billetera de Créditos) o asignar perfiles internos <span className="text-info font-medium">Colaborador</span> (Preventa, Expedientes, Archifly, Files).
              </p>
            </div>
          </div>

          {/* Tabla de Usuarios */}
          <div className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/80 bg-surface-container-low text-xs font-space text-on-surface-variant uppercase tracking-wider">
                    <th className="py-3 px-4">Usuario / Colaborador</th>
                    <th className="py-3 px-4">Organización / Entidad</th>
                    <th className="py-3 px-4">Rol Asignado</th>
                    <th className="py-3 px-4">Módulos Permitidos</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/50 text-xs">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-on-surface-variant font-jakarta">
                        No se encontraron usuarios que coincidan con la búsqueda.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map(user => {
                      const isSelf = user.email?.toLowerCase() === currentUser?.email?.toLowerCase();
                      const roleConfig = getRoleDefinition(user.role, roleDefinitions);
                      const isSuspended = user.status === 'suspended';
                      const allowedTabsCount = roleConfig?.allowedTabs?.length || 0;

                      return (
                        <tr 
                          key={user.id} 
                          className={`hover:bg-surface-container-high/40 transition-colors ${
                            isSuspended ? 'opacity-60 bg-surface-container-lowest/50' : ''
                          }`}
                        >
                          {/* Usuario Info */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-full bg-raised border border-rule flex items-center justify-center font-space text-xs font-bold text-ink shrink-0 shadow-xs`}>
                                {user.avatar || user.name?.slice(0, 2)?.toUpperCase() || 'US'}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-space font-bold text-ink truncate">{user.name}</span>
                                  {isSelf && (
                                    <span className="px-1.5 py-0.2 rounded font-mono text-xs bg-primary/20 text-primary border border-primary/40 font-bold">
                                      TÚ
                                    </span>
                                  )}
                                  {user.id.startsWith('collab_') && (
                                    <span className="px-1.5 py-0.2 rounded font-mono text-xs bg-warn/20 text-warn border border-warn/40">
                                      LOGIN
                                    </span>
                                  )}
                                </div>
                                <span className="font-jakarta text-xs text-on-surface-variant truncate">
                                  {user.email}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Organización */}
                          <td className="py-3 px-4 font-jakarta text-on-surface-variant">
                            {user.organization || 'Pathrimonio Core'}
                          </td>

                          {/* Selector de Rol */}
                          <td className="py-3 px-4">
                            <select
                              value={user.role}
                              onChange={(e) => handleRoleChange(user.id, e.target.value)}
                              disabled={isSelf}
                              className={`h-8 bg-surface-container-lowest border rounded-md px-2 font-space text-xs font-semibold focus:outline-none focus:border-primary ${
                                roleConfig?.badgeColor || 'border-outline-variant text-ink'
                              }`}
                            >
                              {availableRoles.map(r => (
                                <option key={r} value={r} className="bg-surface-container text-ink">
                                  {r}
                                </option>
                              ))}
                            </select>
                          </td>

                          {/* Módulos Permitidos */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-ink">
                                {allowedTabsCount} de {SYSTEM_MODULES.length}
                              </span>
                              <span className="text-xs text-on-surface-variant">
                                ({user.role === 'Colaborador' ? 'Roles, Historias, UI' : user.role === 'Admin' ? 'Acceso Total' : 'Parcial'})
                              </span>
                            </div>
                          </td>

                          {/* Estado */}
                          <td className="py-3 px-4">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-space font-semibold uppercase ${
                              isSuspended
                                ? 'bg-error/10 text-error border border-error/30'
                                : 'bg-ok/10 text-ok border border-ok/30'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${isSuspended ? 'bg-error' : 'bg-ok'}`}></span>
                              <span>{isSuspended ? 'Suspendido' : 'Activo'}</span>
                            </span>
                          </td>

                          {/* Acciones */}
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(user.id)}
                                  title={isSuspended ? 'Reactivar usuario' : 'Suspender acceso'}
                                  className="p-1 rounded text-on-surface-variant hover:text-ink hover:bg-surface-container-high transition-colors"
                                >
                                  <Icon name={isSuspended ? 'lock_open' : 'block'} className="text-[17px]" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRoleForMatrix(user.role);
                                  setActiveAdminTab('matrix');
                                }}
                                title="Ver permisos de este rol"
                                className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors"
                              >
                                <Icon name="tune" className="text-[17px]" />
                              </button>
                              {!isSelf && canDeletePartners && onDeletePortalUser && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`¿Eliminar permanentemente a "${user.name}" (${user.role})?`)) {
                                      onDeletePortalUser(user);
                                    }
                                  }}
                                  title="Eliminar cuenta / socio"
                                  className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
                                >
                                  <Icon name="delete" className="text-[17px]" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          TAB 2: MATRIZ DE ROLES Y PERMISOS
      ══════════════════════════════════════════ */}
      {activeAdminTab === 'matrix' && (
        <div className="flex flex-col gap-6">
          {/* Selector de Rol a Configurar */}
          <div className="p-4 rounded-lg bg-surface-container border border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="font-space text-xs font-bold text-ink uppercase block mb-1">
                Selecciona el Rol a Auditar o Configurar
              </span>
              <p className="font-jakarta text-xs text-on-surface-variant">
                Modifica los accesos a módulos y las acciones permitidas para cada perfil.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-3 py-1.5 rounded-md border border-outline-variant hover:border-error/50 text-on-surface-variant hover:text-error font-space text-xs transition-colors"
              >
                Restablecer Estándar
              </button>
            </div>
          </div>

          {/* Botones de Roles */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {availableRoles.map(rKey => {
              const rDef = roleDefinitions[rKey] || DEFAULT_ROLE_DEFINITIONS[rKey];
              const isSelected = selectedRoleForMatrix === rKey;
              return (
                <button
                  key={rKey}
                  type="button"
                  onClick={() => setSelectedRoleForMatrix(rKey)}
                  className={`p-3 rounded-lg border text-left flex flex-col justify-between transition ${
                    isSelected
                      ? 'bg-surface-container-high border-primary shadow-sm'
                      : 'bg-surface-container border-outline-variant/80 hover:border-outline-variant'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`font-space text-xs font-bold truncate ${rDef?.color || 'text-ink'}`}>
                      {rKey}
                    </span>
                    {rKey === 'Colaborador' && (
                      <span className="px-1 py-0.2 rounded font-mono text-xs bg-warn/20 text-warn border border-warn/40">
                        Login
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-xs text-on-surface-variant">
                    {rDef?.allowedTabs?.length || 0} módulos
                  </span>
                </button>
              );
            })}
          </div>

          {/* Panel de Configuración del Rol Seleccionado */}
          <div className="p-6 rounded-lg bg-surface-container border border-outline-variant flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-space text-lg text-ink font-bold">
                    {activeRoleConfig?.name || selectedRoleForMatrix}
                  </h3>
                  <span className={`px-2 py-0.5 rounded text-xs font-mono font-semibold ${activeRoleConfig?.badgeColor}`}>
                    {selectedRoleForMatrix}
                  </span>
                </div>
                <p className="font-jakarta text-xs text-on-surface-variant mt-0.5">
                  {activeRoleConfig?.desc}
                </p>
              </div>

              {selectedRoleForMatrix === 'Colaborador' && (
                <div className="px-3 py-1.5 rounded bg-warn/10 border border-warn/30 text-warn font-space text-xs font-medium shrink-0">
                  Modo Acotado Estricto (Por Requerimiento)
                </div>
              )}
            </div>

            {/* Sub-Sección A: Módulos y Pantallas Permitidas */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="font-space text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
                  <Icon name="view_quilt" className="text-primary text-[18px]" />
                  <span>Módulos y Vistas con Acceso en el Menú</span>
                </span>
                <span className="font-mono text-xs text-on-surface-variant">
                  {activeRoleConfig?.allowedTabs?.length} de {SYSTEM_MODULES.length} activos
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {SYSTEM_MODULES.map(mod => {
                  const isAllowed = (activeRoleConfig?.allowedTabs || []).includes(mod.id);
                  return (
                    <div
                      key={mod.id}
                      onClick={() => handleToggleModuleForRole(selectedRoleForMatrix, mod.id)}
                      className={`p-3.5 rounded-lg border cursor-pointer transition flex items-start justify-between gap-3 ${
                        isAllowed
                          ? 'bg-surface-container-high border-primary/60 text-ink'
                          : 'bg-surface-container-lowest/60 border-outline-variant/60 text-on-surface-variant hover:border-outline-variant'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon name={mod.icon} className={`text-[20px] shrink-0 mt-0.5 ${ isAllowed ? 'text-primary' : 'text-on-surface-variant' }`} />
                        <div>
                          <span className={`font-space text-xs font-bold block ${isAllowed ? 'text-ink' : 'text-on-surface-variant'}`}>
                            {mod.label}
                          </span>
                          <span className="font-jakarta text-xs text-on-surface-variant leading-tight block mt-0.5">
                            {mod.desc}
                          </span>
                        </div>
                      </div>

                      <div className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isAllowed
                          ? 'bg-primary border-primary text-on-primary'
                          : 'border-outline-variant bg-surface-container'
                      }`}>
                        {isAllowed && <Icon name="check" className="text-sm" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sub-Sección B: Acciones Operativas Permitidas */}
            <div className="pt-4 border-t border-outline-variant">
              <span className="font-space text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5 mb-3">
                <Icon name="verified" className="text-primary text-[18px]" />
                <span>Acciones Operativas Permitidas</span>
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SYSTEM_ACTIONS.map(action => {
                  const isActionAllowed = Boolean(activeRoleConfig?.actions?.[action.id]);
                  return (
                    <div
                      key={action.id}
                      onClick={() => handleToggleActionForRole(selectedRoleForMatrix, action.id)}
                      className={`p-3.5 rounded-lg border cursor-pointer transition flex items-center justify-between gap-3 ${
                        isActionAllowed
                          ? 'bg-surface-container-high border-primary/60 text-ink'
                          : 'bg-surface-container-lowest/60 border-outline-variant/60 text-on-surface-variant hover:border-outline-variant'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`w-2 h-2 rounded-full ${isActionAllowed ? 'bg-primary' : 'bg-outline-variant'}`}></span>
                        <span className={`font-space text-xs font-medium ${isActionAllowed ? 'text-ink' : 'text-on-surface-variant'}`}>
                          {action.label}
                        </span>
                      </div>

                      <div className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isActionAllowed
                          ? 'bg-primary border-primary text-on-primary'
                          : 'border-outline-variant bg-surface-container'
                      }`}>
                        {isActionAllowed && <Icon name="check" className="text-sm" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          MODAL: REGISTRAR / ASIGNAR USUARIO
      ══════════════════════════════════════════ */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-surface-container border border-outline-variant rounded-xl max-w-md w-full p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2 text-primary">
                <Icon name="person_add" className="text-[20px]" />
                <h3 className="font-space text-sm font-bold text-ink uppercase tracking-wider">
                  Registrar Usuario en Workspace
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddUserModalOpen(false)}
                className="text-on-surface-variant hover:text-ink" aria-label="Cerrar">
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="font-space text-xs text-ink">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Ej. Ing. Diana Robles"
                  className="h-9 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 font-jakarta text-xs text-ink focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-space text-xs text-ink">Correo Electrónico *</label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="diana@cooperativa.org"
                  className="h-9 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 font-jakarta text-xs text-ink focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-space text-xs text-ink">Organización / Entidad</label>
                <input
                  type="text"
                  value={newUserOrg}
                  onChange={(e) => setNewUserOrg(e.target.value)}
                  placeholder="Ej. Cooperativa Andina / PYME"
                  className="h-9 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 font-jakarta text-xs text-ink focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-space text-xs text-ink">Rol Asignado *</label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                  className="h-9 bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 font-space text-xs text-ink focus:outline-none focus:border-primary"
                >
                  {availableRoles.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <span className="font-jakarta text-xs text-on-surface-variant mt-0.5">
                  {newUserRole === 'Colaborador'
                    ? 'Acceso acotado a crear roles, historias de usuario e interfaces.'
                    : 'Permisos completos según la matriz configurada.'}
                </span>
              </div>

              <div className="pt-3 border-t border-outline-variant flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant font-space text-xs text-on-surface-variant hover:text-ink"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary font-space text-xs font-bold uppercase tracking-wider"
                >
                  Guardar Usuario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
