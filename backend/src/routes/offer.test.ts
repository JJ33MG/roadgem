// The discount popup (24 Dec): POST /api/offer/popup records the popup's moment per A/B arm and, for the popup arm,
// gives the signed 24-hour token; the Plus checkout applies coupon rg_plus_first50 only with a valid token.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  create: vi.fn(async (_p: any) => ({ url: 'https://checkout.stripe.com/c/x' })),
  coupons: { retrieve: vi.fn(async () => ({ id: 'rg_plus_first50', percent_off: 50, duration: 'once', valid: true })), create: vi.fn() },
  prices: { list: vi.fn(async () => ({ data: [{ id: 'price_m', lookup_key: 'roamgem_plus_monthly' }, { id: 'price_y', lookup_key: 'roamgem_plus_yearly', unit_amount: 3500 }] })) },
  db: {
    user: { findUnique: vi.fn(async (): Promise<any> => ({ id: 'u1', email: 'a@b.c', subscriptionTier: 'free', subscriptionExpires: null, stripeSubscriptionId: null })) },
    trip: { findUnique: vi.fn() },
    funnelEvent: { create: vi.fn(async (_a: unknown) => ({})) },
  },
}));
vi.mock('stripe', () => ({ default: class { checkout = { sessions: { create: h.create } }; coupons = h.coupons; prices = h.prices; } }));
vi.mock('../utils/prisma', () => ({ prisma: h.db }));
import offerRouter from './offer';
import stripeRouter from './stripe';
import { signToken } from '../utils/jwt';
import { issueOfferToken, OFFER_MS } from '../utils/offer';

describe('discount popup', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  const env = { ...process.env };
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy_for_tests';
    process.env.STRIPE_PRICE_ID = 'price_m';
    const app = express();
    app.use(express.json());
    app.use('/api/offer', offerRouter);
    app.use('/api/stripe', stripeRouter);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterEach(() => {
    server.close();
    process.env = { ...env };
  });
  const auth = { authorization: `Bearer ${signToken({ userId: 'u1' })}` };
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (iPhone)', ...headers }, body: JSON.stringify(body) });
  const events = () => h.db.funnelEvent.create.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);
  const settle = () => new Promise((r) => setTimeout(r, 20));

  describe('POST /api/offer/popup', () => {
    it('gives the popup arm a signed 24-hour token and records offer_popup_seen with the arm, nothing personal', async () => {
      const r = await post('/offer/popup', { arm: 'popup', signedIn: false, email: 'x@y.z', attribution: { first: { source: 'instagram', medium: 'paid' } } });
      expect(r.status).toBe(200);
      const j = (await r.json()) as { token: string; expiresAt: string };
      expect(typeof j.token).toBe('string');
      expect(new Date(j.expiresAt).getTime() - Date.now()).toBeGreaterThan(OFFER_MS - 60_000);
      expect(events()).toEqual([{ step: 'offer_popup_seen', product: 'plus', signedIn: false, source: 'instagram', medium: 'paid', campaign: null, internal: false, arm: 'popup' }]);
    });

    it('records the control arm without a token (that visitor sees nothing)', async () => {
      const r = await post('/offer/popup', { arm: 'control' });
      expect(r.status).toBe(204);
      expect(events()).toEqual([expect.objectContaining({ step: 'offer_popup_seen', arm: 'control' })]);
    });

    it('refuses an unknown arm, ignores bots, keeps our own traffic apart', async () => {
      expect((await post('/offer/popup', { arm: 'vip' })).status).toBe(400);
      expect((await post('/offer/popup', { arm: 'popup' }, { 'user-agent': 'Googlebot/2.1' })).status).toBe(204);
      expect(events()).toEqual([]);
      await post('/offer/popup', { arm: 'popup' }, { 'x-rg-internal': '1' });
      expect(events()[0]).toMatchObject({ internal: true });
    });

    it('never offers it to someone who has Plus', async () => {
      h.db.user.findUnique.mockResolvedValueOnce({ id: 'u1', subscriptionTier: 'premium', subscriptionExpires: null });
      const r = await post('/offer/popup', { arm: 'popup' }, auth);
      expect(r.status).toBe(409);
      expect(events()).toEqual([]);
    });
  });

  describe('the Plus checkout', () => {
    it('applies coupon rg_plus_first50 with a valid token on the monthly plan, marked offer popup50', async () => {
      const { token } = issueOfferToken(new Date());
      const r = await post('/stripe/create-checkout-session', { plan: 'monthly', consent: true, offer: token }, { ...auth, 'x-rg-arm': 'popup' });
      expect(r.status).toBe(200);
      const p = h.create.mock.calls[0][0];
      expect(p.discounts).toEqual([{ coupon: 'rg_plus_first50' }]);
      expect(p.metadata).toMatchObject({ type: 'plus', offer: 'popup50', offerArm: 'popup' });
      expect(p.subscription_data.metadata).toMatchObject({ offer: 'popup50' });
      await settle();
      expect(events()).toEqual([expect.objectContaining({ step: 'checkout_start', product: 'plus', arm: 'popup' })]);
    });

    it('is the normal €9 checkout without a token (the existing flow is unchanged), with the control arm in metadata', async () => {
      const r = await post('/stripe/create-checkout-session', { plan: 'monthly', consent: true }, { ...auth, 'x-rg-arm': 'control' });
      expect(r.status).toBe(200);
      const p = h.create.mock.calls[0][0];
      expect(p.discounts).toBeUndefined();
      expect(p.metadata.offer).toBeUndefined();
      expect(p.metadata.offerArm).toBe('control');
      expect(h.coupons.retrieve).not.toHaveBeenCalled();
    });

    it('refuses an expired or forged token with a clear answer and creates no session', async () => {
      const old = issueOfferToken(new Date(Date.now() - OFFER_MS - 1000)).token;
      const r = await post('/stripe/create-checkout-session', { plan: 'monthly', consent: true, offer: old }, auth);
      expect(r.status).toBe(410);
      expect(await r.json()).toMatchObject({ code: 'offer_ended' });
      const forged = await post('/stripe/create-checkout-session', { plan: 'monthly', consent: true, offer: 'eyJvIjoicG9wdXA1MCJ9.abc' }, auth);
      expect(forged.status).toBe(410);
      expect(h.create).not.toHaveBeenCalled();
    });

    it('is for the monthly plan and a first month only', async () => {
      const { token } = issueOfferToken(new Date());
      expect((await post('/stripe/create-checkout-session', { plan: 'yearly', consent: true, offer: token }, auth)).status).toBe(409);
      h.db.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'a@b.c', subscriptionTier: 'free', stripeSubscriptionId: 'sub_old' });
      const r = await post('/stripe/create-checkout-session', { plan: 'monthly', consent: true, offer: token }, auth);
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ code: 'first_month_only' });
      expect(h.create).not.toHaveBeenCalled();
    });
  });
});
