// The ad pixels: they measure which ads bring people who plan a trip, sign up or pay.
// Meta Pixel (30 Nov): loads only when VITE_META_PIXEL_ID is set AND the visitor said yes to marketing cookies.
// TikTok Pixel (10 Dec): the same rule with VITE_TIKTOK_PIXEL_ID. Without an id and a yes, nothing goes to either.
import { readConsent } from './consent';

const envId = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The Meta Pixel id (kept as PIXEL_ID for the existing callers). */
export const PIXEL_ID: string = envId(import.meta.env.VITE_META_PIXEL_ID);
export const TIKTOK_PIXEL_ID: string = envId(import.meta.env.VITE_TIKTOK_PIXEL_ID);
/** Whether there is any pixel to ask consent for (cookie banner, footer link). */
export const ANY_PIXEL_ID = Boolean(PIXEL_ID || TIKTOK_PIXEL_ID);

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[][]; loaded: boolean; version: string; push: unknown };
type Ttq = unknown[][] & {
  methods: string[];
  setAndDefer: (target: Record<string, unknown>, method: string) => void;
  instance: (id: string) => unknown;
  load: (id: string, options?: Record<string, unknown>) => void;
  page: () => void;
  track: (event: string, params?: Record<string, unknown>) => void;
  _i?: Record<string, unknown[] & { _u?: string }>;
  _t?: Record<string, number>;
  _o?: Record<string, Record<string, unknown>>;
};

let loaded = false;
let ttLoaded = false;

const allowed = (id: string) => Boolean(id) && Boolean(readConsent()?.marketing);

/** Loads the Meta Pixel when allowed; returns whether it is (now) loaded. */
export function loadPixel(id: string = PIXEL_ID): boolean {
  if (loaded) return true;
  if (!allowed(id)) return false;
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

const TIKTOK_SDK = 'https://analytics.tiktok.com/i18n/pixel/events.js';
const TTQ_METHODS = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent'];

/** Loads the TikTok Pixel when allowed; returns whether it is (now) loaded. */
export function loadTikTok(id: string = TIKTOK_PIXEL_ID): boolean {
  if (ttLoaded) return true;
  if (!allowed(id)) return false;
  const w = window as unknown as { ttq?: Ttq; TiktokAnalyticsObject?: string };
  // TikTok's standard base code, written out: ttq is a queue of calls until events.js arrives and replays it.
  w.TiktokAnalyticsObject = 'ttq';
  const ttq = (w.ttq ?? []) as Ttq;
  w.ttq = ttq;
  ttq.methods = TTQ_METHODS;
  ttq.setAndDefer = (target, method) => {
    target[method] = (...args: unknown[]) => {
      (target as unknown as unknown[][]).push([method, ...args]);
    };
  };
  for (const m of ttq.methods) ttq.setAndDefer(ttq as unknown as Record<string, unknown>, m);
  ttq.instance = (pid: string) => {
    const e = ttq._i?.[pid] ?? [];
    for (const m of ttq.methods) ttq.setAndDefer(e as unknown as Record<string, unknown>, m);
    return e;
  };
  ttq.load = (pid, options) => {
    ttq._i = ttq._i ?? {};
    ttq._i[pid] = [];
    ttq._i[pid]._u = TIKTOK_SDK;
    ttq._t = ttq._t ?? {};
    ttq._t[pid] = Date.now();
    ttq._o = ttq._o ?? {};
    ttq._o[pid] = options ?? {};
    const s = document.createElement('script');
    s.type = 'text/javascript';
    s.async = true;
    s.src = `${TIKTOK_SDK}?sdkid=${encodeURIComponent(pid)}&lib=ttq`;
    document.head.appendChild(s);
  };
  ttq.load(id);
  ttq.page();
  ttLoaded = true;
  return true;
}

/** Loads every configured pixel the visitor allowed. */
export function loadPixels(ids: { meta?: string; tiktok?: string } = { meta: PIXEL_ID, tiktok: TIKTOK_PIXEL_ID }): void {
  if (ids.meta) loadPixel(ids.meta);
  if (ids.tiktok) loadTikTok(ids.tiktok);
}

/** Meta's standard event names → TikTok's. PageView is ttq.page(); names not listed pass through unchanged. */
const TIKTOK_EVENT: Record<string, string> = {
  Purchase: 'CompletePayment',
  CompleteRegistration: 'CompleteRegistration',
  InitiateCheckout: 'InitiateCheckout',
  Lead: 'SubmitForm',
};

/**
 * The event ids the browser pixel shares with the server's Conversions API (backend/src/utils/metaCapi.ts builds the
 * same strings), so Meta counts a trip, an account or a payment once even when both send it (22 Dec).
 */
export const metaEventId = {
  lead: (tripId: string) => `lead-${tripId}`,
  registration: (userId: string) => `reg-${userId}`,
  purchase: (stripeSessionId: string) => `purchase-${stripeSessionId}`,
};

/**
 * A standard event (PageView, Lead, CompleteRegistration, InitiateCheckout, Purchase) under its Meta name, sent to
 * every loaded pixel; nothing without consent. Purchase params are { value, currency: 'EUR' } for both. With an
 * eventId, Meta gets { eventID } and TikTok { event_id }, for deduplication with the server's events.
 */
export function pixelEvent(name: string, params?: Record<string, unknown>, eventId?: string): void {
  if (loaded) {
    const fbq = (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq;
    try {
      if (eventId) fbq?.('track', name, params ?? {}, { eventID: eventId });
      else fbq?.('track', name, ...(params ? [params] : []));
    } catch {
      // Measuring never breaks the site.
    }
  }
  if (ttLoaded) {
    const ttq = (window as unknown as { ttq?: Partial<Ttq> & { track?: (e: string, p?: Record<string, unknown>, o?: Record<string, unknown>) => void } }).ttq;
    try {
      if (name === 'PageView') ttq?.page?.();
      else if (eventId) ttq?.track?.(TIKTOK_EVENT[name] ?? name, params ?? {}, { event_id: eventId });
      else ttq?.track?.(TIKTOK_EVENT[name] ?? name, ...((params ? [params] : []) as [Record<string, unknown>?]));
    } catch {
      // Measuring never breaks the site.
    }
  }
}

/** Meta's own first-party cookies (_fbp, _fbc), set by the pixel after a yes: "fbp|fbc", or '' when there are none. */
export function metaCookieHeader(cookie: string = typeof document === 'undefined' ? '' : document.cookie): string {
  const get = (n: string) => cookie.split(/;\s*/).find((c) => c.startsWith(`${n}=`))?.slice(n.length + 1) ?? '';
  const fbp = get('_fbp');
  const fbc = get('_fbc');
  return fbp || fbc ? `${fbp}|${fbc}`.slice(0, 600) : '';
}

/** Whether any pixel is loaded. */
export const pixelLoaded = () => loaded || ttLoaded;
export const tiktokLoaded = () => ttLoaded;
export function resetPixelForTest() {
  loaded = false;
  ttLoaded = false;
}
