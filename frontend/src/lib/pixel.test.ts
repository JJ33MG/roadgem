// The TikTok Pixel (10 Dec) sits next to the Meta Pixel under the same rule: nothing loads, and no request goes to
// TikTok, unless VITE_TIKTOK_PIXEL_ID is set AND the visitor said yes to marketing cookies.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveConsent } from './consent';
import { loadPixel, loadPixels, loadTikTok, metaCookieHeader, metaEventId, pixelEvent, resetPixelForTest, tiktokLoaded } from './pixel';
import { checkoutSessionFromUrl } from '@/hooks/usePurchaseEvent';

const TT = 'C1ABCD2EFGHIJ3KLMN4O';
const ttScript = () => document.head.querySelector('script[src*="analytics.tiktok.com"]');
type W = { ttq?: unknown; fbq?: unknown; _fbq?: unknown; TiktokAnalyticsObject?: unknown };

describe('TikTok Pixel', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    resetPixelForTest();
    const w = window as W;
    delete w.ttq;
    delete w.fbq;
    delete w._fbq;
    delete w.TiktokAnalyticsObject;
  });

  it('loads nothing without a marketing yes', () => {
    expect(loadTikTok(TT)).toBe(false); // no choice yet
    saveConsent({ marketing: false });
    expect(loadTikTok(TT)).toBe(false);
    expect(ttScript()).toBeNull();
    expect((window as W).ttq).toBeUndefined();
  });

  it('loads nothing without an id, even with a yes', () => {
    saveConsent({ marketing: true });
    expect(loadTikTok('')).toBe(false);
    expect(ttScript()).toBeNull();
    expect((window as W).ttq).toBeUndefined();
  });

  it('with an id and a yes: the official events.js script and a page view', () => {
    saveConsent({ marketing: true });
    expect(loadTikTok(TT)).toBe(true);
    expect(tiktokLoaded()).toBe(true);
    const s = ttScript() as HTMLScriptElement | null;
    expect(s).not.toBeNull();
    expect(s!.src).toBe(`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${TT}&lib=ttq`);
    // Before events.js arrives, ttq is the standard queue: the page view waits in it.
    expect((window as unknown as { ttq: unknown[][] }).ttq).toContainEqual(['page']);
  });

  it('sends a page view per route change with ttq.page()', () => {
    saveConsent({ marketing: true });
    loadTikTok(TT);
    const page = vi.fn();
    (window as unknown as { ttq: { page: typeof page } }).ttq.page = page;
    pixelEvent('PageView');
    expect(page).toHaveBeenCalledTimes(1);
  });

  it('maps Purchase to CompletePayment with the value in EUR, and keeps the Meta name for Meta', () => {
    saveConsent({ marketing: true });
    loadPixels({ meta: '123', tiktok: TT });
    const track = vi.fn();
    const fbq = vi.fn();
    (window as unknown as { ttq: { track: typeof track } }).ttq.track = track;
    (window as unknown as { fbq: typeof fbq }).fbq = fbq;
    pixelEvent('Purchase', { value: 4.99, currency: 'EUR' });
    expect(track).toHaveBeenCalledWith('CompletePayment', { value: 4.99, currency: 'EUR' });
    expect(fbq).toHaveBeenCalledWith('track', 'Purchase', { value: 4.99, currency: 'EUR' });
  });

  it('passes the event id shared with the server (Conversions API) to both pixels, for deduplication', () => {
    saveConsent({ marketing: true });
    loadPixels({ meta: '123', tiktok: TT });
    const track = vi.fn();
    const fbq = vi.fn();
    (window as unknown as { ttq: { track: typeof track } }).ttq.track = track;
    (window as unknown as { fbq: typeof fbq }).fbq = fbq;
    pixelEvent('Lead', undefined, metaEventId.lead('t1'));
    expect(fbq).toHaveBeenCalledWith('track', 'Lead', {}, { eventID: 'lead-t1' });
    expect(track).toHaveBeenCalledWith('SubmitForm', {}, { event_id: 'lead-t1' });
    pixelEvent('Purchase', { value: 4.99, currency: 'EUR' }, metaEventId.purchase('cs_test_abc123'));
    expect(fbq).toHaveBeenCalledWith('track', 'Purchase', { value: 4.99, currency: 'EUR' }, { eventID: 'purchase-cs_test_abc123' });
    expect(metaEventId.registration('u1')).toBe('reg-u1');
  });

  it('reads the Stripe session id from the return address and Meta cookies only when present', () => {
    expect(checkoutSessionFromUrl('?pass=ok&cs=cs_live_a1B2c3D4')).toBe('cs_live_a1B2c3D4');
    expect(checkoutSessionFromUrl('?pass=ok&cs={CHECKOUT_SESSION_ID}')).toBeNull();
    expect(checkoutSessionFromUrl('?pass=ok')).toBeNull();
    expect(metaCookieHeader('lang=en; _fbp=fb.1.1700000000000.42; other=1')).toBe('fb.1.1700000000000.42|');
    expect(metaCookieHeader('_fbc=fb.1.1700000000000.AbC; _fbp=fb.1.1700000000000.42')).toBe('fb.1.1700000000000.42|fb.1.1700000000000.AbC');
    expect(metaCookieHeader('lang=en')).toBe('');
  });

  it('passes CompleteRegistration and InitiateCheckout to TikTok under the same names', () => {
    saveConsent({ marketing: true });
    loadTikTok(TT);
    const track = vi.fn();
    (window as unknown as { ttq: { track: typeof track } }).ttq.track = track;
    pixelEvent('CompleteRegistration');
    pixelEvent('InitiateCheckout');
    expect(track).toHaveBeenCalledWith('CompleteRegistration');
    expect(track).toHaveBeenCalledWith('InitiateCheckout');
  });

  it('loads only the pixel whose id is set', () => {
    saveConsent({ marketing: true });
    loadPixels({ meta: '', tiktok: TT });
    expect(ttScript()).not.toBeNull();
    expect(document.head.querySelector('script[src*="connect.facebook.net"]')).toBeNull();
    resetPixelForTest();
    document.head.innerHTML = '';
    delete (window as W).ttq;
    loadPixels({ meta: '123', tiktok: '' });
    expect(ttScript()).toBeNull();
    expect(loadPixel('123')).toBe(true);
  });

  it('sends nothing to TikTok before it is loaded', () => {
    const track = vi.fn();
    (window as unknown as { ttq: { track: typeof track; page: typeof track } }).ttq = { track, page: track };
    pixelEvent('Purchase', { value: 9, currency: 'EUR' });
    pixelEvent('PageView');
    expect(track).not.toHaveBeenCalled();
  });
});
