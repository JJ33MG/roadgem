// The funnel beacon (24 Dec): paywall_seen and offer_open from the browser, with no IP, user or id.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ funnelEvent: { create: vi.fn(async (_a: unknown) => ({})) }, visit: { create: vi.fn() }, affiliateClick: { create: vi.fn() } }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
import trackRouter from './track';

describe('POST /api/track/funnel', () => {
  let url = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    const app = express();
    app.use(express.json());
    app.use('/api/track', trackRouter);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/track/funnel`;
  });
  afterEach(() => server.close());
  const post = (body: unknown, ua = 'Mozilla/5.0 (iPhone)', headers: Record<string, string> = {}) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': ua, ...headers }, body: JSON.stringify(body) });
  const stored = () => db.funnelEvent.create.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);

  it('stores the step with the first-touch source and nothing that identifies the visitor', async () => {
    const r = await post({ step: 'paywall_seen', product: 'trip_pass', signedIn: false, userId: 'u1', email: 'a@b.c', attribution: { first: { source: 'Instagram', medium: 'paid', campaign: 'roamgem-test-jan' } } });
    expect(r.status).toBe(204);
    expect(stored()).toEqual([{ step: 'paywall_seen', product: 'trip_pass', signedIn: false, source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan', internal: false }]);
  });

  it('takes the source from the x-rg-src header too, and signedIn only when it is true', async () => {
    const src = encodeURIComponent(JSON.stringify({ first: { source: 'youtube', medium: 'shorts' } }));
    await post({ step: 'offer_open', product: 'plus', signedIn: 'yes' }, undefined, { 'x-rg-src': src });
    expect(stored()[0]).toMatchObject({ step: 'offer_open', product: 'plus', signedIn: false, source: 'youtube', medium: 'shorts' });
  });

  it('refuses the checkout steps (only the server records those) and unknown products', async () => {
    expect((await post({ step: 'checkout_start', product: 'plus' })).status).toBe(400);
    expect((await post({ step: 'checkout_done', product: 'plus' })).status).toBe(400);
    expect((await post({ step: 'offer_open', product: 'car' })).status).toBe(400);
    expect(db.funnelEvent.create).not.toHaveBeenCalled();
  });

  it('ignores bots and headless browsers, and keeps our own sessions apart', async () => {
    await post({ step: 'offer_open', product: 'gift' }, 'Googlebot/2.1');
    await post({ step: 'offer_open', product: 'gift' }, 'Mozilla/5.0 HeadlessChrome/131.0 Safari/537.36');
    expect(db.funnelEvent.create).not.toHaveBeenCalled();
    await post({ step: 'offer_open', product: 'gift', internal: true });
    await post({ step: 'offer_open', product: 'gift' }, 'curl/8.5.0');
    await post({ step: 'offer_open', product: 'gift' });
    expect(stored().map((d) => d.internal)).toEqual([true, true, false]);
  });

  it('still answers when the count cannot be written', async () => {
    db.funnelEvent.create.mockRejectedValueOnce(new Error('db down'));
    expect((await post({ step: 'offer_open', product: 'kids_book' })).status).toBe(204);
  });

  it('stores the engagement steps of a trip page (25 Dec), with the same rules: no id, bots out, own sessions apart', async () => {
    for (const step of ['trip_view', 'stay_10s', 'stay_30s', 'scroll_half']) {
      expect((await post({ step, product: 'trip_pass', signedIn: false, tripId: 't1', attribution: { first: { source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan' } } })).status).toBe(204);
    }
    expect(stored()).toEqual(['trip_view', 'stay_10s', 'stay_30s', 'scroll_half'].map((step) => ({ step, product: 'trip_pass', signedIn: false, source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan', internal: false })));
    db.funnelEvent.create.mockClear();
    await post({ step: 'trip_view', product: 'trip_pass' }, 'Googlebot/2.1');
    await post({ step: 'stay_10s', product: 'trip_pass' }, 'Mozilla/5.0 HeadlessChrome/131.0 Safari/537.36');
    expect(db.funnelEvent.create).not.toHaveBeenCalled();
    await post({ step: 'trip_view', product: 'trip_pass', internal: true });
    await post({ step: 'scroll_half', product: 'trip_pass' }, 'curl/8.5.0');
    await post({ step: 'stay_30s', product: 'trip_pass' }, undefined, { 'x-rg-internal': '1' });
    expect(stored().map((d) => d.internal)).toEqual([true, true, true]);
  });

  it('takes the engagement steps only for a trip page (product trip_pass)', async () => {
    expect((await post({ step: 'trip_view', product: 'plus' })).status).toBe(400);
    expect((await post({ step: 'stay_30s', product: 'gift' })).status).toBe(400);
    expect(db.funnelEvent.create).not.toHaveBeenCalled();
  });

  it('takes the main button of an ad\'s first screen (26 Dec), for the trip page only', async () => {
    expect((await post({ step: 'ad_days_tap', product: 'trip_pass' })).status).toBe(204);
    expect((await post({ step: 'ad_days_tap', product: 'plus' })).status).toBe(400);
    expect(stored().map((d) => d.step)).toEqual(['ad_days_tap']);
  });
});
