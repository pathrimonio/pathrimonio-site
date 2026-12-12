import React, { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import Tabs from '../ui/Tabs';
import RouteLine from '../ui/RouteLine';

const BEFORE_AFTER_CASES = [
  {
    id: 'distribuidora',
    label: 'Reparto & Almacén',
    naturalPrompt:
      '“Recibimos pedidos por WhatsApp toda la mañana. Mi almacenero arma las cajas sin orden, el chofer sale a repartir y cobra contraentrega, pero al cerrar la tarde nos descuadran las cuentas.”',
    ownerRole: 'Dueño de distribuidora',
    resultSummary: 'Diagrama de 4 áreas conectado en segundos',
    steps: [
      { role: 'Atención', task: 'Registra pedido confirmado', status: 'Entrada' },
      { role: 'Almacén', task: 'Descuenta stock y arma guía', status: 'Preparación' },
      { role: 'Despacho', task: 'Asigna ruta y confirma entrega', status: 'En calle' },
      { role: 'Caja', task: 'Concilia cobro contraentrega', status: 'Cierre OK' }
    ]
  },
  {
    id: 'tienda',
    label: 'Tienda & Mostrador',
    naturalPrompt:
      '“Vendemos en mostrador y también nos piden cotizaciones por celular. A veces vendemos productos que ya no quedan en estante y dos personas usan la misma hoja de cálculo para cobrar.”',
    ownerRole: 'Comercio minorista / mayorista',
    resultSummary: 'Flujo separado por permisos sin perder ventas',
    steps: [
      { role: 'Ventas', task: 'Cotiza con precios actualizados', status: 'Cotizado' },
      { role: 'Caja', task: 'Cobra por turno con usuario propio', status: 'Pagado' },
      { role: 'Almacén', task: 'Reserva stock al instante', status: 'Stock real' },
      { role: 'Gerencia', task: 'Revisa cierre diario y márgenes', status: 'Control' }
    ]
  }
];

export default function FormalIAShowcaseSection({ onNavigate }) {
  const [selectedCaseId, setSelectedCaseId] = useState('distribuidora');
  const currentCase = BEFORE_AFTER_CASES.find((c) => c.id === selectedCaseId) || BEFORE_AFTER_CASES[0];
  const stops = currentCase.steps.map((step, idx) => ({
    id: step.role,
    label: step.role,
    caption: step.task,
    state: idx === currentCase.steps.length - 1 ? 'active' : 'done'
  }));

  return (
    <section id="formalia-demo" className="w-full scroll-mt-16 py-20 lg:py-24 bg-ground border-b border-rule">
      <div className="site-container">
        <div className="max-w-3xl mb-10">
          <h2 className="text-[clamp(1.875rem,3vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-ink mb-4 max-w-[24ch]">
            Primero ordenamos tu negocio contigo, antes de escribir una sola línea de software.
          </h2>
          <p className="text-body text-ink-2 max-w-[60ch]">
            No necesitas saber diseñar sistemas. Describe en palabras simples cómo opera hoy tu empresa y obtén tu mapa visual de procesos gratis para detectar qué roles necesitas ordenadamente.
          </p>
        </div>

        <Tabs
          label="Ejemplos de negocio"
          value={selectedCaseId}
          onChange={setSelectedCaseId}
          tabs={BEFORE_AFTER_CASES.map((item) => ({ id: item.id, label: item.label }))}
          className="mb-8"
        />

        <div key={currentCase.id} className="tab-panel-enter grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          <div className="lg:col-span-5 flex flex-col gap-4">
            <p className="text-ui font-semibold text-ink">Antes: en tus propias palabras</p>
            <blockquote className="border-l-0 rounded-lg border border-rule bg-card p-5 sm:p-6">
              <p className="text-[1.125rem] leading-relaxed font-medium text-ink">{currentCase.naturalPrompt}</p>
              <footer className="mt-3 text-caption text-muted">{currentCase.ownerRole}</footer>
            </blockquote>
            <p className="flex items-center gap-2 text-ui text-ink-2">
              <CheckCircle2 size={16} strokeWidth={2} className="shrink-0 text-ok" aria-hidden="true" />
              Sin plantillas complicadas ni formularios interminables
            </p>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-4">
            <p className="flex flex-wrap items-center justify-between gap-2 text-ui font-semibold text-ink">
              Después: tu diagrama listo por roles
              <span className="code-chip">{currentCase.resultSummary}</span>
            </p>
            <div className="rounded-lg border border-rule bg-card p-5 sm:p-6">
              <RouteLine label={`Proceso de ${currentCase.label}`} line="amber" stops={stops} />
              <ul className="mt-6 grid gap-2 sm:grid-cols-2">
                {currentCase.steps.map((step) => (
                  <li key={step.role} className="flex items-center justify-between gap-3 border-t border-rule pt-2 text-ui">
                    <span className="text-ink-2">{step.role}</span>
                    <span className="font-mono text-code text-ink">{step.status}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <span className="text-ui text-ink-2 max-w-[44ch]">
                Llévate tu mapa operativo gratis y, si decides construirlo, úsalo directo en tu cotización.
              </span>
              <a
                href="/formalia"
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onNavigate('/formalia');
                  }
                }}
                className="btn-secondary-ghost group h-11 px-4 text-ui shrink-0"
              >
                <span>Mapear mi negocio gratis con Formalia</span>
                <ArrowRight size={16} strokeWidth={2} className="transition-transform duration-[var(--t-quick)] group-hover:translate-x-[3px]" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
