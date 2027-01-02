import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/prisma', () => ({ prisma: {} }));
import { buildStats, statsRouter } from './stats';

function fakePrisma() {
  const since = (where: any) => Boolean(where?.createdAt?.gte);
  return {
    visit: { groupBy: vi.fn(async () => []), count: vi.fn(async () => 4) },
    purchase: { groupBy: vi.fn(async () => []) },
    user: { groupBy: vi.fn(async () => []), count: vi.fn(async ({ where }: any = {}) => (where?.subscriptionTier === 'premium' ? 2 : since(where) ? 5 : 40)), findMany: vi.fn(async () => [{ email: 'a@b.com', isTeam: false, subscriptionTier: 'free', createdAt: new Date('2026-11-18T10:00:00Z'), _count: { trips: 3 } }]) },
    trip: { groupBy: vi.fn(async () => []), count: vi.fn(async ({ where }: any = {}) => (since(where) ? 12 : 90)) },
    affiliateClick: {
      // 25 Dec: 3 checked clicks of visitors, 1 of our own, 2 older rows of unknown origin.
      findMany: vi.fn(async () => [
        ...['booking', 'booking', 'airbnb'].map((partner) => ({ partner, tripId: null, userId: null, internal: false, checked: true, createdAt: new Date() })),
        { partner: 'booking', tripId: null, userId: null, internal: true, checked: true, createdAt: new Date() },
        ...['booking', 'tiqets'].map((partner) => ({ partner, tripId: null, userId: null, internal: false, checked: false, createdAt: new Date() })),
      ]),
      findFirst: vi.fn(async () => ({ createdAt: new Date('2026-11-18T09:00:00Z') })),
    },
    post: { count: vi.fn(async ({ where }: any = {}) => (where?.status === 'pending' ? 3 : 8)) },
    placeGem: { count: vi.fn(async () => 1234) },
    gemSearch: { count: vi.fn(async () => 210) },
    funnelEvent: { groupBy: vi.fn(async (_a?: any) => [] as any[]), findFirst: vi.fn(async (_a?: any) => null as any) },
    plannerEvent: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    googleUsageDay: { groupBy: async () => [], findFirst: async () => null },
    claudeUsageDay: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
  };
}

