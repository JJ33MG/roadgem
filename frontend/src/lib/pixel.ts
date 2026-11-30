// The Meta Pixel (30 Nov): measures which ads bring people who plan a trip, sign up or pay. It loads only when
// VITE_META_PIXEL_ID is set AND the visitor said yes to marketing cookies. Without both, nothing goes to Meta.
import { readConsent } from './consent';

export const PIXEL_ID: string = (import.meta.env.VITE_META_PIXEL_ID as string | undefined)?.trim() ?? '';

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[][]; loaded: boolean; version: string; push: unknown };
let loaded = false;

/** Loads the Pixel when allowed; returns whether it is (now) loaded. */
export function loadPixel(id: string = PIXEL_ID): boolean {
  if (loaded) return true;
  if (!id || !readConsent()?.marketing) return false;
  const w = window as unknown as { fbq?: Fbq; _fbq?: Fbq };
  if (!w.fbq) {
    // Meta's standard loader, written out: a queue until the script arrives.
    const q = function (...args: unknown[]) {
      if (q.callMethod) q.callMethod(...args);
      else q.queue.push(args);
    } as Fbq;
    q.queue = [];
    q.loaded = true;
    q.version = '2.0';
    q.push = q;
    w.fbq = q;
    w._fbq = q;
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
  }
  w.fbq!('init', id);
  w.fbq!('track', 'PageView');
  loaded = true;
  return true;
}

/** A standard Meta event (Lead, CompleteRegistration, InitiateCheckout, Purchase, PageView); nothing without consent. */
export function pixelEvent(name: string, params?: Record<string, unknown>): void {
  if (!loaded) return;
  const fbq = (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq;
  try {
    fbq?.('track', name, ...(params ? [params] : []));
  } catch {
    // Measuring never breaks the site.
  }
}

export const pixelLoaded = () => loaded;
export function resetPixelForTest() {
  loaded = false;
}
