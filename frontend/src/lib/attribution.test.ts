import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATTRIBUTION_KEY, attributionHeader, captureAttribution, channelFromReferrer, readAttribution, sendVisit, touchFromPage } from './attribution';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const SITE = 'https://roamgem.com';

describe('referrer → channel', () => {
  it.each([
    ['https://www.google.com/', 'google', 'organic'],
    ['https://www.google.co.uk/', 'google', 'organic'],
    ['android-app://com.google.android.googlequicksearchbox/', 'google', 'organic'],
    ['https://www.bing.com/search?q=x', 'bing', 'organic'],
    ['https://duckduckgo.com/', 'duckduckgo', 'organic'],
    ['https://www.youtube.com/', 'youtube', 'social'],
    ['https://m.youtube.com/watch?v=1', 'youtube', 'social'],
    ['https://youtu.be/abc', 'youtube', 'social'],
    ['android-app://com.google.android.youtube/', 'youtube', 'social'],
    ['https://instagram.com/', 'instagram', 'social'],
    ['https://l.instagram.com/?u=x', 'instagram', 'social'],
    ['https://www.facebook.com/', 'facebook', 'social'],
    ['https://l.facebook.com/l.php?u=x', 'facebook', 'social'],
    ['https://m.facebook.com/', 'facebook', 'social'],
    ['https://lm.facebook.com/', 'facebook', 'social'],
    ['https://www.pinterest.com/', 'pinterest', 'social'],
    ['https://nl.pinterest.com/pin/1', 'pinterest', 'social'],
    ['https://pinterest.co.uk/', 'pinterest', 'social'],
    ['https://www.reddit.com/r/roadtrip/', 'reddit', 'social'],
    ['https://old.reddit.com/', 'reddit', 'social'],
    ['https://t.co/xyz', 'x', 'social'],
    ['https://x.com/someone', 'x', 'social'],
    ['https://www.tiktok.com/', 'tiktok', 'social'],
    ['https://chatgpt.com/', 'chatgpt', 'ai'],
    ['https://www.perplexity.ai/search', 'perplexity', 'ai'],
    ['https://mail.google.com/', 'email', 'email'],
  ])('%s → %s / %s', (ref, source, medium) => {
    expect(channelFromReferrer(ref, 'roamgem.com')).toMatchObject({ source, medium });
  });

  it('keeps only the host of another site, as a referral', () => {
    expect(channelFromReferrer('https://www.vanlifeblog.example/post/123?ref=me', 'roamgem.com')).toEqual({ source: 'referral', medium: 'referral', referrer: 'vanlifeblog.example' });
  });

  it('gives nothing for no referrer, our own site, payment or sign-in pages', () => {
    for (const ref of ['', 'not a url', 'https://roamgem.com/pricing', 'https://www.roamgem.com/', 'https://checkout.stripe.com/c/pay/x', 'https://accounts.google.com/']) {
      expect(channelFromReferrer(ref, 'roamgem.com')).toBeNull();
    }
  });
});

describe('the source of a page view', () => {
  it('takes utm first, cleaned and with aliases, plus the landing path without its query', () => {
    expect(touchFromPage(`${SITE}/road-trip/alps?utm_source=YT&utm_medium=Shorts&utm_campaign=Launch&utm_content=alps-01&email=a@b.com`, 'https://www.youtube.com/')).toEqual({
      source: 'youtube', medium: 'shorts', campaign: 'launch', content: 'alps-01', referrer: 'youtube.com', landing: '/road-trip/alps',
    });
    expect(touchFromPage(`${SITE}/?utm_source=coldmail&utm_medium=email&utm_campaign=launch`, '')).toEqual({ source: 'coldmail', medium: 'email', campaign: 'launch', landing: '/' });
  });

  it('then a Google Ads click id, then the referrer, then a Meta or TikTok click id', () => {
    expect(touchFromPage(`${SITE}/?gclid=abc`, 'https://www.google.com/')).toMatchObject({ source: 'google', medium: 'cpc' });
    expect(touchFromPage(`${SITE}/?fbclid=abc`, 'https://l.instagram.com/')).toMatchObject({ source: 'instagram', medium: 'social' });
    expect(touchFromPage(`${SITE}/?fbclid=abc`, '')).toMatchObject({ source: 'facebook', medium: 'social' });
    expect(touchFromPage(`${SITE}/?ttclid=abc`, '')).toMatchObject({ source: 'tiktok', medium: 'cpc' });
  });

  it('is nothing for direct and in-site visits', () => {
    expect(touchFromPage(`${SITE}/pricing`, '')).toBeNull();
    expect(touchFromPage(`${SITE}/pricing`, `${SITE}/`)).toBeNull();
  });
});

