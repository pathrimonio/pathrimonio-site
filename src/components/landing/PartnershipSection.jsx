import React, { useState } from 'react';
import { Check, X, ArrowRight, GraduationCap, Trophy, Route, ExternalLink } from 'lucide-react';
import { PATHWAY_PLAY_URL } from './initiativesData';

export default function PartnershipSection({
  pricingConfig = null,
  communityImpact = null,
  publishedProjects = [],
  onNavigate
}) {
  const [referralsCount, setReferralsCount] = useState(2);

  const unitRolePrice = Number(pricingConfig?.admin_role_monthly_usd ?? 30);
  const dailyRateLabel = Number((unitRolePrice / 30).toFixed(2).replace(/\.00$/, ''));
  const reqPartners = Math.max(1, Number(pricingConfig?.referral_credit_rule?.referrals_required ?? 2));
  const rewardMonths = Math.max(1, Number(pricingConfig?.referral_credit_rule?.bonus_role_months ?? 2));
  const fullPairs = Math.floor(referralsCount / reqPartners);
  const creditValue =
    fullPairs * unitRolePrice * rewardMonths +
    (referralsCount % reqPartners === 1 ? Math.round((unitRolePrice * rewardMonths) / (reqPartners * 2)) : 0);
  const monthsBonifiedSingleRole = fullPairs * rewardMonths;

  const eduMetric = communityImpact?.education?.metric || '+120 hrs';
  const eduLabel = communityImpact?.education?.label || 'talleres en vivo';
  const sportsMetric = communityImpact?.sports?.metric || '8 ligas';
  const sportsLabel = communityImpact?.sports?.label || 'iniciativas vecinales';

  const standardDrawbacks = [
    'Descapitalizas tu caja al inicio sin saber si el equipo lo adoptará.',
    'Cobros por hora cada vez que cambia una pantalla o tarifa.',
    'Trabas contractuales y dependencia cuando quieres exportar tus datos.',
    'Cero retorno comunitario ni acompañamiento en tu territorio.'
  ];
  const partnerBenefits = [
    ['$0 en implementación:', 'diseñamos y ponemos tu sistema en marcha sin descapitalizarte.'],
    ['Ajustes y acompañamiento incluidos:', 'mejoras operativas y soporte humano continuo.'],
    ['Propiedad total de tus datos:', 'exporta tus registros libremente en cualquier momento.'],
    ['Propósito comunitario real:', 'tu membresía financia talleres y deporte local.']
  ];
  const impact = [
    { icon: GraduationCap, figure: `${eduMetric} · ${eduLabel}`, title: 'Talleres en vivo de educación y valores', text: 'Cada suscripción financia capacitaciones presenciales y en vivo para equipos operativos, jóvenes y emprendedores locales.' },
    { icon: Trophy, figure: `${sportsMetric} · ${sportsLabel}`, title: 'Iniciativas deportivas comunitarias', text: 'Respaldamos campeonatos escolares, ligas de barrio y actividades deportivas impulsadas por organizaciones vecinales.' }
  ];

  return (
    <section id="socios" className="w-full scroll-mt-16 py-20 lg:py-24 bg-card border-b border-rule">
      <div className="site-container">
        <div className="max-w-3xl mb-12">
          <h2 className="text-[clamp(1.875rem,3vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-ink mb-4 max-w-[24ch]">
            Una alianza justa para PYMEs, con retorno directo en tu comunidad.
          </h2>
          <p className="text-body text-ink-2 max-w-[62ch]">
            Nuestro modelo de <strong className="font-semibold text-ink">${dailyRateLabel} USD/día por rol</strong> elimina las barreras financieras de entrada a cambio de permanencia y crecimiento compartido entre negocios reales.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 rounded-lg border border-rule overflow-hidden mb-10">
          <div className="p-6 sm:p-8 bg-ground flex flex-col gap-6">
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className="text-caption text-muted">Modelo tradicional · Mercado habitual</p>
                <h3 className="text-h2 text-ink mt-1">Tarifa Estándar</h3>
              </div>
            </header>
            <div>
              <p className="font-mono text-[1.75rem] font-semibold tabular-nums text-ink-2 line-through decoration-1 decoration-[var(--rule-strong)]">$2,500 – $5,000+</p>
              <p className="text-ui text-muted mt-1">Inversión inicial elevada antes de poder usar tu sistema</p>
            </div>
            <ul className="flex flex-col gap-3">
              {standardDrawbacks.map((item) => (
                <li key={item} className="flex items-start gap-3 text-ui text-ink-2">
                  <X size={16} strokeWidth={2} className="text-muted shrink-0 mt-0.5" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-5 border-t border-rule text-caption text-muted">Barrera financiera para negocios en crecimiento</p>
          </div>

          <div className="p-6 sm:p-8 bg-card flex flex-col gap-6 border-t lg:border-t-0 lg:border-l border-rule">
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-caption text-muted">
                  <span className="route-stop" data-state="active" aria-hidden="true" />
                  Alianza Pathrimonio · Beneficio activo
                </p>
                <h3 className="text-h2 text-ink mt-1">Tarifa Socio</h3>
              </div>
              <span className="code-chip">${dailyRateLabel} USD / día</span>
            </header>
            <div>
              <p className="flex items-baseline gap-2">
                <span className="font-mono text-[1.75rem] font-semibold tabular-nums text-ink">${unitRolePrice} USD</span>
                <span className="text-ui text-ink-2">/ mes por rol activo</span>
              </p>
              <p className="text-ui text-ink mt-1">
                Implementación inicial: <strong className="font-mono font-semibold">$0 USD</strong> con permanencia de 6 meses
              </p>
            </div>
            <ul className="flex flex-col gap-3">
              {partnerBenefits.map(([lead, rest]) => (
                <li key={lead} className="flex items-start gap-3 text-ui text-ink">
                  <Check size={16} strokeWidth={2.5} className="text-ok shrink-0 mt-0.5" aria-hidden="true" />
                  <span><strong className="font-semibold">{lead}</strong> {rest}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-5 border-t border-rule flex flex-wrap items-center justify-between gap-3">
              <span className="text-caption text-muted">Sin comisiones por venta</span>
              <a href="#cotizador" className="btn-accent group h-11 px-5 text-ui">
                <span>Cotizar mi sistema</span>
                <ArrowRight size={16} strokeWidth={2} className="transition-transform duration-[var(--t-quick)] group-hover:translate-x-[3px]" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-center py-8 border-y border-rule mb-10">
          <div className="lg:col-span-6">
            <h3 className="text-h3 text-ink">Bucle de crecimiento compartido</h3>
            <p className="text-body text-ink-2 mt-1">Por cada negocio que refieras, ganas créditos para sumar roles o meses gratis.</p>
          </div>
          <div className="lg:col-span-6 flex flex-wrap items-center gap-4 lg:justify-end">
            <div role="group" aria-label="Negocios referidos" className="inline-flex rounded-[4px] border border-rule-strong overflow-hidden">
              {[1, 2, 4, 6].map((num) => (
                <button
                  key={num}
                  type="button"
                  aria-pressed={referralsCount === num}
                  onClick={() => setReferralsCount(num)}
                  className={`h-10 max-sm:h-11 px-3.5 text-ui font-semibold tabular-nums border-l border-rule-strong first:border-l-0 transition-colors duration-[var(--t-quick)] ${
                    referralsCount === num ? 'bg-ink text-ground' : 'bg-card text-ink-2 hover:bg-raised'
                  }`}
                >
                  {num} {num === 1 ? 'ref.' : 'refs.'}
                </button>
              ))}
            </div>
            <p className="flex items-baseline gap-2" aria-live="polite">
              <span key={creditValue} className="digit-swap font-mono text-[1.5rem] font-semibold tabular-nums text-ink">${creditValue} USD</span>
              <span className="text-caption text-muted tabular-nums">
                {monthsBonifiedSingleRole > 0 ? `(${monthsBonifiedSingleRole} meses o ${monthsBonifiedSingleRole} roles)` : '(en acumulación)'}
              </span>
            </p>
          </div>
        </div>

        <ul className="grid gap-x-10 gap-y-8 md:grid-cols-3">
          {impact.map(({ icon: Icon, figure, title, text }) => (
            <li key={title} className="flex flex-col gap-2">
              <p className="flex items-center gap-2 text-caption font-semibold text-ink-2">
                <Icon size={16} strokeWidth={2} aria-hidden="true" />
                <span className="font-mono tabular-nums">{figure}</span>
              </p>
              <h3 className="text-h3 text-ink">{title}</h3>
              <p className="text-ui text-ink-2">{text}</p>
            </li>
          ))}
          <li className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-caption font-semibold text-ink-2">
              <Route size={16} strokeWidth={2} aria-hidden="true" />
              <a
                href={PATHWAY_PLAY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-amber-text underline"
              >
                App Pathway
                <ExternalLink size={13} aria-hidden="true" />
                <span className="sr-only">(abre en otra pestaña)</span>
              </a>
            </p>
            <h3 className="text-h3 text-ink">Beneficios exclusivos en Pathway</h3>
            <p className="text-ui text-ink-2">Vincula tu cooperativa, tienda o proyecto a nuestra app comunitaria para compartir hitos públicos y metas transparentes.</p>
          </li>
        </ul>

        {Array.isArray(publishedProjects) && publishedProjects.length > 0 && (
          <div className="mt-12 pt-8 border-t border-rule">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
              <div>
                <p className="text-caption text-muted">Ecosistema en vivo · Pathcom CMS</p>
                <h3 className="text-h3 text-ink">Proyectos actuales gestionados en pathrimonio.site</h3>
              </div>
              <a
                href="/pathcom"
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onNavigate('/pathcom');
                  }
                }}
                className="inline-flex items-center gap-1.5 text-ui font-semibold text-amber-text underline"
              >
                <span>Explorar Pathcom &amp; Market</span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            </div>
            <ul className="grid gap-4 md:grid-cols-3">
              {publishedProjects.map((proj) => (
                <li key={proj.id} className="rounded-lg border border-rule bg-ground p-4 flex flex-col gap-2">
                  <span className="code-chip self-start">{proj.status}</span>
                  <h4 className="text-ui font-semibold text-ink">{proj.name}</h4>
                  <p className="text-caption text-ink-2">{proj.public_summary}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
