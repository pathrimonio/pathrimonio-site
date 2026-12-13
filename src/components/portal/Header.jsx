import React from 'react';
import { Bell, Menu, UserPlus } from 'lucide-react';
import UserMenu from './UserMenu';
import Icon from '../ui/Icon';

export default function Header({ 
  onToggleSidebar, 
  user, 
  onLogout,
  activeProject,
  projectUsers = [],
  onInvite
}) {
  const currentEmail = String(user?.email || '').toLowerCase();
  const collaborators = (projectUsers || []).filter(
    (member) => String(member.email || '').toLowerCase() !== currentEmail
  );
  const visibleCollaborators = collaborators.slice(0, 2);
  const hiddenCollaborators = collaborators.slice(2);
  const initialsOf = (name) => String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <header className="fixed top-0 left-0 lg:left-[var(--portal-left,16rem)] right-0 xl:right-[var(--portal-right,0px)] transition-[left,right] duration-[var(--t-base)] ease-out h-14 bg-ground z-30 border-b border-rule px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-x-3 min-w-0">
        <button type="button" onClick={onToggleSidebar} aria-label="Abrir menú del portal" className="btn-ghost lg:hidden h-10 w-10 p-0">
          <Menu size={20} aria-hidden="true" />
        </button>

        <nav aria-label="Ubicación" className="flex items-center gap-x-2 text-ui min-w-0">
          <span className="text-ink-2 hidden sm:inline">Pathrimonio</span>
          <span className="text-muted hidden sm:inline" aria-hidden="true">/</span>
          <span className="text-ink font-semibold truncate flex items-center gap-1.5">
            <Icon name={activeProject?.icon || 'apps'} className="text-[16px] text-ink-2" />
            <span className="truncate">{activeProject?.name || 'Portal Core'}</span>
          </span>
        </nav>

        <span className="hidden md:inline-flex code-chip max-w-[180px] truncate">
          {activeProject?.status || 'Sprint Activo'}
        </span>
      </div>

      <div className="flex items-center gap-x-2">
        {(collaborators.length > 0 || onInvite) && (
          <div className="hidden sm:flex items-center gap-1.5">
            {collaborators.length > 0 && (
              <div className="flex items-center -space-x-1.5" title={`Equipo de ${activeProject?.shortName || activeProject?.name || 'Pathrimonio'}`}>
                {visibleCollaborators.map((member) => (
                  <div
                    key={member.id || member.email}
                    className="w-7 h-7 rounded-full border-2 border-ground bg-raised flex items-center justify-center text-xs font-semibold text-ink"
                    title={`${member.name}${member.role ? ` · ${member.role}` : ''}`}
                  >
                    {member.avatar || initialsOf(member.name)}
                  </div>
                ))}
                {hiddenCollaborators.length > 0 && (
                  <div
                    className="w-7 h-7 rounded-full border-2 border-ground bg-raised flex items-center justify-center text-xs font-semibold text-ink-2 tabular-nums"
                    title={hiddenCollaborators.map((member) => member.name).join(', ')}
                  >
                    +{hiddenCollaborators.length}
                  </div>
                )}
              </div>
            )}

            {onInvite && (
              <button
                type="button"
                onClick={onInvite}
                aria-label={collaborators.length > 0 ? 'Gestionar usuarios del proyecto' : 'Invitar usuario al proyecto'}
                className="w-8 h-8 rounded-full border border-dashed border-rule-strong text-ink-2 hover:text-ink hover:border-ink flex items-center justify-center transition-colors"
                title={collaborators.length > 0 ? 'Gestionar usuarios del proyecto' : 'Invitar usuario al proyecto'}
              >
                <UserPlus size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <button type="button" aria-label="Notificaciones" title="Notificaciones" className="btn-ghost h-10 w-10 p-0">
          <Bell size={18} aria-hidden="true" />
        </button>

        {user && <UserMenu user={user} onLogout={onLogout} />}
      </div>
    </header>
  );
}
