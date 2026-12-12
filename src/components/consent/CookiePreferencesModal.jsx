import React, { useEffect, useState } from 'react';
import { X, Lock, BarChart3, Megaphone, ShieldCheck } from 'lucide-react';
import { useConsent } from '../../context/ConsentContext';

export default function CookiePreferencesModal({ onNavigate }) {
  const {
    isModalOpen,
    preferences,
    consentRecord,
    acceptAll,
    rejectNonEssential,
    savePreferences,
    closePreferencesModal
  } = useConsent();

  const [analyticsEnabled, setAnalyticsEnabled] = useState(Boolean(preferences?.analytics));
  const [marketingEnabled, setMarketingEnabled] = useState(Boolean(preferences?.marketing));

  useEffect(() => {
    if (isModalOpen) {
      setAnalyticsEnabled(Boolean(preferences?.analytics));
      setMarketingEnabled(Boolean(preferences?.marketing));
    }
  }, [isModalOpen, preferences]);

  useEffect(() => {
    if (!isModalOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closePreferencesModal();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, closePreferencesModal]);

  if (!isModalOpen) return null;

  const handlePolicyLink = (e) => {
    closePreferencesModal();
    if (onNavigate) {
      e.preventDefault();
      onNavigate('/legal/cookies');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePreferencesModal();
      }}
    >
      <div className="w-full max-w-lg bg-card text-ink border border-rule-strong rounded-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-rule flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[4px] bg-raised border border-rule-strong flex items-center justify-center text-amber-text">
              <ShieldCheck size={17} strokeWidth={1.75} />
            </div>
            <div>
              <h2 id="cookie-modal-title" className="text-sm sm:text-base font-bold text-ink tracking-tight">
                Configuración de Cookies y Privacidad
              </h2>
              <p className="text-xs text-ink-2">
                Control granular por categoría · Ley N.º 29733 &amp; Opt-in estricto
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closePreferencesModal}
            aria-label="Cerrar panel de cookies"
            className="p-1.5 rounded-[4px] text-ink-2 hover:text-ink hover:bg-raised transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex flex-col gap-3.5">
          <p className="text-xs text-ink-2 leading-relaxed">
            Elige qué categorías permites activar. Si desactivas una categoría previamente aceptada, revocamos su ejecución y eliminamos sus cookies asociadas en el navegador.{' '}
            <a
              href="/legal/cookies"
              onClick={handlePolicyLink}
              className="text-amber-text font-medium underline underline-offset-2"
            >
              Ver inventario completo
            </a>
            .
          </p>

          {/* Categoría 1: Necesarias (Siempre activas) */}
          <div className="p-3.5 rounded-[8px] border border-rule bg-raised flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Lock size={15} className="text-amber-text shrink-0 mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-ink">
                    Necesarias / Técnicas
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-xs font-mono font-semibold bg-card border border-rule text-amber-text">
                    SIEMPRE ACTIVAS
                  </span>
                </div>
                <p className="text-xs text-ink-2 leading-relaxed mt-1">
                  Imprescindibles para recordar tu tema claro/oscuro (<code className="font-mono">pathrimonio_theme</code>), conservar el borrador del Cotizador y FORMALIA, y guardar esta elección.
                </p>
              </div>
            </div>
            <div
              aria-label="Cookies necesarias activadas siempre"
              className="w-10 h-5 rounded-full bg-ink border border-ink flex items-center justify-end px-0.5 shrink-0 opacity-85 cursor-not-allowed"
            >
              <span className="w-4 h-4 rounded-full bg-ground" />
            </div>
          </div>

          {/* Categoría 2: Analíticas */}
          <div className="p-3.5 rounded-[8px] border border-rule bg-ground flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <BarChart3 size={15} className="text-ink-2 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-semibold text-ink block">
                  Analíticas y Rendimiento
                </span>
                <p className="text-xs text-ink-2 leading-relaxed mt-1">
                  Nos ayudan a medir de forma agregada qué secciones de ingeniería y cotización resultan más útiles (GA4 / Clarity / PostHog). Bloqueadas si no aceptas.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={analyticsEnabled}
              aria-label="Activar cookies analíticas"
              onClick={() => setAnalyticsEnabled((prev) => !prev)}
              className={`w-10 h-5 rounded-full border transition-colors flex items-center px-0.5 shrink-0 cursor-pointer ${
                analyticsEnabled
                  ? 'bg-ink border-ink justify-end'
                  : 'bg-raised border-rule-strong justify-start'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full transition-colors ${
                  analyticsEnabled ? 'bg-ground' : 'bg-ink-2'
                }`}
              />
            </button>
          </div>

          {/* Categoría 3: Marketing */}
          <div className="p-3.5 rounded-[8px] border border-rule bg-ground flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Megaphone size={15} className="text-ink-2 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-semibold text-ink block">
                  Marketing y Atribución
                </span>
                <p className="text-xs text-ink-2 leading-relaxed mt-1">
                  Permiten medir campañas informativas externas (Meta Pixel / Google Ads / LinkedIn Tag). No se cargan ni envían señales sin tu autorización explícita.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={marketingEnabled}
              aria-label="Activar cookies de marketing"
              onClick={() => setMarketingEnabled((prev) => !prev)}
              className={`w-10 h-5 rounded-full border transition-colors flex items-center px-0.5 shrink-0 cursor-pointer ${
                marketingEnabled
                  ? 'bg-ink border-ink justify-end'
                  : 'bg-raised border-rule-strong justify-start'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full transition-colors ${
                  marketingEnabled ? 'bg-ground' : 'bg-ink-2'
                }`}
              />
            </button>
          </div>

          {consentRecord?.updated_at && (
            <p className="text-xs font-mono text-muted">
              Último registro ({consentRecord.version}): {new Date(consentRecord.updated_at).toLocaleString()}
            </p>
          )}
        </div>

        {/* Footer Actions — Equilibrio visual estricto */}
        <div className="px-5 py-4 border-t border-rule bg-raised flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
          <button
            type="button"
            onClick={rejectNonEssential}
            className="px-3.5 py-2 rounded-[4px] bg-card hover:bg-ground border border-rule-strong text-ink text-xs font-semibold transition-colors cursor-pointer"
          >
            Rechazar no esenciales
          </button>
          <button
            type="button"
            onClick={() =>
              savePreferences({
                analytics: analyticsEnabled,
                marketing: marketingEnabled
              })
            }
            className="px-3.5 py-2 rounded-[4px] bg-card hover:bg-ground border border-rule-strong text-ink text-xs font-semibold transition-colors cursor-pointer"
          >
            Guardar preferencias
          </button>
          <button
            type="button"
            onClick={acceptAll}
            className="btn-accent px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Aceptar todas
          </button>
        </div>
      </div>
    </div>
  );
}
