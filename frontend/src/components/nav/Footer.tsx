import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { openConsent } from '@/lib/consent';
import { ANY_PIXEL_ID } from '@/lib/pixel';

const LINKS = [
  { to: '/plan', label: 'nav.plan' },
  { to: '/pricing', label: 'nav.pricing' },
  { to: '/community', label: 'nav.community' },
  { to: '/road-trips', label: 'rt.title' },
  { to: '/costs', label: 'cp.title' },
  { to: '/gift', label: 'gift.footer' },
  { to: '/privacy', label: 'footer.privacy' },
  { to: '/terms', label: 'footer.terms' },
];

/** A quiet row: the wordmark, a few links and the photo credits. */
export function Footer() {
  const { t } = useTranslation();
  const home = useLocation().pathname === '/';
  return (
    <footer className={`border-t border-rule bg-paper ${home ? 'theme-night' : ''}`}>
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-start justify-between gap-24 px-16 py-40 md:px-40">
        <div>
          <p className="font-display text-[22px] text-ink" style={{ fontWeight: 500 }}>RoamGem</p>
          <p className="mt-8 text-[16px] text-muted">© {new Date().getFullYear()} RoamGem</p>
        </div>
        <nav aria-label={t('footer.label')} className="flex flex-wrap gap-24">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="footer-link text-[17px]">{t(l.label)}</Link>
          ))}
          {ANY_PIXEL_ID && (
            <button type="button" onClick={openConsent} className="footer-link text-left text-[17px]">{t('consent.settings')}</button>
          )}
        </nav>
        <p className="max-w-[60ch] text-[15px] text-muted">
          {t('footer.credits')}
        </p>
      </div>
    </footer>
  );
}
