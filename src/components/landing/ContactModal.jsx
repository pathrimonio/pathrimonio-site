import React, { useEffect, useState } from 'react';
import { X, Lock, Send, CheckCircle2 } from 'lucide-react';
import { TextInput, TextArea, Select } from '../ui/Field';
import Button from '../ui/Button';

const PROJECT_TYPES = [
  'Inclusión Financiera y Crédito Comunitario',
  'Salud & Trazabilidad de Cadena de Frío',
  'Recursos Críticos & Telemetría IoT',
  'Gobernanza de Datos & Auditoría',
  'Infraestructura Digital Offline-First'
];
import confetti from 'canvas-confetti';
import { PRIVACY_POLICY_VERSION } from '../../config/siteConfig';

export default function ContactModal({ isOpen, onClose, onNavigate }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    org: '',
    projectType: 'Inclusión Financiera y Crédito Comunitario',
    details: ''
  });
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!privacyAccepted) return;
    setLoading(true);

    setTimeout(() => {
      setLoading(false);
      setSubmitted(true);
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 }
      });
    }, 800);
  };

  const handleReset = () => {
    setSubmitted(false);
    onClose();
  };

  const set = (field) => (e) => setFormData({ ...formData, [field]: e.target.value });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-fadeIn" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto bg-card text-ink border border-rule-strong rounded-lg p-6 sm:p-8 shadow-overlay"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar modal de consulta"
          className="btn-ghost absolute top-3 right-3 h-10 w-10 p-0"
        >
          <X size={20} strokeWidth={2} aria-hidden="true" />
        </button>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 pr-10">
              <h3 id="contact-modal-title" className="text-h2 text-ink">Iniciar Proyecto de Software Sistemático</h3>
              <p className="text-ui text-ink-2">
                Diseñamos y escalamos soluciones técnicas para organizaciones e instituciones con requerimientos de alta disponibilidad.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <TextInput label="Nombre completo" required type="text" value={formData.name} onChange={set('name')} placeholder="Nombre y apellido" autoComplete="name" />
              <TextInput label="Correo electrónico" required type="email" value={formData.email} onChange={set('email')} placeholder="correo@organizacion.org" autoComplete="email" />
              <TextInput label="Organización o Entidad" required type="text" value={formData.org} onChange={set('org')} placeholder="Nombre de la institución o entidad" autoComplete="organization" />
              <Select label="Área de Enfoque" value={formData.projectType} onChange={set('projectType')} options={PROJECT_TYPES} />
            </div>

            <TextArea
              label="Descripción inicial del requerimiento"
              rows={3}
              value={formData.details}
              onChange={set('details')}
              placeholder="Breve resumen del desafío técnico, limitaciones de conectividad o alcance esperado..."
            />

            <label className="flex items-start gap-2.5 text-ui text-ink-2 cursor-pointer">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                required
                className="w-4 h-4 mt-0.5 accent-[var(--ink)] shrink-0 cursor-pointer"
              />
              <span>
                He leído y acepto la{' '}
                <a
                  href="/legal/privacidad"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      onClose?.();
                      onNavigate('/legal/privacidad');
                    }
                  }}
                  className="text-amber-text font-semibold underline"
                >
                  Política de Privacidad
                </a>{' '}
                para recibir respuesta a mi consulta técnica (v.{PRIVACY_POLICY_VERSION}).
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-rule">
              <span className="text-caption text-muted flex items-center gap-1.5 pt-3">
                <Lock size={14} strokeWidth={2} aria-hidden="true" />
                Respuesta confidencial en &lt; 24h
              </span>
              <div className="flex items-center gap-2 pt-3">
                <Button variant="ghost" type="button" onClick={onClose}>Cancelar</Button>
                <Button type="submit" icon={Send} loading={loading} disabled={loading || !privacyAccepted}>
                  {loading ? 'Procesando...' : 'Agendar Sesión'}
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <div className="py-8 flex flex-col items-center text-center gap-4" role="status">
            <CheckCircle2 size={40} strokeWidth={1.75} className="text-ok" aria-hidden="true" />
            <div className="flex flex-col gap-2">
              <h4 className="text-h2 text-ink">¡Solicitud Registrada con Éxito!</h4>
              <p className="text-ui text-ink-2 max-w-sm">
                Hemos recibido tu solicitud para <strong className="text-ink">{formData.org || 'tu entidad'}</strong>. Nuestro equipo de arquitectura técnica se comunicará a <strong className="text-ink">{formData.email}</strong>.
              </p>
            </div>
            <Button type="button" onClick={handleReset} className="mt-2">Cerrar y Continuar</Button>
          </div>
        )}
      </div>
    </div>
  );
}
