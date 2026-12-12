import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useConsent } from '../../context/ConsentContext';

export default function CookieBanner({ onNavigate }) {
  const { showBanner, acceptAll, rejectNonEssential, openPreferencesModal } = useConsent();

  if (!showBanner) return null;

  const handleCookiePolicyClick = (e) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate('/legal/cookies');
    }
  };

  return (
    <aside
      role="region"
      aria-label="Aviso de privacidad y preferencias de cookies"
      className="fixed inset-x-0 bottom-0 z-[80] border-t border-rule-strong bg-card text-ink shadow-overlay"
    >
      <div className="site-container flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-8 py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="min-w-0 flex-1">
          <h2 className="text-ui font-semibold text-ink">Control real de tus cookies</h2>
          <p className="text-caption leading-snug text-ink-2 mt-0.5 max-w-[90ch]">
            Solo usamos almacenamiento técnico esencial (tema y borrador de tu cotización). Los scripts de analítica o marketing están{' '}
            <strong className="text-ink">bloqueados por defecto</strong> hasta tu autorización.{' '}
            <a href="/legal/cookies" onClick={handleCookiePolicyClick} className="font-semibold text-amber-text underline">
              Política de Cookies
            </a>
            .
          </p>
        </div>

        {/* Aceptar y rechazar pesan lo mismo: sin patrones oscuros (SDD 3.4). */}
        <div className="grid grid-cols-[1fr_1fr_auto] sm:flex items-center gap-2 shrink-0">
          <button type="button" onClick={acceptAll} className="btn-secondary-ghost h-11 sm:h-10 px-3 sm:px-4 text-ui">
            Aceptar todas
          </button>
          <button type="button" onClick={rejectNonEssential} className="btn-secondary-ghost h-11 sm:h-10 px-3 sm:px-4 text-ui leading-tight">
            Rechazar no esenciales
          </button>
          <button type="button" onClick={openPreferencesModal} aria-label="Configurar" className="btn-ghost h-11 sm:h-10 w-11 sm:w-auto p-0 sm:px-3 text-ui">
            <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
            <span className="max-sm:sr-only">Configurar</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
