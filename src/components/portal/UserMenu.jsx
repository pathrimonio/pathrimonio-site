import React from 'react';
import Icon from '../ui/Icon';

export default function UserMenu({ user, onLogout }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);

  // Close on outside click
  React.useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const roleColors = {
    'Admin': 'text-ink-2',
    'Fintech Lead': 'text-ink-2',
    'Desarrollador': 'text-ink-2',
    'Auditora de Impacto': 'text-ink-2',
    'Colaborador': 'text-ink-2',
    'Socio / Cliente': 'text-ink-2',
    'Usuario Registrado': 'text-ink-2',
    'Product Owner': 'text-ink-2',
    'Cliente': 'text-ink-2'
  };

  const roleBadgeColors = {
    'Admin': 'bg-raised border-rule text-ink-2',
    'Fintech Lead': 'bg-raised border-rule text-ink-2',
    'Desarrollador': 'bg-raised border-rule text-ink-2',
    'Auditora de Impacto': 'bg-raised border-rule text-ink-2',
    'Colaborador': 'bg-raised border-rule text-ink-2',
    'Socio / Cliente': 'bg-raised border-rule text-ink-2',
    'Usuario Registrado': 'bg-raised border-rule text-ink-2',
    'Product Owner': 'bg-raised border-rule text-ink-2',
    'Cliente': 'bg-raised border-rule text-ink-2'
  };

  const avatarBg = {
    'Admin': 'bg-raised',
    'Fintech Lead': 'bg-raised',
    'Desarrollador': 'bg-raised',
    'Auditora de Impacto': 'bg-raised',
    'Colaborador': 'bg-raised',
    'Socio / Cliente': 'bg-raised',
    'Usuario Registrado': 'bg-raised',
    'Product Owner': 'bg-raised',
    'Cliente': 'bg-raised'
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-surface-container-high transition-colors group"
        title={`${user.name} · ${user.role}`}
      >
        <div className={`w-7 h-7 rounded-full ${avatarBg[user.role] || 'bg-raised'} flex items-center justify-center font-space text-xs font-bold text-ink border border-rule shrink-0`}>
          {user.avatar}
        </div>
        <div className="hidden sm:flex flex-col items-start">
          <span className="font-space text-xs text-ink font-semibold leading-tight truncate max-w-24">
            {user.name.split(' ')[0]}
          </span>
          <span className={`font-space text-xs leading-tight ${roleColors[user.role] || 'text-ink-2'}`}>
            {user.role}
          </span>
        </div>
        <Icon name={open ? 'expand_less' : 'expand_more'} className="text-sm text-on-surface-variant group-hover:text-ink transition-colors hidden sm:block" />
      </button>

      {/* Dropdown Menu */}
      {open && (
        <div className="absolute right-0 top-full mt-1 w-64 bg-surface-container border border-outline-variant rounded-lg z-50 py-1.5 overflow-hidden">
          {/* User identity header */}
          <div className="px-4 py-3 border-b border-outline-variant flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full ${avatarBg[user.role] || 'bg-raised'} flex items-center justify-center font-space text-sm font-bold text-ink border border-rule shrink-0`}>
              {user.avatar}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-space text-sm text-ink font-bold truncate">{user.name}</span>
              {user.organization && (
                <span className="font-space text-xs text-primary truncate flex items-center gap-1 font-semibold">
                  <Icon name="domain" className="text-xs" />
                  <span>{user.organization}</span>
                </span>
              )}
              <span className="font-jakarta text-xs text-on-surface-variant truncate">{user.email}</span>
              <span className={`mt-0.5 inline-block px-1.5 py-0 rounded border text-xs font-space font-semibold w-fit ${roleBadgeColors[user.role] || ''}`}>
                {user.role}
              </span>
            </div>
          </div>

          {/* Permissions list */}
          <div className="px-4 py-2.5 border-b border-outline-variant">
            <p className="font-space text-xs text-on-surface-variant uppercase tracking-wider mb-1.5">Permisos activos</p>
            <div className="flex flex-wrap gap-1">
              {(user.permissions || []).map(p => (
                <span key={p} className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant/60 text-xs font-space text-on-surface capitalize">
                  {p}
                </span>
              ))}
            </div>
          </div>

          {/* Menu Actions */}
          <div className="py-1">
            <button className="w-full px-4 py-2 text-left font-space text-xs text-on-surface-variant hover:text-ink hover:bg-surface-container-high transition-colors flex items-center gap-2.5">
              <Icon name="account_circle" className="text-[16px] text-primary" />
              Mi Perfil de Analista
            </button>
            <button className="w-full px-4 py-2 text-left font-space text-xs text-on-surface-variant hover:text-ink hover:bg-surface-container-high transition-colors flex items-center gap-2.5">
              <Icon name="notifications" className="text-[16px] text-primary" />
              Centro de Notificaciones
            </button>
            <button className="w-full px-4 py-2 text-left font-space text-xs text-on-surface-variant hover:text-ink hover:bg-surface-container-high transition-colors flex items-center gap-2.5">
              <Icon name="settings" className="text-[16px] text-primary" />
              Preferencias del Workspace
            </button>
          </div>

          {/* Logout */}
          <div className="border-t border-outline-variant py-1">
            <button
              onClick={() => { setOpen(false); onLogout(); }}
              className="w-full px-4 py-2 text-left font-space text-xs text-error hover:bg-error-container/30 transition-colors flex items-center gap-2.5"
            >
              <Icon name="logout" className="text-[16px]" />
              Cerrar Sesión
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
