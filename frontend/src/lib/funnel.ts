// How close people came to buying (24 Dec): the two steps only the browser sees go to our own server as a beacon,
// paywall_seen (the Trip pass block came into view) and offer_open (an offer was opened). The checkout steps are
// recorded by the server itself. Sent: the step, the product, signed in or not, the visit's source and our own mark.
// Never an id, email or trip. Each step is sent at most once per page view; nothing changes on screen.
// Engagement on the trip page (25 Dec: ~150 ad visits a day land on a trip page and nobody buys; did they leave within
// seconds or read?): trip_view (the trip is on the page), stay_10s / stay_30s (seconds the tab was in view) and
// scroll_half (the bottom of the screen passed half of the page), by the same beacon and rules (`trackEngagement`).
// ad_days_tap (26 Dec): the main button ("See the 3 days") of the first screen on a trip opened from an ad.
// ad_plan_tap (28 Dec): that screen's main button since then, "Plan my trip to ...".
import { baseURL, getAuthToken } from './apiClient';
import { readAttribution } from './attribution';
import { isInternal } from './internal';
import { currentArm } from './offer';

export type FunnelStep = 'paywall_seen' | 'offer_open' | 'trip_view' | 'stay_10s' | 'stay_30s' | 'scroll_half' | 'ad_days_tap' | 'ad_plan_tap';
export type FunnelProduct = 'plus' | 'trip_pass' | 'kids_book' | 'gift';

const sent = new Set<string>();

/** For tests: forget which steps were sent. */
export function resetFunnelForTest(): void {
  sent.clear();
  byHand();
}

/** Counts one step without delaying anything; `key` separates offers on one page (e.g. a trip id). */
export function trackFunnel(step: FunnelStep, product: FunnelProduct, key = ''): void {
  const id = `${step}:${product}:${key}`;
  if (sent.has(id)) return;
  sent.add(id);
  try {
    const attribution = readAttribution();
    const body = { step, product, signedIn: !!getAuthToken(), ...(attribution ? { attribution } : {}), ...(isInternal() ? { internal: true } : {}), ...(currentArm() ? { arm: currentArm() } : {}) };
    navigator.sendBeacon?.(`${baseURL ?? '/api'}/track/funnel`, new Blob([JSON.stringify(body)], { type: 'application/json' }));
  } catch {
    // Counting is best effort.
  }
}

/** Calls `onSeen` once when the element is at least half in view (no observer: never). Returns the clean-up. */
export function whenSeen(el: Element | null, onSeen: () => void): () => void {
  if (!el || typeof IntersectionObserver === 'undefined') return () => undefined;
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      onSeen();
    }
  }, { threshold: 0.5 });
  io.observe(el);
  return () => io.disconnect();
}

/** What a visitor does to scroll by hand: from then on a scroll is theirs again. */
const BY_HAND = ['touchmove', 'wheel', 'keydown', 'pointerdown'] as const;
let ownScroll = false;
const byHand = () => {
  ownScroll = false;
  BY_HAND.forEach((e) => window.removeEventListener(e, byHand));
};

/** Our own button is about to scroll the page: that never counts as scroll_half (26 Dec). */
export function ignoreOwnScroll(): void {
  ownScroll = true;
  BY_HAND.forEach((e) => window.addEventListener(e, byHand, { passive: true }));
}

/** Visible seconds after which a stay step is counted. */
const STAYS: readonly [number, FunnelStep][] = [[10, 'stay_10s'], [30, 'stay_30s']];

/** Counts a trip page's engagement (25 Dec): the view now, 10 and 30 seconds of time with the tab in view, and a
 *  scroll past half of the page. `key` (the trip id) only keeps each step to once per page view; it is never sent.
 *  Returns the clean-up. Changes nothing on screen. */
export function trackEngagement(key: string): () => void {
  trackFunnel('trip_view', 'trip_pass', key);
  let seconds = 0;
  const timer = window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    seconds += 1;
    for (const [at, step] of STAYS) if (seconds === at) trackFunnel(step, 'trip_pass', key);
    if (seconds >= STAYS[STAYS.length - 1][0]) window.clearInterval(timer);
  }, 1000);
  // Only a real scroll counts: a page still loading (short) or one that fits the screen is no "scrolled half".
  const onScroll = () => {
    if (ownScroll || window.scrollY <= 0) return;
    if (window.scrollY + window.innerHeight < document.documentElement.scrollHeight / 2) return;
    window.removeEventListener('scroll', onScroll);
    trackFunnel('scroll_half', 'trip_pass', key);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('scroll', onScroll);
  };
}
