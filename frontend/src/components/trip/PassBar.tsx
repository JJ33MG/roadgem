// The sticky Trip pass bar (25 Dec). In a week ~890 visits (mostly from the ads) but only 45 saw the Trip pass block:
// it sits about 6 phone screens down. One compact row at the bottom of the screen says how many gems wait on this
// route and what the pass costs; a tap scrolls to the block (#trip-pass). It never starts a checkout itself, steps
// away while the block is in view or the cookie choice is open, and is not the paywall_seen moment (that stays the
// block half in view).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CONSENT_EVENT, CONSENT_OPEN_EVENT, readConsent } from '@/lib/consent';
import { ANY_PIXEL_ID } from '@/lib/pixel';

/** True while the cookie banner is open: there is a pixel to choose about and no choice yet, or the settings were reopened. */
function useCookieChoiceOpen(possible: boolean): boolean {
  const [open, setOpen] = useState(() => possible && readConsent() === null);
  useEffect(() => {
    if (!possible) return;
    const opened = () => setOpen(true);
    const chosen = () => setOpen(false);
    window.addEventListener(CONSENT_OPEN_EVENT, opened);
    window.addEventListener(CONSENT_EVENT, chosen);
    return () => {
      window.removeEventListener(CONSENT_OPEN_EVENT, opened);
      window.removeEventListener(CONSENT_EVENT, chosen);
    };
  }, [possible]);
  return open;
}

/** True while any part of the element is in view (no observer: never). */
function useInView(targetId: string): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => setInView(entries[entries.length - 1].isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [targetId]);
  return inView;
}

interface Props {
  /** The block the bar points at. */
  targetId: string;
  /** Gems of this trip the viewer cannot see yet (the real count; 0: no bar). */
  lockedGems: number;
  /** The Trip pass price, already formatted. */
  price: string;
  onTap?: () => void;
  /** Whether a cookie banner can be open at all (a pixel is configured). */
  bannerPossible?: boolean;
}

export function PassBar({ targetId, lockedGems, price, onTap, bannerPossible = ANY_PIXEL_ID }: Props) {
  const { t } = useTranslation();
  const blockInView = useInView(targetId);
  // On an ad's first screen planning comes first: the bar waits until that form is out of view (28 Dec).
  const planInView = useInView('ad-plan');
  const cookieOpen = useCookieChoiceOpen(bannerPossible);
  const exists = lockedGems > 0;
  const shown = exists && !blockInView && !planInView && !cookieOpen;

  // The page keeps room for the bar under its footer, and the feedback button moves above it while it shows.
  useEffect(() => {
    if (!exists) return;
    document.documentElement.classList.add('has-pass-bar');
    return () => document.documentElement.classList.remove('has-pass-bar');
  }, [exists]);
  useEffect(() => {
    if (!shown) return;
    document.documentElement.classList.add('pass-bar-on');
    return () => document.documentElement.classList.remove('pass-bar-on');
  }, [shown]);

  if (!shown) return null;

  const go = () => {
    const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(targetId)?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    onTap?.();
  };

  return (
    <aside className="pass-bar theme-night" aria-label={t('trip.barLabel')}>
      <p className="pass-bar-text">{t('trip.barGems', { count: lockedGems })}</p>
      <button type="button" className="pass-bar-btn" onClick={go}>{t('trip.barPass', { price })}</button>
    </aside>
  );
}
