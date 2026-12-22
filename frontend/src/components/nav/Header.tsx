import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from 'react-i18next';
import { MobileMenu } from './MobileMenu';
import { LanguageSwitcher } from './LanguageSwitcher';

/** The main links; labels are translation keys. */
export const NAV_LINKS = [
  { to: '/plan', label: 'nav.plan' },
  { to: '/road-trips', label: 'nav.roadTrips' },
  { to: '/costs', label: 'nav.costs' },
  { to: '/pricing', label: 'nav.pricing' },
];

/** Edge-aligned: the wordmark, four links, one action. The same light ground on every page (16 Dec). */
export function Header() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <>
    {/* Keyboard and screen-reader users jump past the header (UX audit 22 Dec). */}
    <a href="#main" className="skip-link">{t('nav.skipToContent')}</a>
    <header className="site-header sticky top-0 z-50 border-b border-rule bg-paper">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-24 px-16 py-12 md:px-40">
        <Link to="/" aria-label="RoamGem" className="font-display text-[24px] text-ink no-underline" style={{ fontWeight: 500, letterSpacing: '-0.02em' }}>
          RoamGem
        </Link>
        <nav aria-label={t('nav.main')} className="hidden items-center gap-[28px] lg:flex">
          {NAV_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => `nav-link whitespace-nowrap text-[17px] no-underline ${isActive ? 'underline decoration-accent' : ''}`}>
              {t(l.label)}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-12 lg:flex">
          <LanguageSwitcher />
          {user ? (
            <>
              <Link to="/dashboard" className="nav-link text-[17px] no-underline">{t('nav.myTrips')}</Link>
              <button type="button" onClick={() => { logout(); navigate('/'); }} className="btn-header">{t('nav.logOut')}</button>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-link text-[17px] no-underline">{t('nav.logIn')}</Link>
              <Link to="/signup" className="btn-header no-underline">{t('nav.signUp')}</Link>
            </>
          )}
        </div>
        <div className="flex items-center gap-8 lg:hidden">
        <LanguageSwitcher />
        <button
          type="button"
          className="flex h-[48px] w-[48px] items-center justify-center rounded-btn border border-rule text-ink lg:hidden"
          aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
        </div>
      </div>
      {open && <MobileMenu links={NAV_LINKS} onClose={() => setOpen(false)} />}
    </header>
    </>
  );
}
