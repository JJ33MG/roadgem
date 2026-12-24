// checkout_start (24 Dec): each Stripe route records the step after its session was created, and marks our own
// checkouts in the metadata so their payment never counts as a customer's.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  create: vi.fn(async (_p: any) => ({ url: 'https://checkout.stripe.com/c/x' })),
  db: {
    trip: { findUnique: vi.fn(async () => ({ id: 't1' })) },
    user: { findUnique: vi.fn(async () => null) },
    gift: { create: vi.fn(async () => ({ id: 'g1', code: 'ABCD-EFGH' })) },
    funnelEvent: { create: vi.fn(async (_a: unknown) => ({})) },
  },
}));
vi.mock('stripe', () => ({ default: class { checkout = { sessions: { create: h.create } }; } }));
vi.mock('../utils/prisma', () => ({ prisma: h.db }));
import stripeRouter from './stripe';
import giftsRouter from './gifts';

describe('checkout_start', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  const key = process.env.STRIPE_SECRET_KEY;
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy_for_tests';
    const app = express();
    app.use(express.json());
    app.use('/api/stripe', stripeRouter);
    app.use('/api/gifts', giftsRouter);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterEach(() => {
    server.close();
    if (key) process.env.STRIPE_SECRET_KEY = key;
    else delete process.env.STRIPE_SECRET_KEY;
  });
  const src = encodeURIComponent(JSON.stringify({ first: { source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan' } }));
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (iPhone)', 'x-rg-src': src, ...headers }, body: JSON.stringify(body) });
  const events = () => h.db.funnelEvent.create.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);
  const settle = () => new Promise((r) => setTimeout(r, 20));

  it('records the Trip pass checkout with its channel, signed out, and no id', async () => {
    const r = await post('/stripe/trip-pass', { tripId: 't1', consent: true });
    expect(r.status).toBe(200);
    await settle();
    expect(events()).toEqual([{ step: 'checkout_start', product: 'trip_pass', signedIn: false, source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan', internal: false }]);
    expect(h.create.mock.calls[0][0].metadata.rgInternal).toBeUndefined();
  });

  it('records the activity book and the gift', async () => {
    await post('/stripe/kids-book', { tripId: 't1', consent: true });
    await post('/gifts/checkout', { kind: 'trip_pass' });
    await settle();
    expect(events().map((e) => e.product)).toEqual(['kids_book', 'gift']);
  });

  it('marks our own checkout as internal, in the funnel and in the Stripe metadata', async () => {
    await post('/stripe/trip-pass', { tripId: 't1', consent: true }, { 'x-rg-internal': '1' });
    await settle();
    expect(events()[0]).toMatchObject({ step: 'checkout_start', internal: true });
    expect(h.create.mock.calls[0][0].metadata.rgInternal).toBe('1');
  });

  it('records nothing when no session was created (no consent)', async () => {
    expect((await post('/stripe/trip-pass', { tripId: 't1' })).status).toBe(400);
    await settle();
    expect(events()).toEqual([]);
  });
});
