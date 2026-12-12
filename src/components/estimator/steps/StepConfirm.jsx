import React from 'react';
import { ArrowLeft, CheckCircle2, MessageSquare } from 'lucide-react';
import { COMMITMENT_MODES } from '../../../data/pricingRules';

export default function StepConfirm({
  commitmentPlan,
  leadContact,
  privacyAccepted,
  successQuote,
  onSelectCommitment,
  onUpdateContact,
  onTogglePrivacy,
  onNavigate,
  onBack,
  onSubmit
}) {
  return (
    <form onSubmit={onSubmit} className="animate-step-enter flex flex-col gap-7">
      <div>
        <h3 className="text-xl font-bold text-ink mb-1">
          4. Modalidad y Datos de Envío
        </h3>
        <p className="text-xs text-ink-2">
          Elige tu modalidad de permanencia y recibe tu propuesta detallada por WhatsApp.
        </p>
      </div>

      {/* Modalidad de Compromiso */}
      <div>
        <span className="block text-xs font-medium text-ink mb-2.5">
          Plan de permanencia e implementación
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {COMMITMENT_MODES.map((mode) => {
            const isSelected = commitmentPlan === mode.id;
            const isRecommended = mode.id === 'semestral_setup_gratis';
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelectCommitment(mode.id)}
                className={`p-4 rounded-[8px] border text-left transition cursor-pointer relative ${
                  isSelected
                    ? 'bg-raised border-2 border-ink'
                    : 'bg-ground border-rule hover:border-rule-strong'
                }`}
              >
                {isRecommended && (
                  <span className="absolute -top-2.5 right-3 bg-amber text-amber-on text-xs font-mono font-bold px-2.5 py-0.5 rounded-full">
                    $0 Implementación
                  </span>
                )}
                <span className="block text-xs font-bold text-ink mb-1">
                  {mode.name}
                </span>
                <span className="text-xs font-mono font-bold text-amber-text block mb-1.5 tabular-nums">
                  {mode.setupPrice === 0
                    ? 'Implementación: $0 USD'
                    : `Implementación: $${mode.setupPrice} USD (pago único)`}
                </span>
                <p className="text-xs text-ink-2 leading-relaxed">
                  {mode.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Datos de contacto */}
      <div className="pt-4 border-t border-rule flex flex-col gap-4">
        <span className="text-xs font-semibold text-ink">
          ¿A quién enviamos la cotización?
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="est-lead-name" className="block text-xs text-ink-2 mb-1">
              Tu nombre completo *
            </label>
            <input
              id="est-lead-name"
              type="text"
              required
              value={leadContact.name}
              onChange={(e) => onUpdateContact('name', e.target.value)}
              placeholder="Ej. Juan Pérez"
              className="w-full bg-ground border border-rule-strong focus:border-ink focus:outline-hidden rounded-[4px] px-3.5 py-2 text-xs text-ink placeholder:text-muted"
            />
          </div>

          <div>
            <label htmlFor="est-lead-wa" className="block text-xs text-ink-2 mb-1">
              WhatsApp de contacto *
            </label>
            <input
              id="est-lead-wa"
              type="tel"
              required
              value={leadContact.whatsapp}
              onChange={(e) => onUpdateContact('whatsapp', e.target.value)}
              placeholder="Ej. +51 987 654 321"
              className="w-full bg-ground border border-rule-strong focus:border-ink focus:outline-hidden rounded-[4px] px-3.5 py-2 text-xs text-ink placeholder:text-muted"
            />
          </div>
        </div>

        <div>
          <label htmlFor="est-lead-email" className="block text-xs text-ink-2 mb-1">
            Correo electrónico (opcional)
          </label>
          <input
            id="est-lead-email"
            type="email"
            value={leadContact.email}
            onChange={(e) => onUpdateContact('email', e.target.value)}
            placeholder="nombre@empresa.com"
            className="w-full bg-ground border border-rule-strong focus:border-ink focus:outline-hidden rounded-[4px] px-3.5 py-2 text-xs text-ink placeholder:text-muted"
          />
        </div>

        {/* Checkbox obligatorio Política de Privacidad (#quote-privacy-checkbox inmutable) */}
        <div className="pt-1">
          <label className="flex items-start gap-2.5 text-xs text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              id="quote-privacy-checkbox"
              checked={privacyAccepted}
              onChange={(e) => onTogglePrivacy(e.target.checked)}
              required
              className="w-4 h-4 mt-0.5 rounded border-rule-strong accent-amber shrink-0 cursor-pointer"
            />
            <span className="leading-relaxed">
              He leído y acepto la{' '}
              <a
                href="/legal/privacidad"
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onNavigate('/legal/privacidad');
                  }
                }}
                className="text-amber-text font-semibold underline decoration-amber-text underline-offset-2"
              >
                Política de Privacidad
              </a>{' '}
              para recibir mi cotización.
            </span>
          </label>
        </div>
      </div>

      {successQuote && (
        <div className="p-4 rounded-[8px] border border-emerald-500/40 bg-emerald-500/15 flex items-start gap-3 text-xs">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-ink block">
              Cotización {successQuote.quote_id} generada y consentimiento registrado (v.{successQuote.privacy_policy_version}).
            </strong>
            <span className="text-ink-2">
              Si no se abrió WhatsApp automáticamente, puedes volver a pulsar el botón de envío.
            </span>
          </div>
        </div>
      )}

      {/* Navegación y Submit */}
      <div className="pt-4 border-t border-rule flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[4px] border border-rule-strong text-xs font-medium text-ink-2 hover:text-ink hover:bg-raised transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} strokeWidth={1.5} />
          <span>Atrás</span>
        </button>

        <button
          type="submit"
          disabled={!privacyAccepted}
          className="btn-accent inline-flex items-center gap-2 px-6 py-3 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          <MessageSquare size={14} strokeWidth={2} />
          <span>Enviar Cotización por WhatsApp</span>
        </button>
      </div>
    </form>
  );
}
