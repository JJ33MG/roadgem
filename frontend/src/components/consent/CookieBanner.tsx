import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CONSENT_OPEN_EVENT, clearMarketingCookies, readConsent, saveConsent } from '@/lib/consent';
import { PIXEL_ID, TIKTOK_PIXEL_ID, loadPixels, pixelEvent, pixelLoaded } from '@/lib/pixel';

/**
 * The cookie choice (30 Nov). Shown only when there is something to choose: the Meta or TikTok Pixel is configured
 * (TikTok since 10 Dec, under the same yes). "No" is one click, just like "yes"; nothing for marketing loads before
 * a yes; the footer link reopens it. 23 Dec: compact on phones (no title, small text, buttons side by side), so the
 * planner's "Plan my trip" button stays in view for visitors from the ads. 25 Dec: on phones one short line that names
 * both pixels, with the full text behind "More" (it covered a quarter of the ad landing trip); same two choices.
 */
export function CookieBanner({ pixelId = PIXEL_ID, tiktokId = TIKTOK_PIXEL_ID }: { pixelId?: string; tiktokId?: string }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const any = Boolean(pixelId || tiktokId);
  const [open, setOpen] = useState(() => any && readConsent() === null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    loadPixels({ meta: pixelId, tiktok: tiktokId });
    const reopen = () => setOpen(true);
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, [pixelId, tiktokId]);

  // A page view per page, not only the first (the site is one page app). The first page's view is sent by the
  // loaders themselves, so it is skipped here rather than counted twice.
  const firstPath = useRef(true);
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    if (pixelLoaded()) pixelEvent('PageView');
  }, [pathname]);

  if (!open || !any) return null;

  const choose = (marketing: boolean) => {
    const before = readConsent()?.marketing;
    saveConsent({ marketing });
    setOpen(false);
    if (marketing) loadPixels({ meta: pixelId, tiktok: tiktokId });
    else if (before) {
      // A "no" after a "yes": remove Meta's and TikTok's cookies and reload, so the pixels are gone from this page too.
      clearMarketingCookies();
      window.location.reload();
    }
  };

  return (
    <div role="dialog" aria-modal="false" aria-labelledby="cookie-title" className="fixed inset-x-0 bottom-0 z-50 border-t border-rule bg-paper shadow-lg">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-8 px-16 py-12 md:gap-16 md:px-40 md:py-16">
        <div className="min-w-0 max-w-[70ch]">
          <p id="cookie-title" className="hidden font-display text-[19px] text-ink md:block" style={{ fontWeight: 500 }}>{t('consent.title')}</p>
          {/* Phones (25 Dec): one short line that names both pixels; the full text is one tap away ("More"). */}
          <p className="text-[13px] leading-snug text-muted md:hidden">
            {t('consent.short')}{' '}
            <button type="button" className="underline" aria-expanded={more} aria-controls="cookie-long" onClick={() => setMore((m) => !m)}>{t(more ? 'consent.less' : 'consent.details')}</button>
            {' · '}
            <Link to="/privacy" className="underline">{t('consent.more')}</Link>
          </p>
          <p id="cookie-long" data-cookie-long className={`${more ? 'mt-8 block' : 'hidden md:block'} text-[13px] leading-snug text-muted md:mt-4 md:text-[16px] md:leading-normal`}>
            {t('consent.body')} <Link to="/privacy" className="underline">{t('consent.more')}</Link>
          </p>
        </div>
        <div className="flex w-full gap-8 md:w-auto">
          <button type="button" className="btn-light cookie-btn flex-1 md:flex-none" onClick={() => choose(false)}>{t('consent.reject')}</button>
          <button type="button" className="btn-light cookie-btn flex-1 md:flex-none" onClick={() => choose(true)}>{t('consent.accept')}</button>
        </div>
      </div>
    </div>
  );
}