describe('first and last touch', () => {
  const t0 = new Date('2026-12-17T10:00:00Z');
  const later = (min: number) => new Date(t0.getTime() + min * 60_000);

  it('a first visit from YouTube sets both first and last, and counts as a first visit', () => {
    const s = memory();
    const c = captureAttribution(`${SITE}/?utm_source=youtube&utm_medium=shorts&utm_campaign=launch`, '', t0, s);
    expect(c.first).toBe(true);
    expect(c.visit).toMatchObject({ source: 'youtube', medium: 'shorts' });
    expect(c.attribution.first).toEqual(c.attribution.last);
    expect(readAttribution(s)).toEqual(c.attribution);
  });

  it('a first visit from nowhere is direct, with its landing page', () => {
    const c = captureAttribution(`${SITE}/road-trip/norway?x=1`, '', t0, memory());
    expect(c.attribution.first).toEqual({ source: 'direct', landing: '/road-trip/norway', at: t0.toISOString() });
    expect(c.visit?.source).toBe('direct');
  });

  it('a later return from Google moves last and keeps first; a direct return changes nothing', () => {
    const s = memory();
    captureAttribution(`${SITE}/?utm_source=instagram&utm_medium=social`, '', t0, s);
    const back = captureAttribution(`${SITE}/`, 'https://www.google.com/', later(60 * 24), s);
    expect(back).toMatchObject({ first: false, visit: { source: 'google' } });
    expect(back.attribution.first.source).toBe('instagram');
    expect(back.attribution.last.source).toBe('google');
    const direct = captureAttribution(`${SITE}/`, '', later(60 * 48), s);
    expect(direct.visit).toBeNull();
    expect(direct.attribution.last.source).toBe('google');
  });

  it('a reload or second tab from the same source within half an hour is no new visit', () => {
    const s = memory();
    const url = `${SITE}/?utm_source=reddit&utm_medium=social`;
    captureAttribution(url, '', t0, s);
    expect(captureAttribution(url, '', later(10), s).visit).toBeNull();
    expect(captureAttribution(url, '', later(35), s).visit).toBeNull(); // the window ran from the reload at +10
    expect(captureAttribution(url, '', later(80), s).visit).toMatchObject({ source: 'reddit' });
  });

  it('coming back from a Stripe payment is no new source', () => {
    const s = memory();
    captureAttribution(`${SITE}/?utm_source=pinterest&utm_medium=social`, '', t0, s);
    const c = captureAttribution(`${SITE}/trips/abc?pass=ok`, 'https://checkout.stripe.com/', later(5), s);
    expect(c.visit).toBeNull();
    expect(c.attribution.last.source).toBe('pinterest');
  });

  it('works when storage is blocked or holds junk', () => {
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(captureAttribution(`${SITE}/`, 'https://www.bing.com/', t0, blocked).attribution.first.source).toBe('bing');
    const junk = memory();
    junk.setItem(ATTRIBUTION_KEY, '{not json');
    expect(captureAttribution(`${SITE}/`, '', t0, junk).first).toBe(true);
    expect(captureAttribution(`${SITE}/`, '', t0, null).first).toBe(true);
  });
});

describe('sending it', () => {
  it('makes a header-safe value the server can decode', () => {
    const a = { first: { source: 'youtube', landing: '/ä' }, last: { source: 'google' } };
    const h = attributionHeader(a);
    expect(h).toMatch(/^[\x20-\x7e]+$/);
    expect(JSON.parse(decodeURIComponent(h))).toEqual(a);
    expect(attributionHeader(null)).toBe('');
  });

  it('beacons a new visit (and nothing for no new visit)', async () => {
    const beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    const c = captureAttribution(`${SITE}/?utm_source=facebook`, '', new Date(), memory());
    sendVisit(c, '/api');
    sendVisit({ ...c, visit: null }, '/api');
    expect(beacon).toHaveBeenCalledTimes(1);
    const [url, body] = beacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toBe('/api/track/visit');
    const text = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(body);
    });
    expect(JSON.parse(text)).toMatchObject({ first: true, touch: { source: 'facebook' } });
    expect(JSON.parse(text).internal).toBeUndefined();
  });

  it('marks the visit of our own scripts\' browser (22 Dec), in the body since a beacon has no header', async () => {
    const beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    sendVisit(captureAttribution(`${SITE}/plan?rg_internal=1`, '', new Date(), memory()), '/api', true);
    const body = (beacon.mock.calls[0] as unknown as [string, Blob])[1];
    const text = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(body);
    });
    expect(JSON.parse(text)).toMatchObject({ first: true, internal: true });
  });
});

describe('the source is kept for the page itself (27 Dec: stay_10s arrived without a source, trip_view with one)', () => {
  afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('still knows the source when the browser empties or blocks its storage while the page is open', async () => {
    vi.resetModules();
    localStorage.clear();
    Object.defineProperty(navigator, 'sendBeacon', { value: vi.fn(() => true), configurable: true });
    window.history.replaceState(null, '', '/trips/x?utm_source=instagram&utm_medium=paid');
    const fresh = await import('./attribution');
    expect(fresh.readAttribution()).toBeNull();
    fresh.startAttribution('/api');
    localStorage.clear();
    expect(fresh.readAttribution()?.first).toMatchObject({ source: 'instagram', medium: 'paid' });
    expect(decodeURIComponent(fresh.attributionHeader())).toContain('instagram');
    expect(fresh.readAttribution(memory())).toBeNull(); // a given store is read as it is
  });
});
