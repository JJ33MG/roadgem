// The discount popup (24 Dec): 50% off the first month of Plus, only with a token the server signed when the popup
// was shown, valid 24 hours, monthly plan only, never for someone who had Plus before.
import { describe, expect, it, vi } from 'vitest';
import { OFFER_COUPON_ID, OFFER_ID, OFFER_MS, ensureOfferCoupon, issueOfferToken, offerDiscount, readArm, verifyOfferToken, withOfferArm } from './offer';

const SECRET = 'a-test-secret-that-is-long-enough-1234';
const now = new Date('2026-12-24T12:00:00Z');

describe('offer token', () => {
  it('is valid for 24 hours from when the popup was shown, and carries nothing personal', () => {
    const { token, expiresAt } = issueOfferToken(now, SECRET);
    expect(expiresAt).toBe(new Date(now.getTime() + OFFER_MS).toISOString());
    expect(OFFER_MS).toBe(24 * 3_600_000);
    const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString());
    expect(Object.keys(payload).sort()).toEqual(['exp', 'n', 'o']);
    expect(payload.o).toBe(OFFER_ID);
    expect(verifyOfferToken(token, new Date(now.getTime() + OFFER_MS - 1000), SECRET)).toEqual({ expiresAt });
  });

  it('gives a different nonce every time', () => {
    expect(issueOfferToken(now, SECRET).token).not.toBe(issueOfferToken(now, SECRET).token);
  });

  it('is refused after its expiry, with another secret, or when changed by the client', () => {
    const { token } = issueOfferToken(now, SECRET);
    expect(verifyOfferToken(token, new Date(now.getTime() + OFFER_MS + 1), SECRET)).toBeNull();
    expect(verifyOfferToken(token, now, 'another-secret-another-secret-123')).toBeNull();
    const [, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ o: OFFER_ID, exp: now.getTime() + 365 * 86_400_000, n: 'x' })).toString('base64url');
    expect(verifyOfferToken(`${forged}.${sig}`, now, SECRET)).toBeNull();
    for (const bad of ['', 'abc', 'a.b.c', null, undefined, 42, `${token}x`]) expect(verifyOfferToken(bad as unknown, now, SECRET)).toBeNull();
  });
});

describe('offerDiscount', () => {
  const { token } = issueOfferToken(now, SECRET);
  const ok = { token, plan: 'monthly' as const, hadPlusBefore: false, now, secret: SECRET };

  it('applies on the monthly plan with a valid token', () => {
    expect(offerDiscount(ok)).toEqual({ ok: true });
  });
  it('is nothing without a token (the normal checkout)', () => {
    expect(offerDiscount({ ...ok, token: undefined })).toEqual({ ok: false, reason: 'none' });
  });
  it('ends with the 24 hours', () => {
    expect(offerDiscount({ ...ok, now: new Date(now.getTime() + OFFER_MS + 1) })).toEqual({ ok: false, reason: 'ended' });
  });
  it('is for the monthly plan only, and only a first month', () => {
    expect(offerDiscount({ ...ok, plan: 'yearly' })).toEqual({ ok: false, reason: 'monthly_only' });
    expect(offerDiscount({ ...ok, hadPlusBefore: true })).toEqual({ ok: false, reason: 'first_month_only' });
  });
});

describe('arm', () => {
  it('reads popup or control from the header or the body, nothing else', () => {
    expect(readArm({ headers: { 'x-rg-arm': 'popup' } })).toBe('popup');
    expect(readArm({ headers: {}, body: { arm: 'control' } })).toBe('control');
    expect(readArm({ headers: { 'x-rg-arm': 'admin' } })).toBeNull();
    expect(readArm({ headers: {} })).toBeNull();
  });
  it('puts the arm in the Stripe metadata only when there is one', () => {
    const p = { metadata: { type: 'plus' } };
    expect(withOfferArm(p, { headers: {} })).toBe(p);
    expect(withOfferArm(p, { headers: { 'x-rg-arm': 'control' } }).metadata).toEqual({ type: 'plus', offerArm: 'control' });
  });
});

describe('ensureOfferCoupon', () => {
  it('uses the coupon when it exists', async () => {
    const stripe = { coupons: { retrieve: vi.fn(async () => ({ id: OFFER_COUPON_ID, percent_off: 50, duration: 'once', valid: true })), create: vi.fn() } };
    expect(await ensureOfferCoupon(stripe as any)).toBe(OFFER_COUPON_ID);
    expect(stripe.coupons.create).not.toHaveBeenCalled();
  });
  it('creates it once with a fixed id: 50% off, once', async () => {
    const missing = Object.assign(new Error('No such coupon'), { code: 'resource_missing', statusCode: 404 });
    const stripe = { coupons: { retrieve: vi.fn(async () => { throw missing; }), create: vi.fn(async (p: any) => ({ id: p.id })) } };
    expect(await ensureOfferCoupon(stripe as any)).toBe(OFFER_COUPON_ID);
    expect(stripe.coupons.create).toHaveBeenCalledWith(expect.objectContaining({ id: OFFER_COUPON_ID, percent_off: 50, duration: 'once' }));
  });
  it('survives a race: another request created it first', async () => {
    const missing = Object.assign(new Error('No such coupon'), { code: 'resource_missing', statusCode: 404 });
    const exists = Object.assign(new Error('Coupon already exists'), { code: 'resource_already_exists', statusCode: 400 });
    const retrieve = vi.fn().mockRejectedValueOnce(missing).mockResolvedValueOnce({ id: OFFER_COUPON_ID, percent_off: 50, duration: 'once', valid: true });
    const stripe = { coupons: { retrieve, create: vi.fn(async () => { throw exists; }) } };
    expect(await ensureOfferCoupon(stripe as any)).toBe(OFFER_COUPON_ID);
  });
  it('refuses a coupon with that id that is not 50% once (never a wrong discount)', async () => {
    const stripe = { coupons: { retrieve: vi.fn(async () => ({ id: OFFER_COUPON_ID, percent_off: 100, duration: 'forever', valid: true })), create: vi.fn() } };
    await expect(ensureOfferCoupon(stripe as any)).rejects.toThrow(/coupon/);
  });
});
