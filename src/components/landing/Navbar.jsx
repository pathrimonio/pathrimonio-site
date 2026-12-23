import React, { useState } from 'react';
import { FORMALIA_ENABLED } from '../../config/siteConfig';
import { Menu, X, ArrowRight, Sun, Moon } from 'lucide-react';

export default function Navbar({
  onOpenPortal,
  onOpenRegister,
  theme,
  onToggleTheme,
  onNavigate,
  isSubpage = false
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { name: 'Iniciativas', href: isSubpage ? '/#iniciativas' : '#iniciativas' },
    { name: 'Comunidad', href: isSubpage ? '/#comunidad' : '#comunidad' },
    { name: 'Software a medida', href: isSubpage ? '/#roles' : '#roles' },
    ...(FORMALIA_ENABLED ? [{ name: 'Formalia', href: isSubpage ? '/formalia' : '#formalia-demo' }] : []),
    { name: 'Pathcom', href: '/pathcom' },
    { name: 'FAQ', href: isSubpage ? '/#faq' : '#faq' },
  ];

  const handleNavClick = (href) => (e) => {
    setMobileMenuOpen(false);
    if (onNavigate && href.startsWith('/')) {
      e.preventDefault();
      onNavigate(href);
    }
  };

  const isDarkTheme = theme !== 'light';

  return (
    <header className="sticky top-0 z-50 w-full border-b border-rule bg-ground text-ink">
      <div className="site-container h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <a
          href="/"
          onClick={(e) => {
            if (isSubpage && onNavigate) {
              e.preventDefault();
              onNavigate('/');
            }
          }}
          className="flex shrink-0 items-center gap-2.5 text-ink font-semibold tracking-tight text-lg"
        >
          <img
            src={
              isDarkTheme
                ? '/assets/images/logo-sin-fondo-oscuro.png'
                : '/assets/images/logo-sin-fondo-claro.png'
            }
            alt="Pathrimonio"
            className="h-9 sm:h-10 w-auto aspect-square shrink-0 object-contain"
          />
          <img
            src={
              isDarkTheme
                ? '/assets/images/Banner_PATHRIMONIO_COMPANY.png'
                : '/assets/images/Banner_Blanco_PATHRIMONIO_COMPANY.png'
            }
            alt="Pathrimonio Company"
            className="h-8 sm:h-9 w-auto object-contain shrink-0"
          />
        </a>

        {/* Desktop Nav Links */}
        <nav aria-label="Secciones" className="hidden xl:flex items-center gap-6">
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              onClick={handleNavClick(link.href)}
              className="nav-link-draw whitespace-nowrap text-ui font-semibold text-ink-2 hover:text-ink transition-colors"
            >
              {link.name}
            </a>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden sm:flex items-center gap-2">
          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            className="btn-ghost h-9 w-9 p-0"
          >
            {theme === 'dark' ? (
              <Sun size={18} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Moon size={18} strokeWidth={2} aria-hidden="true" />
            )}
          </button>

          <button
            onClick={onOpenPortal}
            className="btn-secondary-ghost h-9 px-3.5 text-ui whitespace-nowrap"
          >
            Portal Operativo
          </button>
          <a
            href={isSubpage ? '/#comunidad' : '#comunidad'}
            onClick={handleNavClick(isSubpage ? '/#comunidad' : '#comunidad')}
            className="btn-accent group h-9 px-3.5 text-ui whitespace-nowrap"
          >
            <span>Proponer iniciativa</span>
            <ArrowRight size={16} strokeWidth={2} className="transition-transform duration-[var(--t-quick)] group-hover:translate-x-[3px]" aria-hidden="true" />
          </a>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="btn-ghost h-9 w-9 p-0 xl:hidden"
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} strokeWidth={2} aria-hidden="true" /> : <Menu size={20} strokeWidth={2} aria-hidden="true" />}
          </button>
        </div>

        {/* Mobile Menu & Theme Buttons */}
        <div className="flex sm:hidden items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            className="btn-ghost h-11 w-11 p-0"
          >
            {theme === 'dark' ? (
              <Sun size={20} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Moon size={20} strokeWidth={2} aria-hidden="true" />
            )}
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="btn-ghost h-11 w-11 p-0"
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={22} strokeWidth={2} aria-hidden="true" /> : <Menu size={22} strokeWidth={2} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden border-t border-rule bg-ground px-4 pb-5 pt-2 flex flex-col">
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              onClick={handleNavClick(link.href)}
              className="flex h-12 items-center border-b border-rule text-body font-semibold text-ink"
            >
              {link.name}
            </a>
          ))}
          <div className="pt-4 flex flex-col gap-2">
            <div className="flex sm:hidden items-center justify-between py-1">
              <span className="text-ui text-ink-2">Modo de color</span>
              <button
                type="button"
                onClick={onToggleTheme}
                className="btn-secondary-ghost h-10 px-3 text-ui"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun size={16} aria-hidden="true" />
                    <span>Claro</span>
                  </>
                ) : (
                  <>
                    <Moon size={16} aria-hidden="true" />
                    <span>Oscuro</span>
                  </>
                )}
              </button>
            </div>
            <button
              onClick={() => { setMobileMenuOpen(false); onOpenPortal(); }}
              className="btn-secondary-ghost w-full h-11 text-ui sm:hidden"
            >
              Portal Operativo (Ingreso)
            </button>
            <button
              onClick={() => { setMobileMenuOpen(false); onOpenRegister(); }}
              className="btn-ghost w-full h-11 text-ui"
            >
              Crear Cuenta Colaborador
            </button>
            <a
              href={isSubpage ? '/#comunidad' : '#comunidad'}
              onClick={handleNavClick(isSubpage ? '/#comunidad' : '#comunidad')}
              className="btn-accent w-full h-12 text-body sm:hidden"
            >
              Proponer iniciativa
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
