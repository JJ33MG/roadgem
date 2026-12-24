import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFunnelForTest, trackFunnel, whenSeen } from './funnel';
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
