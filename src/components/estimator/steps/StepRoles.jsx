import React from 'react';
import { ArrowLeft, ArrowRight, Minus, Plus, AlertTriangle } from 'lucide-react';
import { ADMIN_ROLES } from '../../../data/pricingRules';

export default function StepRoles({
  adminRoles,
  totalAdminUsers,
  unitSocioPrice,
  onRoleCountChange,
  onBack,
  onNext
}) {
  return (
    <div className="animate-step-enter flex flex-col gap-6">
      <div className="flex items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-ink mb-1">
            2. Roles de tu Equipo
          </h3>
          <p className="text-xs text-ink-2">
            Tarifa Socio:{' '}
            <strong className="text-ink font-mono">
              $1 USD/día (${unitSocioPrice}/mes)
            </strong>{' '}
            por rol operativo activo.
          </p>
        </div>

        <div className="text-right shrink-0 px-3 py-1.5 rounded-[8px] bg-ground border border-rule">
          <span className="text-xs font-mono uppercase tracking-wider text-ink-2 block">
            Total Roles
          </span>
          <span className="text-lg font-bold font-mono tabular-nums text-amber-text">
            {totalAdminUsers}
          </span>
        </div>
      </div>

      {/* Grid de 2 columnas con contadores compactos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {ADMIN_ROLES.map((role) => {
          const selectedRole = adminRoles.find((r) => r.role === role.id);
          const count = selectedRole ? selectedRole.count : 0;
          const isSelected = count > 0;

          return (
            <div
              key={role.id}
              className={`p-4 rounded-[8px] border transition flex items-center justify-between gap-3 ${
                isSelected
                  ? 'bg-raised border-rule-strong'
                  : 'bg-ground border-rule hover:border-rule-strong'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-ink truncate">
                    {role.name}
                  </span>
                  <span className="text-xs font-mono px-1.5 py-0.5 rounded-[4px] bg-card border border-rule text-ink-2 shrink-0 tabular-nums">
                    ${unitSocioPrice}/mes
                  </span>
                </div>
                <p className="text-xs text-ink-2 line-clamp-1" title={role.desc}>
                  {role.desc}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onRoleCountChange(role.id, -1)}
                  disabled={count === 0}
                  aria-label={`Quitar usuario de ${role.name}`}
                  className="w-8 h-8 rounded-[4px] border border-rule-strong bg-ground hover:bg-card disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-ink transition-colors cursor-pointer"
                >
                  <Minus size={13} strokeWidth={2} />
                </button>
                <span
                  className={`w-7 text-center font-mono font-bold text-sm tabular-nums ${
                    isSelected ? 'text-amber-text' : 'text-ink-2'
                  }`}
                >
                  {count}
                </span>
                <button
                  type="button"
                  onClick={() => onRoleCountChange(role.id, 1)}
                  aria-label={`Agregar usuario a ${role.name}`}
                  className="w-8 h-8 rounded-[4px] border border-ink bg-ink hover:bg-ink-2 flex items-center justify-center text-ground transition-colors cursor-pointer"
                >
                  <Plus size={13} strokeWidth={2} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {totalAdminUsers === 0 && (
        <div className="p-3 rounded-[8px] bg-warn/10 border border-warn/40 text-xs text-ink flex items-center gap-2">
          <AlertTriangle size={14} className="text-amber-text shrink-0" />
          <span>Activa al menos 1 rol operativo para continuar al siguiente paso.</span>
        </div>
      )}

      {/* Navegación */}
      <div className="pt-4 border-t border-rule flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[4px] border border-rule-strong text-xs font-medium text-ink-2 hover:text-ink hover:bg-raised transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} strokeWidth={1.5} />
          <span>Atrás</span>
        </button>
        <button
          type="button"
          onClick={onNext}
          className="btn-accent group inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold cursor-pointer"
        >
          <span>Continuar a Canales</span>
          <ArrowRight
            size={14}
            strokeWidth={2}
            className="transition-transform duration-150 group-hover:translate-x-[3px]"
          />
        </button>
      </div>
    </div>
  );
}
