import React from 'react';
import { Check, ExternalLink } from 'lucide-react';
import { INITIATIVES } from './initiativesData';
import { lineColor } from '../ui/lines';

function InitiativeCard({ initiative }) {
  const { name, line, focus, icon, title, text, features, screenshot, links } = initiative;
  const color = lineColor(line);

  return (
    <article id={initiative.id} className="scroll-mt-24 flex flex-col overflow-hidden rounded-lg border border-rule bg-ground">
      <div className="flex flex-1 flex-col p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <img src={icon} alt="" width="44" height="44" loading="lazy" className="h-11 w-11 object-contain" />
          <div>
            <h3 className="text-h3 text-ink leading-tight">{name}</h3>
            <p className="flex items-center gap-2 text-ui text-ink-2">
              <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />
              {focus}
            </p>
          </div>
        </div>

        <p className="text-[1.5rem] sm:text-[1.75rem] font-bold leading-[1.15] tracking-[-0.015em] text-ink mb-3 max-w-[20ch]">{title}</p>
        <p className="text-body text-ink-2 max-w-[54ch] mb-6">{text}</p>

        <ul className="flex flex-col gap-2.5 mb-7">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5 text-ui text-ink">
              <Check size={16} strokeWidth={2.25} className="mt-0.5 shrink-0" style={{ color }} aria-hidden="true" />
              {feature}
            </li>
          ))}
        </ul>

        <div className="mt-auto flex flex-wrap gap-3">
          {links.map((link) => (
            <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="btn-secondary-ghost h-11 px-4 text-ui">
              <span>{link.label}</span>
              <ExternalLink size={15} strokeWidth={2} aria-hidden="true" />
              <span className="sr-only">(abre en otra pestaña)</span>
            </a>
          ))}
        </div>
      </div>

      <div className="relative h-[340px] sm:h-[400px] overflow-hidden border-t border-rule bg-raised px-6 pt-8">
        <div className="mx-auto w-full max-w-[290px] rounded-t-[30px] border border-b-0 border-rule-strong bg-card px-2 pt-2">
          <img
            src={screenshot.src}
            alt={screenshot.alt}
            width={screenshot.width}
            height={screenshot.height}
            loading="lazy"
            decoding="async"
            className="block h-auto w-full rounded-t-[22px]"
          />
        </div>
      </div>
    </article>
  );
}

export default function InitiativesSection() {
  return (
    <section id="iniciativas" className="w-full scroll-mt-16 py-20 lg:py-24 bg-card border-b border-rule">
      <div className="site-container">
        <div className="max-w-3xl mb-12">
          <h2 className="text-[clamp(1.875rem,3vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-ink mb-4 max-w-[24ch]">
            Dos iniciativas propias que ya puedes usar.
          </h2>
          <p className="text-body text-ink-2 max-w-[62ch]">
            Una acompaña a cada persona en sus metas. La otra acerca a los vecinos con los negocios y eventos de su zona.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {INITIATIVES.map((initiative) => (
            <InitiativeCard key={initiative.id} initiative={initiative} />
          ))}
        </div>
      </div>
    </section>
  );
}
