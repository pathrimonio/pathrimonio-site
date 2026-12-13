import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ACTOR_KINDS, getActorKind } from '../../lib/actors/actorKinds';
import Icon from '../ui/Icon';

export default function ActorCard({
  actor,
  diffInfo = null,
  onEdit,
  onDuplicate,
  onDelete,
  onSelectForStory,
  linkedStoriesCount = 0,
  linkedInterfacesCount = 0,
  linkedRoles = [],
  representedActors = [],
  onNotify
}) {
  const kind = getActorKind(actor);
  const isRole = kind === 'software_role';
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareCoords, setShareCoords] = useState({ top: 0, left: 12, width: 320 });
  const shareTriggerRef = useRef(null);
  const sharePopoverRef = useRef(null);

  const updateSharePosition = () => {
    const el = shareTriggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    setShareCoords({ top: Math.max(12, rect.top - 8), left, width });
  };

  useEffect(() => {
    if (!shareOpen) return undefined;
    updateSharePosition();
    const handleViewportChange = () => updateSharePosition();
    const handlePointerDown = (event) => {
      if (
        shareTriggerRef.current?.contains(event.target) ||
        sharePopoverRef.current?.contains(event.target)
      ) {
        return;
      }
      setShareOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShareOpen(false);
    };
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [shareOpen]);

  // Helper for avatar colors
  const getColorClasses = (color) => {
    switch (color) {
      case 'emerald':
        return {
          bg: 'bg-ok/10 text-ok border-ok/30',
          badge: 'bg-ok/10 text-ok border-ok/30'
        };
      case 'sky':
        return {
          bg: 'bg-info/10 text-info border-info/30',
          badge: 'bg-info/10 text-info border-info/30'
        };
      case 'purple':
        return {
          bg: 'bg-line-magenta/10 text-line-magenta border-line-magenta/30',
          badge: 'bg-line-magenta/10 text-line-magenta border-line-magenta/30'
        };
      case 'cyan':
        return {
          bg: 'bg-info/10 text-info border-info/30',
          badge: 'bg-info/10 text-info border-info/30'
        };
      case 'amber':
        return {
          bg: 'bg-warn/10 text-warn border-warn/30',
          badge: 'bg-warn/10 text-warn border-warn/30'
        };
      default:
        return {
          bg: 'bg-primary/10 text-primary border-primary/30',
          badge: 'bg-primary/10 text-primary border-primary/30'
        };
    }
  };

  const colorStyles = getColorClasses(actor.color);

  // Share direct link for collaborators to complete user stories for this role
  const handleCopyCollaboratorLink = () => {
    const origin = window.location.origin;
    const roleParam = encodeURIComponent(actor.name);
    const link = `${origin}/#portal?tab=stories&role=${roleParam}`;
    
    if (navigator.clipboard) {
      navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
      onNotify?.(`Enlace de colaboración copiado. Compártelo con "${actor.assignedWorkerName || actor.name}" para que complete sus Historias de Usuario.`);
    }
  };

  return (
    <article className="group w-1/4 min-w-[280px] max-w-[360px] shrink-0 bg-surface-container-low border border-outline-variant rounded-2xl p-6 flex flex-col gap-5 hover:border-primary/50 transition duration-200 shadow-md">
      
      {/* ── 1. Header: Avatar, Nombre de Rol & Nivel de Permiso ── */}
      <div className="flex flex-col gap-3.5 border-b border-outline-variant/60 pb-4">
        {/* Fila superior: Ícono y Nivel de Permiso */}
        <div className="flex items-center justify-between gap-3">
          <div className={`w-12 h-12 rounded-xl border flex items-center justify-center font-space font-bold shrink-0 shadow-inner ${colorStyles.bg}`}>
            <Icon name={actor.avatarIcon || 'person'} className="text-[26px]" />
          </div>

          {isRole ? (
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-space font-semibold ${colorStyles.badge}`}>
              <Icon name="security" className="text-[15px]" />
              <span>{actor.permissionLevel || 'Sin nivel'}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-space font-semibold bg-ok/10 text-ok border-ok/30">
              <Icon name={actor.usesSystem === false ? 'person_off' : 'login'} className="text-[15px]" />
              <span>{actor.usesSystem === false ? 'No usa el sistema' : 'Usa el sistema'}</span>
            </div>
          )}
        </div>

        {/* Fila inferior: Nombre de Rol y Metadatos */}
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-space text-base sm:text-lg font-bold text-ink group-hover:text-primary transition-colors tracking-tight truncate">
              {actor.name}
            </h3>
            {actor.isPrimaryRole && (
              <span className="px-2 py-0.5 rounded bg-primary/20 text-primary border border-primary/40 font-space text-xs font-bold uppercase tracking-wider">
                Rol Principal
              </span>
            )}
            {diffInfo && (
              <span
                className={`px-2 py-0.5 rounded border font-space text-xs font-bold uppercase tracking-wider ${
                  diffInfo.review_status === 'approved'
                    ? 'bg-ok/15 text-ok border-ok/40'
                    : diffInfo.review_status === 'observed'
                      ? 'bg-error/15 text-error border-error/40'
                      : 'bg-warn/15 text-warn border-warn/40'
                }`}
              >
                {diffInfo.change_kind === 'created' ? 'Nuevo post-envío' : 'Editado post-envío'} ·{' '}
                {diffInfo.review_status === 'approved'
                  ? 'Aprobado'
                  : diffInfo.review_status === 'observed'
                    ? 'Observado'
                    : 'Pend. revisión'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mt-1 flex-wrap text-xs">
            <span
              className={`inline-flex items-center gap-1 font-space text-xs font-bold uppercase tracking-wider ${isRole ? 'text-info' : 'text-ok'}`}
            >
              <Icon name={ACTOR_KINDS[kind].icon} className="text-caption" />
              {ACTOR_KINDS[kind].label}
            </span>
            {!isRole && actor.category && (
              <>
                <span className="text-muted" aria-hidden="true">•</span>
                <span className="font-space text-xs text-on-surface-variant font-medium">{actor.category}</span>
              </>
            )}
            {isRole && actor.roleKey && (
              <>
                <span className="text-muted" aria-hidden="true">•</span>
                <code className="font-mono text-xs text-info">{actor.roleKey}</code>
              </>
            )}
            <span className="text-muted" aria-hidden="true">•</span>
            <span className="font-mono text-xs text-primary">
              {linkedStoriesCount} {linkedStoriesCount === 1 ? 'Historia' : 'Historias'}
            </span>
            <span className="text-muted" aria-hidden="true">•</span>
            <span className="font-mono text-xs text-ok">
              {linkedInterfacesCount} {linkedInterfacesCount === 1 ? 'Interfaz' : 'Interfaces'}
            </span>
          </div>
        </div>
      </div>

      {/* ── 2. Description (Business Context) ── */}
      <div className="bg-surface-container-highest/50 border border-outline-variant/70 rounded-xl p-3.5 flex flex-col gap-1.5">
        <span className="font-space font-semibold text-ink uppercase text-xs tracking-wider flex items-center gap-1.5">
          <Icon name="info" className="text-primary text-[15px]" />
          <span>{isRole ? 'Qué permite este rol en el software' : 'Contexto & Responsabilidad del Negocio'}</span>
        </span>
        <p className="font-jakarta text-xs text-on-surface-variant leading-relaxed">
          {actor.description}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <span className="font-space text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
          <Icon name={isRole ? 'groups' : 'admin_panel_settings'} className={`text-[15px] ${isRole ? 'text-ok' : 'text-info'}`} />
          <span>{isRole ? `Actores del negocio que lo usan (${representedActors.length})` : `Roles de usuario del software (${linkedRoles.length})`}</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {(isRole ? representedActors : linkedRoles).map((item) => (
            <span
              key={item.id}
              className={`px-2.5 py-1 rounded-lg border text-xs font-mono ${
                isRole ? 'bg-ok/10 border-ok/30 text-ok' : 'bg-info/10 border-info/30 text-info'
              }`}
            >
              {item.name}
            </span>
          ))}
          {isRole && representedActors.length === 0 && (
            <span className="text-warn text-xs italic">Ningún actor del negocio usa este rol.</span>
          )}
          {!isRole && actor.usesSystem !== false && linkedRoles.length === 0 && (
            <span className="text-warn text-xs italic">Usa el sistema pero no tiene rol de usuario asignado.</span>
          )}
          {!isRole && actor.usesSystem === false && (
            <span className="text-on-surface-variant text-xs italic">Participa sin iniciar sesión en el software.</span>
          )}
        </div>
      </div>

      {/* ── 3. Permitted System Areas / Modules ── */}
      <div className="flex flex-col gap-2">
        <span className="font-space text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
          <Icon name="lock_open" className="text-info text-[15px]" />
          <span>
            {isRole ? 'Módulos con permiso' : 'Áreas de negocio en las que participa'} ({actor.systemAreas?.length || 0})
          </span>
        </span>

        <div className="flex flex-wrap gap-1.5">
          {(actor.systemAreas || []).map((area, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-highest border border-outline-variant text-xs font-mono text-info"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-info"></span>
              <span>{area}</span>
            </span>
          ))}
          {(!actor.systemAreas || actor.systemAreas.length === 0) && (
            <span className="text-on-surface-variant text-xs italic">
              Sin áreas de negocio asignadas aún (definido por equipo de desarrollo).
            </span>
          )}
        </div>
      </div>

      {/* ── 5. Actions Footer ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/60 text-xs">
        <div className="flex items-center gap-2">
          {/* Quick trigger to create User Story with this role */}
          <button
            onClick={() => onSelectForStory?.(actor)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 border border-primary/30 text-primary font-space font-semibold text-xs transition-colors"
            title="Crear nueva Historia de Usuario actuando como este Rol"
          >
            <Icon name="add_circle" className="text-[15px]" />
            <span>Crear HU como este Rol</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Share popover trigger */}
          <button
            ref={shareTriggerRef}
            onClick={() => setShareOpen((prev) => !prev)}
            className={`p-1.5 rounded-lg bg-surface-container border border-outline-variant transition-colors ${
              shareOpen
                ? 'text-info border-info/50'
                : 'text-on-surface-variant hover:bg-surface-container-high hover:text-ink'
            }`}
            title="Compartir con Trabajador"
          >
            <Icon name="share" className="text-[16px]" />
          </button>

          {shareOpen && typeof document !== 'undefined' && createPortal(
            <div
              ref={sharePopoverRef}
              style={{
                position: 'fixed',
                top: shareCoords.top,
                left: shareCoords.left,
                width: shareCoords.width,
                transform: 'translateY(-100%)',
                zIndex: 9999
              }}
              className="bg-surface-container-low border border-outline-variant rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center text-on-surface-variant shrink-0">
                  <Icon name="badge" className="text-[15px]" />
                </div>
                <div className="min-w-0">
                  <span className="font-space text-ink font-medium block truncate text-xs">
                    {actor.assignedWorkerName || 'Colaborador Asignado'}
                  </span>
                  <span className="font-mono text-xs text-on-surface-variant truncate block">
                    {actor.assignedWorker || 'Sin asignar'}
                  </span>
                </div>
              </div>
              <button
                onClick={handleCopyCollaboratorLink}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant hover:border-primary/50 text-xs font-space text-ink transition-colors shadow-sm ml-auto"
                title="Copiar enlace directo para que el trabajador responsable complete sus HUs"
              >
                <Icon name={copiedLink ? 'check' : 'share'} className="text-[15px] text-info" />
                <span>{copiedLink ? '¡Enlace Copiado!' : 'Compartir con Trabajador'}</span>
              </button>
            </div>,
            document.body
          )}

          {/* Duplicate */}
          <button
            onClick={() => onDuplicate?.(actor)}
            className="p-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-ink transition-colors"
            title="Duplicar definición de actor"
          >
            <Icon name="content_copy" className="text-[16px]" />
          </button>

          {/* Delete */}
          <button
            onClick={() => onDelete?.(actor.id)}
            className="p-1.5 rounded-lg bg-surface-container hover:bg-error/20 border border-outline-variant hover:border-error/30 text-on-surface-variant hover:text-error transition-colors"
            title="Eliminar rol"
          >
            <Icon name="delete" className="text-[16px]" />
          </button>

          {/* Edit */}
          <button
            onClick={() => onEdit?.(actor)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-ink font-space font-medium text-xs transition-colors"
            title="Editar detalles y permisos del actor"
          >
            <Icon name="edit" className="text-[15px]" />
            <span>Editar</span>
          </button>
        </div>
      </div>

    </article>
  );
}
