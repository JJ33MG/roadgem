import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CONSENT_OPEN_EVENT, clearMarketingCookies, readConsent, saveConsent } from '@/lib/consent';
import { PIXEL_ID, loadPixel, pixelEvent, pixelLoaded } from '@/lib/pixel';

/**
 * The cookie choice (30 Nov). Shown only when there is something to choose: the Meta Pixel is configured.
 * "No" is one click, just like "yes"; nothing for marketing loads before a yes; the footer link reopens it.
 */
export function CookieBanner({ pixelId = PIXEL_ID }: { pixelId?: string }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(() => Boolean(pixelId) && readConsent() === null);

  useEffect(() => {
    if (pixelId) loadPixel(pixelId);
    const reopen = () => setOpen(true);
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, [pixelId]);

  // A page view per page, not only the first (the site is one page app).
  useEffect(() => {
    if (pixelLoaded()) pixelEvent('PageView');
  }, [pathname]);

  if (!open || !pixelId) return null;

  const choose = (marketing: boolean) => {
    const before = readConsent()?.marketing;
    saveConsent({ marketing });
    setOpen(false);
    if (marketing) loadPixel(pixelId);
    else if (before) {
      // A "no" after a "yes": remove Meta's cookies and reload, so the Pixel is gone from this page too.
      clearMarketingCookies();
      window.location.reload();
    }
  };

  return (
    <div role="dialog" aria-modal="false" aria-labelledby="cookie-title" className="fixed inset-x-0 bottom-0 z-50 border-t border-rule bg-paper shadow-lg">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-16 px-16 py-16 md:px-40">
        <div className="min-w-0 max-w-[70ch]">
          <p id="cookie-title" className="font-display text-[19px] text-ink" style={{ fontWeight: 500 }}>{t('consent.title')}</p>
          <p className="mt-4 text-[16px] text-muted">
            {t('consent.body')} <Link to="/privacy" className="underline">{t('consent.more')}</Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-8">
          <button type="button" className="btn-light" onClick={() => choose(false)}>{t('consent.reject')}</button>
          <button type="button" className="btn-light" onClick={() => choose(true)}>{t('consent.accept')}</button>
        </div>
      </div>
    </div>
  );
}
