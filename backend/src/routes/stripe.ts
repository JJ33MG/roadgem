import { langOf } from '../i18n/lang';
import { Router, Request, Response, NextFunction } from 'express';
import Stripe from 'stripe';
import { prisma } from '../utils/prisma';
import { optionalAuth, requireAuth, AuthRequest } from '../middleware/auth';
import { sendPurchaseMail } from '../utils/tripMail';
import { PLUS_PRICES, previewPlusForAll, applyStripeEvent, checkoutParams, planPricesFrom, plusPriceParams, yearlyOutdated, withAttribution } from '../utils/billing';
import { tellBrain } from '../utils/brain';
import { readAttribution } from '../utils/attribution';
import { checkoutStarted, withOwnMark } from '../utils/funnel';
import { ensureOfferCoupon, offerDiscount, withOfferArm, withOfferCoupon } from '../utils/offer';
import { capiInBackground, purchaseCapiInput, readMetaContext, withMetaCheckout } from '../utils/metaCapi';

const frontendUrl = () => process.env.FRONTEND_URL || 'http://localhost:5173';
const set = (v?: string) => (v && !/YOUR/.test(v) ? v : undefined);
const configured = () => ({ monthly: set(process.env.STRIPE_PRICE_ID), yearly: set(process.env.STRIPE_PRICE_ID_YEARLY) });

// The variables may hold price IDs (price_…) or the products (prod_…) that hold them: then the monthly and the
// yearly price are looked up once by their interval (27 Nov: Stripe shows product IDs more readily).
let resolved: { monthly?: string; yearly?: string } | null = null;
async function prices(stripe: Stripe): Promise<{ monthly?: string; yearly?: string }> {
  const c = configured();
  const ids = [c.monthly, c.yearly].filter((x): x is string => !!x);
  // Nothing configured (a fresh live account, 27 Nov): find or create RoamGem Plus by its lookup keys.
  if (!ids.length) {
    if (resolved?.monthly && resolved?.yearly) return resolved;
    resolved = await ensurePlusPrices(stripe);
    return resolved;
  }
  if (!ids.some((id) => id.startsWith('prod_'))) return c;
  if (resolved?.monthly && resolved?.yearly) return resolved;
  const found = await Promise.all(ids.filter((id) => id.startsWith('prod_')).map((product) => stripe.prices.list({ product, active: true, limit: 20 }).then((r) => r.data)));
  const fromProducts = planPricesFrom(found.flat());
  resolved = {
    monthly: c.monthly?.startsWith('price_') ? c.monthly : fromProducts.monthly,
    yearly: c.yearly?.startsWith('price_') ? c.yearly : fromProducts.yearly,
  };
  return resolved;
}

/** RoamGem Plus (€9 a month, €35 a year, VAT included, SaaS for consumers): found by lookup key, else created once. */
async function ensurePlusPrices(stripe: Stripe): Promise<{ monthly?: string; yearly?: string }> {
  const found = await stripe.prices.list({ lookup_keys: [PLUS_PRICES.monthly, PLUS_PRICES.yearly], active: true });
  const byKey = (k: string) => found.data.find((p) => p.lookup_key === k)?.id;
  let monthly = byKey(PLUS_PRICES.monthly);
  let yearly = byKey(PLUS_PRICES.yearly);
  // The yearly price changed (10 Dec): a new price takes the lookup key, the old one is closed for new buyers.
  const oldYearly = found.data.find((p) => p.lookup_key === PLUS_PRICES.yearly);
  if (oldYearly && yearlyOutdated(oldYearly)) {
    const product = typeof oldYearly.product === 'string' ? oldYearly.product : oldYearly.product.id;
    yearly = (await stripe.prices.create(plusPriceParams('yearly', product, true))).id;
    await stripe.prices.update(oldYearly.id, { active: false }).catch(() => undefined);
  }
  if (monthly && yearly) return { monthly, yearly };
  const product = await stripe.products.create({
    name: 'RoamGem Plus',
    description: 'Unlimited trips, every gem on your route, gem filters, the cheapest route without tolls and a PDF of your trip.',
    tax_code: 'txcd_10103000',
  });
  monthly ??= (await stripe.prices.create(plusPriceParams('monthly', product.id))).id;
  yearly ??= (await stripe.prices.create(plusPriceParams('yearly', product.id))).id;
  return { monthly, yearly };
}

const router = Router();

export function getStripe(): Stripe {
  // The preview gives everyone Plus: never take real money there (27 Nov: the live key sits on both services).
  if (previewPlusForAll()) throw new Error('STRIPE_SECRET_KEY is not configured');
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.startsWith('sk_test_YOUR')) {
    throw new Error('STRIPE_SECRET_KEY is not configured');
  }
  // Managed Payments (Stripe sells and handles VAT) needs API version 2025-03-31.basil or newer.
  return new Stripe(key, { apiVersion: '2025-03-31.basil' as Stripe.LatestApiVersion });
}

