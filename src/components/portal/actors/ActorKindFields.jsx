import React from 'react';
import { ACTOR_KINDS, suggestRoleKey } from '../../../lib/actors/actorKinds';

export default function ActorKindFields({
  kind,
  onKindChange,
  name = '',
  usesSystem = true,
  onUsesSystemChange,
  softwareRoleIds = [],
  onToggleRole,
  softwareRoles = [],
  roleKey = '',
  onRoleKeyChange,
  representedActors = []
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de registro">
        {Object.values(ACTOR_KINDS).map((option) => {
          const active = kind === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={!onKindChange}
              onClick={() => onKindChange?.(option.id)}
              className={`text-left p-3 rounded-xl border flex gap-2.5 transition-colors disabled:cursor-default ${
                active
                  ? 'bg-primary/10 border-primary text-white'
                  : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant enabled:hover:text-white enabled:cursor-pointer'
              }`}
            >
              <span className={`material-symbols-outlined text-[20px] ${active ? 'text-primary' : ''}`}>{option.icon}</span>
              <span className="flex flex-col gap-0.5">
                <span className="font-space text-xs font-semibold">{option.label}</span>
                <span className="font-jakarta text-[10px] leading-snug opacity-80">{option.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      {kind === 'business' && (
        <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/70 flex flex-col gap-2.5">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={usesSystem}
              onChange={(e) => onUsesSystemChange?.(e.target.checked)}
              className="rounded border-outline-variant text-primary focus:ring-0"
            />
            <span className="font-space text-xs text-white">Usa el software del proyecto</span>
          </label>

          {usesSystem ? (
            <div className="flex flex-col gap-1.5">
              <span className="font-space text-[11px] text-on-surface-variant">Inicia sesión con el rol de usuario:</span>
              {softwareRoles.length === 0 ? (
                <span className="font-jakarta text-[11px] text-amber-300">
                  Aún no hay roles de usuario del software. Regístralos en la pestaña «Roles de usuario del software» y vuelve a vincularlos.
                </span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {softwareRoles.map((role) => {
                    const checked = softwareRoleIds.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => onToggleRole?.(role.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono text-[11px] cursor-pointer transition-colors ${
                          checked
                            ? 'bg-sky-500/15 border-sky-500/50 text-sky-200'
                            : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[13px]">{checked ? 'check' : 'add'}</span>
                        {role.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <span className="font-jakarta text-[11px] text-on-surface-variant">
              Participa en el proceso sin iniciar sesión (recibe notificaciones, documentos o atención de otro actor).
            </span>
          )}
        </div>
      )}

      {kind === 'software_role' && (
        <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/70 flex flex-col gap-2.5">
          <div className="flex flex-col gap-1">
            <label className="font-space text-xs text-white font-medium" htmlFor="actor-role-key">
              Clave del rol en el software
            </label>
            <input
              id="actor-role-key"
              type="text"
              value={roleKey}
              onChange={(e) => onRoleKeyChange?.(e.target.value)}
              placeholder={suggestRoleKey(name) || 'ej. cajero'}
              className="w-full h-8 bg-surface-container border border-outline-variant rounded-lg px-2.5 font-mono text-xs text-white focus:outline-none focus:border-primary"
            />
            <span className="font-jakarta text-[10px] text-on-surface-variant">
              Identificador que usará el RBAC del software (tabla de roles, claims del token, guards de rutas).
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-space text-[11px] text-on-surface-variant">Actores del negocio que lo usan:</span>
            {representedActors.length ? (
              <div className="flex flex-wrap gap-1.5">
                {representedActors.map((actor) => (
                  <span
                    key={actor.id}
                    className="px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 font-mono text-[11px]"
                  >
                    {actor.name}
                  </span>
                ))}
              </div>
            ) : (
              <span className="font-jakarta text-[11px] text-amber-300">
                Ningún actor del negocio lo usa todavía. Vincúlalo desde el actor o en la matriz Actor ↔ Rol.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
