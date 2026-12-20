import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../ui/Icon';
import { PROJECT_ROLE_OPTIONS, projectRoleLabel } from '../../lib/portal/projectRoles';

const initialsOf = (name) => String(name || '')
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0]?.toUpperCase())
  .join('');

const fieldClass = 'h-9 px-2 bg-surface-container border border-outline-variant rounded-lg text-xs font-jakarta text-ink focus:border-primary focus:outline-none';

export default function InviteProjectMemberModal({
  isOpen,
  onClose,
  project,
  currentUser,
  knownEmails = [],
  onLoad,
  onInvite,
  onRemove,
  onCancelInvitation
}) {
  const [people, setPeople] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [busy, setBusy] = useState(false);

  const currentEmail = String(currentUser?.email || '').toLowerCase();
  const projectId = project?.id || null;

  const ownerCount = useMemo(
    () => people.filter((member) => member.role === 'owner').length,
    [people]
  );

  const reload = useCallback(async () => {
    if (!projectId || !onLoad) return;
    setLoading(true);
    setLoadError('');
    try {
      const result = await onLoad(projectId);
      setPeople(result?.people || []);
      setInvitations(result?.invitations || []);
    } catch (error) {
      setLoadError(error?.message || 'No se pudo leer quién tiene acceso.');
    } finally {
      setLoading(false);
    }
  }, [projectId, onLoad]);

  useEffect(() => {
    if (!isOpen) return;
    setEmail('');
    setRole('editor');
    setBusy(false);
    reload();
  }, [isOpen, reload]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const runAndReload = async (action) => {
    if (busy) return false;
    setBusy(true);
    const ok = await action();
    setBusy(false);
    if (ok) await reload();
    return ok;
  };

  const handleInvite = async (event) => {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;
    const ok = await runAndReload(() => onInvite?.({ email: cleanEmail, role }));
    if (ok) setEmail('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-members-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="relative w-full max-w-lg bg-surface-container border border-outline-variant rounded-2xl flex flex-col max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/60 bg-surface-container-low shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2">
              <Icon name="group_add" className="text-[20px]" />
            </div>
            <div>
              <h2 id="project-members-title" className="font-space text-sm font-bold text-ink">Personas del proyecto</h2>
              <p className="font-jakarta text-xs text-on-surface-variant">
                {project?.name || 'Proyecto'} · solo ellas ven y trabajan este proyecto
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink hover:bg-surface-container-high transition-colors"
            aria-label="Cerrar"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 overflow-y-auto">
          <form
            onSubmit={handleInvite}
            className="flex flex-col gap-2.5 p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/60"
          >
            <label htmlFor="invite-email" className="font-space text-xs font-semibold text-ink">Invitar por correo</label>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
              <input
                id="invite-email"
                type="email"
                required
                autoComplete="off"
                list={knownEmails.length ? 'invite-known-emails' : undefined}
                placeholder="persona@empresa.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={fieldClass}
              />
              {knownEmails.length > 0 && (
                <datalist id="invite-known-emails">
                  {knownEmails.map((known) => <option key={known} value={known} />)}
                </datalist>
              )}
              <select
                aria-label="Rol en el proyecto"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                className={fieldClass}
              >
                {PROJECT_ROLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <p className="text-xs font-jakarta text-on-surface-variant">
              {PROJECT_ROLE_OPTIONS.find((option) => option.value === role)?.hint}
            </p>
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="h-9 rounded-lg bg-primary text-on-primary hover:bg-amber font-space text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Icon name="person_add" className="text-[16px]" />
              <span>{busy ? 'Guardando…' : 'Invitar'}</span>
            </button>
            <p className="text-xs font-jakarta text-on-surface-variant leading-relaxed">
              Si ya tiene cuenta, entra al proyecto ahora. Si no, la invitación queda pendiente y entra en cuanto se registre con ese correo.
            </p>
          </form>

          <section className="flex flex-col gap-2" aria-busy={loading}>
            <div className="flex items-center justify-between">
              <span className="font-space text-xs font-semibold text-ink">Con acceso</span>
              <span className="font-mono text-xs text-on-surface-variant">{people.length}</span>
            </div>

            {loadError && (
              <p role="alert" className="text-xs font-jakarta text-error p-3 rounded-lg bg-error/10 border border-error/30">
                {loadError}
              </p>
            )}

            {!loadError && !loading && people.length === 0 && (
              <p className="text-xs font-jakarta text-on-surface-variant p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
                Todavía nadie tiene acceso a este proyecto. Invita a alguien con su correo.
              </p>
            )}

            <div className="flex flex-col gap-1.5">
              {people.map((member) => {
                const isCurrentUser = String(member.email || '').toLowerCase() === currentEmail;
                const isLastOwner = member.role === 'owner' && ownerCount <= 1;
                const canRemove = !isCurrentUser && !isLastOwner;
                return (
                  <div
                    key={member.membershipId}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-surface-container-lowest border border-outline-variant/60"
                  >
                    <div className="w-7 h-7 rounded-full border border-outline-variant flex items-center justify-center font-space text-xs font-semibold text-ground bg-info">
                      {initialsOf(member.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-space text-xs font-semibold text-ink truncate">{member.name}</span>
                        {isCurrentUser && (
                          <span className="px-1.5 py-0.5 rounded bg-primary/10 border border-primary/30 text-primary font-mono text-xs">TÚ</span>
                        )}
                      </div>
                      <span className="block font-jakarta text-xs text-on-surface-variant truncate">{member.email}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-xs font-space text-on-surface-variant shrink-0">
                      {projectRoleLabel(member.role)}
                    </span>
                    <button
                      type="button"
                      onClick={() => runAndReload(() => onRemove?.(member.membershipId))}
                      disabled={!canRemove || busy}
                      className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-error/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                      aria-label={`Quitar a ${member.name}`}
                      title={isCurrentUser ? 'No puedes quitarte a ti mismo' : isLastOwner ? 'El proyecto necesita al menos un dueño' : 'Quitar acceso'}
                    >
                      <Icon name="person_remove" className="text-[16px]" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {invitations.length > 0 && (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-space text-xs font-semibold text-ink">Invitaciones pendientes</span>
                <span className="font-mono text-xs text-on-surface-variant">{invitations.length}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {invitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg border border-dashed border-outline-variant"
                  >
                    <Icon name="schedule"className="text-[16px] text-on-surface-variant" />
                    <span className="min-w-0 flex-1 font-jakarta text-xs text-ink truncate">{invitation.email}</span>
                    <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-xs font-space text-on-surface-variant shrink-0">
                      {projectRoleLabel(invitation.role)}
                    </span>
                    <button
                      type="button"
                      onClick={() => runAndReload(() => onCancelInvitation?.(invitation.id))}
                      disabled={busy}
                      className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-error/10 disabled:opacity-30 transition-colors shrink-0"
                      aria-label={`Cancelar la invitación de ${invitation.email}`}
                      title="Cancelar invitación"
                    >
                      <Icon name="close" className="text-[16px]" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
