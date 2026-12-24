// How close people came to buying (24 Dec): the two steps only the browser sees go to our own server as a beacon,
// paywall_seen (the Trip pass block came into view) and offer_open (an offer was opened). The checkout steps are
// recorded by the server itself. Sent: the step, the product, signed in or not, the visit's source and our own mark.
// Never an id, email or trip. Each step is sent at most once per page view; nothing changes on screen.
import { baseURL, getAuthToken } from './apiClient';
import { readAttribution } from './attribution';
import { isInternal } from './internal';
import { currentArm } from './offer';

export type FunnelStep = 'paywall_seen' | 'offer_open';
export type FunnelProduct = 'plus' | 'trip_pass' | 'kids_book' | 'gift';

const sent = new Set<string>();

/** For tests: forget which steps were sent. */
export function resetFunnelForTest(): void {
  sent.clear();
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
