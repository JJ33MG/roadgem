// The discount popup (24 Dec, Jarne: "een pop-up dat als ze een tijdje, zoveel minuten op mijn website zitten, ze voor
// vandaag een ganse maand zoveel % korting krijgen"): 50% off the FIRST month of Plus (€4.50 instead of €9), an A/B test.
// The discount is decided here, never by the browser: the server signs a token when the popup is shown (expiry + a
// random nonce, nothing personal, HMAC with JWT_SECRET), and the Plus checkout applies Stripe coupon rg_plus_first50
// (50%, duration "once") only for a valid, unexpired token, on the monthly plan, for someone who never had Plus.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type Stripe from 'stripe';
import { jwtSecret } from './jwt';

export const OFFER_ID = 'popup50';
export const OFFER_COUPON_ID = 'rg_plus_first50';
/** A real 24 hours from the moment the popup is first shown; after it the offer is gone for that visitor. */
export const OFFER_MS = 24 * 3_600_000;

export const ARMS = ['popup', 'control'] as const;
export type Arm = (typeof ARMS)[number];
export const isArm = (v: unknown): v is Arm => typeof v === 'string' && (ARMS as readonly string[]).includes(v);

const key = (secret: string) => createHmac('sha256', secret).update('roamgem-offer-v1').digest();
const sign = (body: string, secret: string) => createHmac('sha256', key(secret)).update(body).digest('base64url');

export function issueOfferToken(now: Date, secret: string = jwtSecret()): { token: string; expiresAt: string } {
  const exp = now.getTime() + OFFER_MS;
  const body = Buffer.from(JSON.stringify({ o: OFFER_ID, exp, n: randomBytes(12).toString('base64url') })).toString('base64url');
  return { token: `${body}.${sign(body, secret)}`, expiresAt: new Date(exp).toISOString() };
}

/** The token's expiry when it is ours, unchanged and not yet expired; otherwise null. */
export function verifyOfferToken(token: unknown, now: Date, secret: string = jwtSecret()): { expiresAt: string } | null {
  if (typeof token !== 'string' || token.length > 400) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const want = Buffer.from(sign(parts[0], secret));
  const got = Buffer.from(parts[1]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) as { o?: unknown; exp?: unknown };
    if (p.o !== OFFER_ID || typeof p.exp !== 'number' || p.exp <= now.getTime()) return null;
    return { expiresAt: new Date(p.exp).toISOString() };
  } catch {
    return null;
  }
}

export type OfferCheck = { ok: true } | { ok: false; reason: 'none' | 'ended' | 'monthly_only' | 'first_month_only' };

/** Whether a Plus checkout gets the first-month discount. `none`: no token sent (the normal checkout). */
export function offerDiscount(i: { token: unknown; plan: 'monthly' | 'yearly'; hadPlusBefore: boolean; now: Date; secret?: string }): OfferCheck {
  if (i.token === undefined || i.token === null || i.token === '') return { ok: false, reason: 'none' };
  if (!verifyOfferToken(i.token, i.now, i.secret)) return { ok: false, reason: 'ended' };
  if (i.plan !== 'monthly') return { ok: false, reason: 'monthly_only' };
  if (i.hadPlusBefore) return { ok: false, reason: 'first_month_only' };
  return { ok: true };
}

type Req = { headers: Record<string, unknown>; body?: unknown };

/** The visitor's A/B arm (popup | control): the site sends it as x-rg-arm once it was assigned; beacons in the body. */
export function readArm(req: Req): Arm | null {
  const h = req.headers['x-rg-arm'];
  if (isArm(h)) return h;
  const b = (req.body as { arm?: unknown } | undefined)?.arm;
  return isArm(b) ? b : null;
}

/** A checkout's params with the visitor's arm in its metadata, so checkout_done (the webhook) knows it too. */
export function withOfferArm<T extends { metadata?: Stripe.MetadataParam }>(params: T, req: Req): T {
  const arm = readArm(req);
  return arm ? { ...params, metadata: { ...(params.metadata ?? {}), offerArm: arm } } : params;
}

/** Plus params with the popup discount: the coupon, and `offer: popup50` on the session and the subscription. */
export function withOfferCoupon(params: Stripe.Checkout.SessionCreateParams, couponId: string): Stripe.Checkout.SessionCreateParams {
  return {
    ...params,
    discounts: [{ coupon: couponId }],
    metadata: { ...(params.metadata ?? {}), offer: OFFER_ID },
    subscription_data: { ...(params.subscription_data ?? {}), metadata: { ...(params.subscription_data?.metadata ?? {}), offer: OFFER_ID } },
  };
}

type CouponApi = { coupons: Pick<Stripe['coupons'], 'retrieve' | 'create'> };
const isCode = (e: unknown, code: string) => (e as { code?: string })?.code === code;

/** Finds or creates coupon rg_plus_first50 (50% off, once). Refuses one with that id that gives anything else. */
export async function ensureOfferCoupon(stripe: CouponApi): Promise<string> {
  const check = (c: Stripe.Coupon) => {
    if (c.percent_off !== 50 || c.duration !== 'once' || c.valid === false) throw new Error(`Stripe coupon ${OFFER_COUPON_ID} is not 50% once`);
    return c.id;
  };
  try {
    return check(await stripe.coupons.retrieve(OFFER_COUPON_ID));
  } catch (e) {
    if (!isCode(e, 'resource_missing')) throw e;
  }
  try {
    const c = await stripe.coupons.create({ id: OFFER_COUPON_ID, percent_off: 50, duration: 'once', name: 'Plus: first month 50% off' });
    return c.id;
  } catch (e) {
    if (!isCode(e, 'resource_already_exists')) throw e;
    return check(await stripe.coupons.retrieve(OFFER_COUPON_ID));
  }
}
