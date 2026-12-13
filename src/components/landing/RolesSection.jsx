import React from 'react';
import { FORMALIA_ENABLED } from '../../config/siteConfig';
import { ArrowRight, Lock, Check, Sparkles } from 'lucide-react';
import { CORE_ROLES } from './rolesData';
import { lineColor } from '../ui/lines';
import RoleRouteMap from './RoleRouteMap';

export default function RolesSection({ onNavigate }) {
  return (
    <section id="roles" className="w-full scroll-mt-16 py-20 lg:py-24 bg-card border-b border-rule">
      <div className="site-container">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12 lg:items-center mb-14">
          <div className="lg:col-span-5">
            <h2 className="text-[clamp(1.875rem,3vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-ink mb-4 max-w-[22ch]">
              Cada rol con su propia vista, permisos claros y auditoría real.
            </h2>
            <p className="text-body text-ink-2 max-w-[60ch] mb-6">
              A diferencia de un software genérico donde todos entran con la misma cuenta, aquí nadie comparte contraseñas ni ve información ajena a su área. Pagas{' '}
              <strong className="font-semibold text-ink">$1 USD al día por rol activo</strong> con trazabilidad completa de cada movimiento.
            </p>
            <p className="inline-flex items-center gap-2 text-ui font-semibold text-ink">
              <Lock size={16} strokeWidth={2} aria-hidden="true" />
              Cero contraseñas compartidas entre colaboradores
            </p>
          </div>
          <div className="lg:col-span-7">
            <RoleRouteMap surface="ground" />
          </div>
        </div>

        <ol className="relative border-t border-rule">
          {CORE_ROLES.map((role, index) => {
            const color = lineColor(role.line);
            const last = index === CORE_ROLES.length - 1;
            return (
              <li key={role.id} className="relative grid gap-6 border-b border-rule py-8 pl-10 lg:grid-cols-12 lg:gap-8">
                <span aria-hidden="true" className={`absolute left-[9px] top-0 w-[4px] ${last ? 'h-12' : 'bottom-0'} ${index === 0 ? 'top-8' : ''}`} style={{ background: color }} />
                <span aria-hidden="true" className="route-stop absolute left-[4px] top-[2.35rem] !h-[14px] !w-[14px] !border-[3.5px]" style={{ '--stop-color': color }} />

                <div className="lg:col-span-3">
                  <h3 className="text-[1.375rem] font-bold leading-tight text-ink">{role.title}</h3>
                  <span className="code-chip mt-2">{role.badge}</span>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-4">
                  <p className="text-body text-ink-2 max-w-[52ch]">{role.description}</p>
                  <ul className="flex flex-col gap-1.5">
                    {role.permissions.map((perm) => (
                      <li key={perm} className="flex items-center gap-2 text-ui text-ink">
                        <Check size={16} strokeWidth={2.25} className="shrink-0" style={{ color }} aria-hidden="true" />
                        {perm}
                      </li>
                    ))}
                  </ul>
                </div>

                <figure className="lg:col-span-4 rounded-lg border border-rule bg-ground p-4" aria-label={`Ejemplo de la pantalla de ${role.title}`}>
                  <figcaption className="flex items-center justify-between gap-3 text-caption text-muted mb-3">
                    <span className="truncate">{role.screenPreview.header}</span>
                    <span className="code-chip !py-0">Ejemplo</span>
                  </figcaption>
                  <p className="flex items-baseline gap-2 pb-3 mb-3 border-b border-rule">
                    <span className="font-mono text-[1.375rem] font-semibold tabular-nums text-ink">{role.screenPreview.metric}</span>
                    <span className="text-caption text-ink-2">{role.screenPreview.metricLabel}</span>
                  </p>
                  <ul className="flex flex-col gap-1.5">
                    {role.screenPreview.rows.map((row) => (
                      <li key={row.label} className="flex items-center justify-between gap-3 text-ui">
                        <span className="text-ink-2 truncate">{row.label}</span>
                        <span className="font-mono text-code text-ink shrink-0">{row.status}</span>
                      </li>
                    ))}
                  </ul>
                </figure>
              </li>
            );
          })}
        </ol>

        <div className="mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="text-ui text-ink-2 max-w-[56ch]">
            ¿Solo necesitas 2 roles o toda la operación conectada? Arma tu combinación exacta sin licencias sobrantes.
          </p>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {FORMALIA_ENABLED && (
              <a
                href="/formalia"
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onNavigate('/formalia');
                  }
                }}
                className="btn-secondary-ghost h-11 px-4 text-ui"
              >
                <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
                <span>Ordenar roles en Formalia</span>
              </a>
            )}
            <a href="#cotizador" className="btn-accent group h-11 px-5 text-ui">
              <span>Cotizar mis roles</span>
              <ArrowRight size={16} strokeWidth={2} className="transition-transform duration-[var(--t-quick)] group-hover:translate-x-[3px]" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