describe('buildStats', () => {
  it('counts totals and the last 7 days from now', async () => {
    const p = fakePrisma();
    const now = new Date('2026-11-19T12:00:00Z');
    process.env.BOOKING_AFFILIATE_ID = '123';
    const s = await buildStats(p as any, now);
    delete process.env.BOOKING_AFFILIATE_ID;
    // The funnel (24 Dec) has its own test below.
    const { funnel: _funnel, ...rest } = s;
    expect(rest).toEqual({
      generatedAt: now.toISOString(),
      users: { total: 40, last7d: 5 },
      people: { counts: { team: 0, test: 0, real: 1 }, list: [{ email: 'a***@b.com', since: '2026-11-18', trips: 3, plus: false, kind: 'real' }] },
      trips: { total: 90, last7d: 12 },
      ownTraffic: { trips7d: 12, visits7d: 4, clicks7d: 1 },
      plus: 2,
      affiliateClicks: { last7d: 3, byPartner: { booking: 2, airbnb: 1 }, since: '2026-11-18T09:00:00.000Z', unclassified7d: 2, unclassifiedByPartner: { booking: 1, tiqets: 1 }, unclassifiedOnOwnTrips7d: 0, own7d: 1 },
      community: { pending: 3, approved: 8 },
      gems: { library: 1234, seedSearches: 210, seedBudget: 600 },
      setup: { mapsStatic: 'unknown', stripe: false, partners: ['booking', 'tiqets', 'klook', 'localrent', 'getrentacar', 'airalo'], adminEmails: false, metaCapi: false },
      health: { errors24h: 0, lastError: null },
      channels: { model: 'first-touch', last7d: {}, last30d: {}, lastTouch: { last7d: {}, last30d: {} }, campaigns30d: [] },
      google: { month: expect.any(String), since: null, costUsd: 0, kinds: [] },
      planner: expect.objectContaining({ creditExhausted: false, failed24h: 0, lastOkAt: null }),
    });
    expect(p.trip.count.mock.calls[1][0].where.createdAt.gte.toISOString()).toBe('2026-11-12T12:00:00.000Z');
  });

  it('counts only real visitors\' trips; our own (internal) trips and visits are given apart (22 Dec)', async () => {
    const p = fakePrisma();
    await buildStats(p as any, new Date('2026-12-22T12:00:00Z'));
    const tripWheres = p.trip.count.mock.calls.map((c: any) => c[0]?.where);
    expect(tripWheres[0]).toEqual({ internal: false });
    expect(tripWheres[1]).toMatchObject({ internal: false });
    expect(tripWheres[2]).toMatchObject({ internal: true });
    expect((p.visit.count.mock.calls[0] as any)[0].where).toMatchObject({ internal: true });
  });

  it('gives the funnel of real traffic for 7 and 30 days, own traffic apart (24 Dec)', async () => {
    const p = fakePrisma();
    p.funnelEvent.groupBy.mockImplementation((async ({ where }: any) =>
      where.createdAt.gte.toISOString() === '2026-12-17T12:00:00.000Z'
        ? [{ step: 'offer_open', product: 'trip_pass', source: 'instagram', medium: 'paid', internal: false, _count: { _all: 2 } }]
        : [
            { step: 'offer_open', product: 'trip_pass', source: 'instagram', medium: 'paid', internal: false, _count: { _all: 5 } },
            { step: 'checkout_start', product: 'trip_pass', source: null, medium: null, internal: true, _count: { _all: 3 } },
          ]) as any);
    p.funnelEvent.findFirst.mockResolvedValue({ createdAt: new Date('2026-12-24T10:00:00Z') } as any);
    const { funnel } = await buildStats(p as any, new Date('2026-12-24T12:00:00Z'));
    expect(funnel.since).toBe('2026-12-24T10:00:00.000Z');
    expect(funnel.last7d.steps.offer_open).toBe(2);
    expect(funnel.last30d.byChannel.paid.offer_open).toBe(5);
    expect(funnel.last30d.steps.checkout_start).toBe(0);
    expect(funnel.ownTraffic.last30d.checkout_start).toBe(3);
    expect(p.funnelEvent.findFirst.mock.calls[0][0]).toMatchObject({ where: { internal: false } });
  });

  it('reports Stripe as set up from the secret key alone (the prices are created by the app)', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    const s = await buildStats(fakePrisma() as any, new Date());
    delete process.env.STRIPE_SECRET_KEY;
    expect(s.setup.stripe).toBe(true);
  });

  it('reports the Meta Conversions API as set up only with both the pixel id and the token', async () => {
    process.env.META_PIXEL_ID = '123456789012345';
    expect((await buildStats(fakePrisma() as any, new Date())).setup.metaCapi).toBe(false);
    process.env.META_CAPI_TOKEN = 'EAAx';
    const s = await buildStats(fakePrisma() as any, new Date());
    delete process.env.META_PIXEL_ID;
    delete process.env.META_CAPI_TOKEN;
    expect(s.setup.metaCapi).toBe(true);
    expect(JSON.stringify(s)).not.toContain('EAAx');
  });
});

describe('GET /api/stats', () => {
  let url = '';
  let server: any;
  beforeEach(async () => {
    process.env.STATS_TOKEN = 's3cret-token-for-tests';
    const app = express();
    app.use('/api/stats', statsRouter(fakePrisma() as any));
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/stats`;
  });
  afterEach(() => server.close());

  it('refuses without the token', async () => {
    expect((await fetch(url)).status).toBe(401);
  });

  it('refuses a wrong token', async () => {
    expect((await fetch(url, { headers: { 'x-stats-token': 'nope' } })).status).toBe(401);
  });

  it('refuses everything when no token is configured', async () => {
    delete process.env.STATS_TOKEN;
    expect((await fetch(url, { headers: { 'x-stats-token': '' } })).status).toBe(401);
  });

  it('answers with the stats for the right token', async () => {
    const res = await fetch(url, { headers: { 'x-stats-token': 's3cret-token-for-tests' } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ users: { total: 40 }, plus: 2 });
  });
});
