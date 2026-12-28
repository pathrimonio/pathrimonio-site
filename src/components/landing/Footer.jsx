import React from 'react';
import { ExternalLink, SlidersHorizontal, BookOpenCheck, MessageSquare } from 'lucide-react';
import { useConsent } from '../../context/ConsentContext';
import { LEGAL_ENTITY } from '../../config/siteConfig';
import { PATHWAY_PLAY_URL } from './initiativesData';

const linkClass = 'text-[#b9bbbe] hover:text-[#f2f1ee] underline-offset-4 hover:underline';

export default function Footer({ onNavigate }) {
  const { openPreferencesModal } = useConsent();

  const handleLinkClick = (path) => (e) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(path);
    }
  };

  return (
    <footer className="[--focus-ring:#ffc000] w-full bg-[#0c0d0f] text-[#f2f1ee] border-t border-[#2e3135] py-14">
      <div className="site-container">
        <div className="grid gap-10 lg:grid-cols-12 pb-10 border-b border-[#2e3135]">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-2.5 mb-3">
              <img src="/assets/images/logo-sin-fondo-oscuro.png" alt="Pathrimonio Company" className="w-8 h-8 object-contain shrink-0" />
              <span className="font-bold text-[1.0625rem]">Pathrimonio Company</span>
            </div>
            <p className="text-ui text-[#b9bbbe] max-w-[44ch]">
              Desarrollamos software para el crecimiento de las personas y sus comunidades.
            </p>
          </div>

          <nav aria-label="Comunidad y contacto" className="lg:col-span-7 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-6 gap-y-3 lg:justify-end text-ui">
            <a href="/pathcom" onClick={handleLinkClick('/pathcom')} className={linkClass}>
              Pathcom &amp; Market
            </a>
            <a href="/buzon" onClick={handleLinkClick('/buzon')} className={linkClass}>
              Buzón de Sugerencias
            </a>
            <a
              href={PATHWAY_PLAY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`${linkClass} inline-flex items-center gap-1.5`}
            >
              Pathway App (Google Play)
              <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
              <span className="sr-only">(abre en otra pestaña)</span>
            </a>
            <a href="https://sihay.pathrimonio.site/" target="_blank" rel="noopener noreferrer" className={`${linkClass} inline-flex items-center gap-1.5`}>
              SiHay
              <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
              <span className="sr-only">(abre en otra pestaña)</span>
            </a>
            <a
              href={`https://wa.me/${LEGAL_ENTITY.whatsappDigits}?text=Hola,%20quisiera%20contactar%20al%20equipo%20de%20Pathrimonio`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-accent h-11 px-4 text-ui self-start"
            >
              <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
              <span>WhatsApp Directo</span>
            </a>
          </nav>
        </div>

        <div className="py-6 border-b border-[#2e3135] flex flex-wrap items-center justify-between gap-4 text-caption">
          <nav aria-label="Enlaces legales" className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <a href="/legal/aviso-legal" onClick={handleLinkClick('/legal/aviso-legal')} className={linkClass}>
              Aviso Legal
            </a>
            <a href="/legal/privacidad" onClick={handleLinkClick('/legal/privacidad')} className={linkClass}>
              Política de Privacidad
            </a>
            <a href="/legal/cookies" onClick={handleLinkClick('/legal/cookies')} className={linkClass}>
              Política de Cookies
            </a>
            <a
              href="/legal/libro-reclamaciones"
              onClick={handleLinkClick('/legal/libro-reclamaciones')}
              className="inline-flex items-center gap-1.5 font-semibold text-[#f2f1ee] hover:underline underline-offset-4"
            >
              <BookOpenCheck size={16} strokeWidth={2} aria-hidden="true" />
              <span>Libro de Reclamaciones</span>
            </a>
          </nav>
          <button
            type="button"
            onClick={openPreferencesModal}
            className="inline-flex h-10 items-center gap-1.5 rounded-[4px] border border-[#5c6066] px-3 font-semibold text-[#f2f1ee] hover:bg-[#23262a] transition-colors"
          >
            <SlidersHorizontal size={14} strokeWidth={2} aria-hidden="true" />
            <span>Configurar cookies</span>
          </button>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-caption text-[#8e9196]">
          <span>© 2026 Pathrimonio Company. Todos los derechos reservados.</span>
          <a href={`mailto:${LEGAL_ENTITY.email}`} className="hover:text-[#f2f1ee] hover:underline underline-offset-4">
            {LEGAL_ENTITY.email}
          </a>
        </div>
      </div>
    </footer>
  );
}
