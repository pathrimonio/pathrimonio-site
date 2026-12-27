import React, { useRef } from 'react';
import { ArrowRight } from 'lucide-react';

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
          fetchpriority="high"
          className={`h-full w-full object-contain pointer-events-none ${
            isDark ? 'drop-shadow-[0_32px_52px_rgba(0,0,0,0.5)]' : 'drop-shadow-[0_28px_42px_rgba(24,25,28,0.2)]'
          }`}
        />
      </div>
    </div>
  );
}

export default function Hero({ theme = 'dark' }) {
  return (
    <section className="relative w-full border-b border-rule bg-ground">
      <div className="site-container py-12 sm:py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col items-start">
            <h1
              className="hero-enter text-[clamp(2.5rem,3.9vw,3.75rem)] leading-[1.04] tracking-[-0.03em] font-extrabold text-ink max-w-[16ch] mb-6"
              style={{ '--stagger-idx': 0 }}
            >
              Software para el desarrollo comunitario.
            </h1>

            <p className="hero-enter text-body sm:text-[1.125rem] text-ink-2 max-w-[52ch] mb-8" style={{ '--stagger-idx': 1 }}>
              Pathrimonio es una compañía que busca el crecimiento comunitario aportando desarrollo de software. Con{' '}
              <strong className="text-ink font-semibold">Pathway</strong> impulsamos tus metas personales y con{' '}
              <strong className="text-ink font-semibold">SiHay</strong> acercamos a tu barrio con sus negocios y eventos.
            </p>

            <div className="hero-enter flex flex-col sm:flex-row sm:flex-wrap gap-3 w-full sm:w-auto mb-10 sm:[&>a]:whitespace-nowrap" style={{ '--stagger-idx': 2 }}>
              <a href="#iniciativas" className="btn-accent group h-12 px-6 text-body">
                <span>Conocer las iniciativas</span>
                <ArrowRight size={18} strokeWidth={2} className="transition-transform duration-[var(--t-quick)] group-hover:translate-x-[3px]" aria-hidden="true" />
              </a>
              <a href="#comunidad" className="btn-secondary-ghost h-12 px-6 text-body">
                Proponer una iniciativa
              </a>
            </div>

            <p className="hero-enter w-full pt-6 border-t border-rule text-ui text-ink-2" style={{ '--stagger-idx': 3 }}>
              ¿Tienes un negocio?{' '}
              <a href="#roles" className="font-semibold text-ink underline underline-offset-4 decoration-1">
                También desarrollamos software a medida
              </a>
            </p>
          </div>

          <div className="lg:col-span-7 hero-3d-enter">
            <HeroArrowRender theme={theme} />
          </div>
        </div>
      </div>
    </section>
  );
}
