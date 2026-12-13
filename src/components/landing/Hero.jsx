import React, { useRef } from 'react';
import { FORMALIA_ENABLED } from '../../config/siteConfig';
import { ArrowRight, CheckCircle2, ShieldCheck, Layers, Sparkles } from 'lucide-react';

const GUARANTEES = [
  { icon: Layers, text: 'Pantallas y permisos por rol' },
  { icon: CheckCircle2, text: '$0 implementación con permanencia' },
  { icon: ShieldCheck, text: 'Eres dueño total de tus registros' }
];

const REST_TILT = { x: 4, y: -6 };

function HeroArrowRender({ theme }) {
  const stageRef = useRef(null);
  const isDark = theme !== 'light';

  const setTilt = (x, y, active) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.setProperty('--tilt-x', `${x}deg`);
    stage.style.setProperty('--tilt-y', `${y}deg`);
    stage.dataset.active = active ? 'true' : 'false';
  };

  const handlePointerMove = (e) => {
    if (e.pointerType !== 'mouse' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt((-normY * 14 + 2).toFixed(2), (normX * 16 - 3).toFixed(2), true);
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setTilt(REST_TILT.x, REST_TILT.y, false)}
      ref={stageRef}
      data-active="false"
      className="hero-arrow relative mx-auto w-full max-w-[300px] sm:max-w-[420px] lg:max-w-[560px] aspect-square select-none [perspective:1200px]"
      style={{ '--tilt-x': `${REST_TILT.x}deg`, '--tilt-y': `${REST_TILT.y}deg` }}
    >
      <div aria-hidden="true" className="hero-arrow-grid pointer-events-none absolute inset-[6%] rounded-[36px]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[14%] rounded-full bg-amber/15 blur-3xl"
      />
      <div className="hero-arrow-stage relative h-full w-full">
        <img
          src={isDark ? '/assets/images/hero-render-dark.png' : '/assets/images/hero-render-light.png'}
          alt="Flecha tridimensional de Pathrimonio que sube en escalones"
          width="1200"
          height="1200"
          fetchPriority="high"
          className={`h-full w-full object-contain pointer-events-none ${
            isDark ? 'drop-shadow-[0_32px_52px_rgba(0,0,0,0.5)]' : 'drop-shadow-[0_28px_42px_rgba(24,25,28,0.2)]'
          }`}
        />
      </div>
    </div>
  );
}

export default function Hero({ onNavigate, theme = 'dark' }) {
  return (
    <section className="relative w-full border-b border-rule bg-ground">
      <div className="site-container py-12 sm:py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col items-start">
            <h1
              className="hero-enter text-[clamp(2.5rem,3.9vw,3.75rem)] leading-[1.04] tracking-[-0.03em] font-extrabold text-ink max-w-[18ch] mb-6"
              style={{ '--stagger-idx': 0 }}
            >
              Software a medida para ordenar tu PYME, estructurado por roles.
            </h1>

            <p className="hero-enter text-body sm:text-[1.125rem] text-ink-2 max-w-[52ch] mb-8" style={{ '--stagger-idx': 1 }}>
              Cada colaborador trabaja únicamente en la pantalla que necesita —sin compartir contraseñas ni perder registros— por{' '}
              <strong className="text-ink font-semibold">$1 USD/día por rol</strong> y{' '}
              <strong className="text-ink font-semibold">$0 de implementación</strong> con el Programa de Socios.
            </p>

            <div className="hero-enter flex flex-col sm:flex-row sm:flex-wrap gap-3 w-full sm:w-auto mb-10 sm:[&>a]:whitespace-nowrap" style={{ '--stagger-idx': 2 }}>
              <a href="#cotizador" className="btn-accent group h-12 px-6 text-body">
                <span>Cotizar mi sistema</span>
                <ArrowRight size={18} strokeWidth={2} className="transition-transform duration-[var(--t-quick)] group-hover:translate-x-[3px]" aria-hidden="true" />
              </a>
              {FORMALIA_ENABLED && (
                <a
                  href="/formalia"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      onNavigate('/formalia');
                    }
                  }}
                  className="btn-secondary-ghost h-12 px-6 text-body"
                >
                  <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Mapear mi negocio gratis con Formalia</span>
                </a>
              )}
            </div>

            <ul className="hero-enter w-full pt-6 border-t border-rule flex flex-col sm:flex-row sm:flex-wrap gap-x-6 gap-y-2.5" style={{ '--stagger-idx': 3 }}>
              {GUARANTEES.map(({ icon: Icon, text }) => (
                <li key={text} className="inline-flex items-center gap-2 text-ui text-ink-2">
                  <Icon size={16} strokeWidth={2} className="text-ink shrink-0" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7 hero-3d-enter">
            <HeroArrowRender theme={theme} />
          </div>
        </div>
      </div>
    </section>
  );
}
