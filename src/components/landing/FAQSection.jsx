import React, { useState } from 'react';
import { FORMALIA_ENABLED } from '../../config/siteConfig';
import { ChevronDown, ArrowRight } from 'lucide-react';
import { FAQS } from '../../data/faqData';

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState(0);

  const toggle = (idx) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="w-full scroll-mt-16 py-20 lg:py-24 bg-ground border-b border-rule">
      <div className="site-container">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <h2 className="text-[clamp(1.875rem,3vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-ink mb-4">
              Respuestas directas sin letra chica.
            </h2>
            <p className="text-body text-ink-2 mb-8 max-w-[44ch]">
              Resolvemos las dudas clave antes de empezar: clientes activos, roles temporales, permanencia y propiedad de tu información.
            </p>
            <p className="text-ui text-ink-2 mb-3">Elige cómo prefieres comenzar sin compromiso:</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <a href="#cotizador" className="btn-accent group h-11 px-5 text-ui">
                <span>Cotizar mi sistema</span>
                <ArrowRight size={16} strokeWidth={2} className="transition-transform duration-[var(--t-quick)] group-hover:translate-x-[3px]" aria-hidden="true" />
              </a>
              {FORMALIA_ENABLED && (
                <a href="/formalia" className="btn-secondary-ghost h-11 px-4 text-ui">
                  <span>Probar Formalia</span>
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-8 border-t border-rule">
            {FAQS.map((faq, index) => {
              const isOpen = openIndex === index;
              const panelId = `faq-panel-${index}`;
              return (
                <div key={index} className="t-acc border-b border-rule" data-open={isOpen ? 'true' : 'false'}>
                  <h3>
                    <button
                      type="button"
                      onClick={() => toggle(index)}
                      className="group w-full min-h-[3.5rem] py-5 flex items-center justify-between gap-6 text-left"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                    >
                      <span className="text-[1.0625rem] sm:text-[1.125rem] font-semibold text-ink group-hover:underline decoration-1 underline-offset-4">
                        {faq.q}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`t-acc-chevron h-8 w-8 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-[var(--t-quick)] ${
                          isOpen ? 'border-ink bg-ink text-ground' : 'border-rule-strong text-ink-2'
                        }`}
                      >
                        <ChevronDown size={18} strokeWidth={2} />
                      </span>
                    </button>
                  </h3>
                  <div id={panelId} className="t-acc-panel">
                    <div className="t-acc-panel-inner">
                      <p className="pb-6 pr-10 text-body text-ink-2 max-w-[70ch]">{faq.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
