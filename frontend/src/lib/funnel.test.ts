import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ignoreOwnScroll, resetFunnelForTest, trackEngagement, trackFunnel, whenSeen } from './funnel';
import { ATTRIBUTION_KEY } from './attribution';
import { INTERNAL_KEY } from './internal';

const read = (b: Blob) =>
  new Promise<Record<string, unknown>>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(JSON.parse(String(r.result)));
    r.readAsText(b);
  });

describe('funnel beacon (24 Dec)', () => {
  let beacon: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear();
    resetFunnelForTest();
    beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
  });

  it('sends the step, product, signed-in flag and source, and no id', async () => {
    localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify({ first: { source: 'instagram', medium: 'paid' }, last: { source: 'instagram', medium: 'paid' } }));
    trackFunnel('paywall_seen', 'trip_pass', 'trip123');
    const [url, body] = beacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toMatch(/\/track\/funnel$/);
    const json = await read(body);
    expect(json).toEqual({ step: 'paywall_seen', product: 'trip_pass', signedIn: false, attribution: { first: { source: 'instagram', medium: 'paid' }, last: { source: 'instagram', medium: 'paid' } } });
    expect(JSON.stringify(json)).not.toContain('trip123');
  });

  it('sends each step once per page view, and marks our own browser', async () => {
    localStorage.setItem(INTERNAL_KEY, '1');
    trackFunnel('offer_open', 'plus');
    trackFunnel('offer_open', 'plus');
    trackFunnel('offer_open', 'gift');
    expect(beacon).toHaveBeenCalledTimes(2);
    expect(await read((beacon.mock.calls[0] as unknown as [string, Blob])[1])).toMatchObject({ internal: true });
  });

  it('never throws without a beacon', () => {
    Object.defineProperty(navigator, 'sendBeacon', { value: undefined, configurable: true });
    expect(() => trackFunnel('offer_open', 'kids_book')).not.toThrow();
  });

  it('calls back once when the element comes into view', () => {
    let cb: ((e: { isIntersecting: boolean }[]) => void) | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { constructor(f: typeof cb) { cb = f; } observe() {} disconnect = disconnect; });
    const seen = vi.fn();
    whenSeen(document.createElement('div'), seen);
    cb!([{ isIntersecting: false }]);
    expect(seen).not.toHaveBeenCalled();
    cb!([{ isIntersecting: true }]);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

// 25 Dec: ~150 ad visits a day land on a trip page and nobody buys. Did they leave at once or read?
describe('engagement on the trip page (25 Dec)', () => {
  let beacon: ReturnType<typeof vi.fn>;
  let visibility: DocumentVisibilityState;
  const steps = () => Promise.all(beacon.mock.calls.map(async (c) => (await read((c as unknown as [string, Blob])[1])).step));
  const page = (scrollY: number, innerHeight: number, scrollHeight: number) => {
    Object.defineProperty(window, 'scrollY', { value: scrollY, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: innerHeight, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: scrollHeight, configurable: true });
  };
  beforeEach(() => {
    // Only the interval is faked: jsdom's FileReader (reading the beacon bodies) needs the real timers.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    localStorage.clear();
    resetFunnelForTest();
    beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', { get: () => visibility, configurable: true });
    page(0, 800, 6000);
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (document as { visibilityState?: unknown }).visibilityState;
  });

  it('counts the view at once, as product trip_pass, without the trip id', async () => {
    const stop = trackEngagement('trip123');
    expect(beacon).toHaveBeenCalledTimes(1);
    const json = await read((beacon.mock.calls[0] as unknown as [string, Blob])[1]);
    expect(json).toEqual({ step: 'trip_view', product: 'trip_pass', signedIn: false });
    stop();
  });

  it('counts 10 and 30 seconds on the page, each once', async () => {
    const stop = trackEngagement('t1');
    vi.advanceTimersByTime(9_000);
    expect(await steps()).toEqual(['trip_view']);
    vi.advanceTimersByTime(1_000);
    expect(await steps()).toEqual(['trip_view', 'stay_10s']);
    vi.advanceTimersByTime(19_000);
    expect(beacon).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1_000);
    expect(await steps()).toEqual(['trip_view', 'stay_10s', 'stay_30s']);
    vi.advanceTimersByTime(120_000);
    expect(beacon).toHaveBeenCalledTimes(3);
    stop();
  });

  it('counts only the time the tab is in view', async () => {
    const stop = trackEngagement('t1');
    vi.advanceTimersByTime(6_000);
    visibility = 'hidden';
    vi.advanceTimersByTime(60_000);
    expect(await steps()).toEqual(['trip_view']);
    visibility = 'visible';
    vi.advanceTimersByTime(3_000);
    expect(beacon).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(await steps()).toEqual(['trip_view', 'stay_10s']);
    stop();
  });

  it('counts scroll_half once, when the bottom of the screen passes half of the page after a scroll', async () => {
    const stop = trackEngagement('t1');
    window.dispatchEvent(new Event('scroll'));
    expect(beacon).toHaveBeenCalledTimes(1); // not scrolled yet
    page(2_199, 800, 6000);
    window.dispatchEvent(new Event('scroll'));
    expect(beacon).toHaveBeenCalledTimes(1); // bottom at 2,999 of 6,000
    page(2_200, 800, 6000);
    window.dispatchEvent(new Event('scroll'));
    expect(await steps()).toEqual(['trip_view', 'scroll_half']);
    page(5_000, 800, 6000);
    window.dispatchEvent(new Event('scroll'));
    expect(beacon).toHaveBeenCalledTimes(2);
    stop();
  });

  it('a short page that fits the screen is no scroll: nothing without scrolling', () => {
    page(0, 800, 900);
    const stop = trackEngagement('t1');
    vi.advanceTimersByTime(5_000);
    window.dispatchEvent(new Event('scroll'));
    expect(beacon).toHaveBeenCalledTimes(1);
    stop();
  });

  it('stops counting when the page is left', () => {
    const stop = trackEngagement('t1');
    stop();
    vi.advanceTimersByTime(60_000);
    page(4_000, 800, 6000);
    window.dispatchEvent(new Event('scroll'));
    expect(beacon).toHaveBeenCalledTimes(1);
  });

  it('counts each step once per page view, also when the page mounts again; another trip counts again', () => {
    trackEngagement('t1')();
    const stop = trackEngagement('t1');
    vi.advanceTimersByTime(10_000);
    expect(beacon).toHaveBeenCalledTimes(2);
    stop();
    trackEngagement('t2')();
    expect(beacon).toHaveBeenCalledTimes(3);
  });

  it('marks our own browser on every step', async () => {
    localStorage.setItem(INTERNAL_KEY, '1');
    const stop = trackEngagement('t1');
    vi.advanceTimersByTime(30_000);
    for (const c of beacon.mock.calls) expect(await read((c as unknown as [string, Blob])[1])).toMatchObject({ internal: true });
    expect(beacon).toHaveBeenCalledTimes(3);
    stop();
  });
});

describe('a scroll by our own button (26 Dec)', () => {
  it('is no scroll_half; the visitor\'s own scroll after it is', async () => {
    resetFunnelForTest();
    const beacon = vi.fn((..._a: unknown[]) => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 3000, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 1600, configurable: true, writable: true });
    const stop = trackEngagement('t1');
    ignoreOwnScroll();
    window.dispatchEvent(new Event('scroll'));
    const steps = async () => (await Promise.all(beacon.mock.calls.map((c) => read(c[1] as Blob)))).map((b) => b.step);
    expect(await steps()).toEqual(['trip_view']);
    window.dispatchEvent(new Event('touchmove'));
    window.dispatchEvent(new Event('scroll'));
    expect(await steps()).toEqual(['trip_view', 'scroll_half']);
    stop();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
  });
});