// POST /api/stripe/create-checkout-session  { plan: "monthly" | "yearly" }
router.post('/create-checkout-session', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const stripe = getStripe();
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (req.body?.consent !== true) return res.status(400).json({ error: 'Confirm the immediate start first.' });
    const plan = req.body?.plan === 'yearly' ? 'yearly' : 'monthly';
    // The discount popup (24 Dec): 50% off the first month only with the token the server signed when the popup was
    // shown (24 hours), monthly, for someone who never had a subscription. No token: the normal checkout, unchanged.
    const offer = offerDiscount({ token: req.body?.offer, plan, hadPlusBefore: !!user.stripeSubscriptionId, now: new Date() });
    if (!offer.ok && offer.reason === 'ended') return res.status(410).json({ error: 'This offer has ended.', code: 'offer_ended' });
    if (!offer.ok && offer.reason !== 'none') return res.status(409).json({ error: offer.reason === 'monthly_only' ? 'The offer is for the monthly plan.' : 'The offer is for a first month of Plus.', code: offer.reason });
    let params = withOfferArm(withOwnMark(withMetaCheckout(withAttribution(checkoutParams({ kind: 'plus', plan, frontendUrl: frontendUrl(), email: user.email, userId: user.id, lang: langOf(req.headers['x-lang']), waiverAt: new Date().toISOString() }, await prices(stripe)), readAttribution(req)), readMetaContext(req)), req), req);
    if (offer.ok) params = withOfferCoupon(params, await ensureOfferCoupon(stripe));
    const session = await stripe.checkout.sessions.create(params);
    void checkoutStarted(prisma, req, 'plus', true);
    res.json({ url: session.url, discount: offer.ok });
  } catch (err: any) {
    if (/not configured|No Stripe price/.test(err.message ?? '')) return res.status(503).json({ error: 'Payments are not open yet.' });
    next(err);
  }
});

// POST /api/stripe/trip-pass  { tripId }: one trip, everything Plus gives; no account needed.
router.post('/trip-pass', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const stripe = getStripe();
    if (req.body?.consent !== true) return res.status(400).json({ error: 'Confirm the immediate start first.' });
    const trip = await prisma.trip.findUnique({ where: { id: String(req.body?.tripId ?? '') } });
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const user = req.userId ? await prisma.user.findUnique({ where: { id: req.userId } }) : null;
    const session = await stripe.checkout.sessions.create(
      withOfferArm(withOwnMark(withMetaCheckout(withAttribution(checkoutParams({ kind: 'pass', tripId: trip.id, frontendUrl: frontendUrl(), email: user?.email, userId: user?.id, lang: langOf(req.headers['x-lang']), waiverAt: new Date().toISOString() }, configured()), readAttribution(req)), readMetaContext(req)), req), req),
    );
    void checkoutStarted(prisma, req, 'trip_pass', !!user);
    res.json({ url: session.url });
  } catch (err: any) {
    if (/not configured/.test(err.message ?? '')) return res.status(503).json({ error: 'Payments are not open yet.' });
    next(err);
  }
});

// POST /api/stripe/kids-book  { tripId, consent }: the Onderweg-boekje for one trip (15 Dec), €3.99; no account needed.
router.post('/kids-book', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const stripe = getStripe();
    if (req.body?.consent !== true) return res.status(400).json({ error: 'Confirm the immediate start first.' });
    const trip = await prisma.trip.findUnique({ where: { id: String(req.body?.tripId ?? '') } });
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const user = req.userId ? await prisma.user.findUnique({ where: { id: req.userId } }) : null;
    const session = await stripe.checkout.sessions.create(
      withOfferArm(withOwnMark(withMetaCheckout(withAttribution(checkoutParams({ kind: 'kids_book', tripId: trip.id, frontendUrl: frontendUrl(), email: user?.email, userId: user?.id, lang: langOf(req.headers['x-lang']), waiverAt: new Date().toISOString() }, configured()), readAttribution(req)), readMetaContext(req)), req), req),
    );
    void checkoutStarted(prisma, req, 'kids_book', !!user);
    res.json({ url: session.url });
  } catch (err: any) {
    if (/not configured/.test(err.message ?? '')) return res.status(503).json({ error: 'Payments are not open yet.' });
    next(err);
  }
});

// POST /api/stripe/webhook  — registered with express.raw() in server.ts
// Invoices, card and cancelling, in Stripe's own customer portal (30 Nov). The portal is switched on once in Stripe.
router.post('/portal', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.stripeSubscriptionId) return res.status(400).json({ error: 'No subscription' });
    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
    const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
    const session = await stripe.billingPortal.sessions.create({ customer, return_url: `${process.env.FRONTEND_URL ?? 'https://roamgem.com'}/dashboard` });
    res.json({ url: session.url });
  } catch (err) {
    next(err);
  }
});

router.post('/webhook', async (req: Request, res: Response) => {
  const sig = req.headers['stripe-signature'] as string;
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || secret.startsWith('whsec_YOUR')) return res.status(200).json({ received: true }); // not set up yet
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(req.body as Buffer, sig, secret);
  } catch {
    return res.status(400).send('Webhook signature verification failed');
  }
  let grant: Awaited<ReturnType<typeof applyStripeEvent>> = null;
  try {
    grant = await applyStripeEvent(prisma, event);
  } catch (err) {
    console.error('Webhook handler error:', err);
    return res.status(500).json({ error: 'Webhook failed' }); // Stripe retries
  }
  res.json({ received: true });
  // Meta Conversions API (22 Dec): the payment, with value and currency, only with the buyer's marketing yes.
  const purchase = purchaseCapiInput(event);
  if (purchase) capiInBackground(purchase);
  // One confirmation mail, only on the first grant; after the answer, so a slow or failed mail never fails the webhook.
  if (grant) {
    const sent = await sendPurchaseMail(grant);
    const id = (event.data.object as { id?: string }).id;
    if (sent && id) await prisma.purchase.updateMany({ where: { stripeSessionId: id }, data: { mailedAt: new Date() } }).catch(() => undefined);
  }
  // 29 Dec (Jarne wants to see every customer at once): the Brain reads the payments again right away. No personal data.
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') void tellBrain({ kind: 'payment', message: 'checkout' });
});

export default router;
