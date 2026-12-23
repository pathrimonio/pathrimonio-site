import React from 'react';
import { MessageSquare, Mail } from 'lucide-react';
import { LEGAL_ENTITY } from '../../config/siteConfig';
import { PROPOSAL_URL } from './initiativesData';

const STEPS = [
  {
    title: 'Nos cuentas la iniciativa',
    text: 'Qué quieres mejorar, para quién y qué te está frenando hoy.'
  },
  {
    title: 'Vemos qué software ayuda',
    text: 'A veces basta con Pathway o SiHay. Otras veces hay que desarrollar algo nuevo.'
  },
  {
    title: 'Acordamos cómo aportar',
    text: 'El alcance, los responsables y los tiempos quedan claros antes de empezar.'
  }
];

export default function CommunitySection() {
  return (
    <section id="comunidad" className="w-full scroll-mt-16 py-20 lg:py-24 bg-ground border-b border-rule">
      <div className="site-container grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-6">
          <h2 className="text-[clamp(1.875rem,3vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-ink mb-4 max-w-[22ch]">
            Buscamos aportar en iniciativas que mejoren la sociedad.
          </h2>
          <p className="text-body text-ink-2 max-w-[56ch] mb-8">
            Si tu junta vecinal, cooperativa, escuela, club o colectivo trabaja por su comunidad y el software puede ayudarle a llegar más lejos, queremos escucharte. Nuestro aporte es lo que sabemos hacer: desarrollarlo.
          </p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
            <a href={PROPOSAL_URL} target="_blank" rel="noopener noreferrer" className="btn-accent h-12 px-6 text-body">
              <MessageSquare size={18} strokeWidth={2} aria-hidden="true" />
              <span>Proponer por WhatsApp</span>
              <span className="sr-only">(abre en otra pestaña)</span>
            </a>
            <a href={`mailto:${LEGAL_ENTITY.email}?subject=${encodeURIComponent('Propuesta de iniciativa')}`} className="btn-secondary-ghost h-12 px-6 text-body">
              <Mail size={18} strokeWidth={2} aria-hidden="true" />
              <span>Escribir un correo</span>
            </a>
          </div>
        </div>

        <ol className="lg:col-span-6 flex flex-col" aria-label="Cómo proponer una iniciativa">
          {STEPS.map((step, index) => {
            const last = index === STEPS.length - 1;
            return (
              <li key={step.title} className={`relative pl-12 ${last ? '' : 'pb-10'}`}>
                {!last && <span aria-hidden="true" className="absolute left-[10px] top-6 bottom-[-6px] w-[4px] bg-amber" />}
                <span
                  aria-hidden="true"
                  className="route-stop absolute left-0 top-[2px] !h-6 !w-6 !border-[5px]"
                  style={{ '--stop-color': 'var(--amber)' }}
                />
                <h3 className="text-[1.25rem] font-bold leading-tight text-ink mb-1.5">{step.title}</h3>
                <p className="text-body text-ink-2 max-w-[46ch]">{step.text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
