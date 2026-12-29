import type { Lang } from '../i18n/lang';
// Plus (monthly or yearly subscription) and the Trip pass (one-off, one trip): checkout sessions,
// who has what, and what Stripe's events change. Stripe itself only runs once the keys are set.
import type Stripe from 'stripe';
import type { PrismaClient } from '@prisma/client';
import { isLang } from '../i18n/lang';
import { validEmail, type Grant } from './tripMail';
import { attributionFromMetadata, attributionMetadata, type Attribution } from './attribution';
import { checkoutDoneEvent, recordFunnel } from './funnel';

export const TRIP_PASS_CENTS = 499;
/** The Onderweg-boekje, VAT included (15 Dec). Free with Plus. */
export const KIDS_BOOK_CENTS = 399;
/** A renewal can arrive a little late: Plus stays on for a few days after the paid period. */
const GRACE_DAYS = 3;

/** Plus while the paid period runs, plus bonus days from invites (kept apart so a renewal does not wipe them). */
/** Only on the preview (Railway variable on routify-preview, never on the live site): everyone has Plus. */
export const previewPlusForAll = () => process.env.PREVIEW_PLUS_FOR_ALL === 'true';

export function hasPlus(user: { subscriptionTier: string; subscriptionExpires: Date | null; plusBonusDays?: number | null } | null, now = new Date()): boolean {
  if (previewPlusForAll()) return true;
  if (!user || user.subscriptionTier !== 'premium') return false;
  if (!user.subscriptionExpires) return true; // set by hand (testing): no end date
  const bonus = (user.plusBonusDays ?? 0) * 86_400_000;
  return user.subscriptionExpires.getTime() + bonus + GRACE_DAYS * 86_400_000 > now.getTime();
}

/** A Trip pass opens everything Plus gives for that one trip, to whoever opens it. */
export const tripUnlocked = (planner: Record<string, unknown> | null | undefined) => planner?.pass === true;

type CheckoutInput =
  | { kind: 'plus'; plan: 'monthly' | 'yearly'; frontendUrl: string; email: string; userId: string; lang?: Lang; waiverAt?: string }
  | { kind: 'pass' | 'kids_book'; tripId: string; frontendUrl: string; email?: string; userId?: string; lang?: Lang; waiverAt?: string };

/** When the buyer asked for the immediate start and accepted the end of the 14-day withdrawal right (kept at Stripe as proof). */
const waiver = (at?: string): Record<string, string> => (at ? { withdrawalWaiver: at } : {});

export function checkoutParams(i: CheckoutInput, prices: { monthly?: string; yearly?: string }): Stripe.Checkout.SessionCreateParams {
  if (i.kind === 'plus') {
    const price = i.plan === 'yearly' ? prices.yearly : prices.monthly;
    if (!price) throw new Error(`No Stripe price for Plus ${i.plan}`);
    return {
      locale: i.lang ?? 'en',
      mode: 'subscription',
      customer_email: i.email,
      line_items: [{ price, quantity: 1 }],
      success_url: `${i.frontendUrl}/dashboard?upgraded=true&plan=${i.plan === 'yearly' ? 'yearly' : 'monthly'}`,
      cancel_url: `${i.frontendUrl}/pricing`,
      metadata: { userId: i.userId, type: 'plus', ...waiver(i.waiverAt) },
      subscription_data: { metadata: { userId: i.userId, ...waiver(i.waiverAt) } },
    };
  }
  if (i.kind === 'kids_book') {
    // The Onderweg-boekje (15 Dec): a printable activity book for children, made from this trip's route.
    return {
      locale: i.lang ?? 'en',
      mode: 'payment',
      ...(i.email ? { customer_email: i.email } : {}),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: KIDS_BOOK_CENTS,
            tax_behavior: 'inclusive',
            product_data: { name: 'RoamGem activity book for kids', description: 'A printable activity book made from your own route: car bingo, colouring pages, a quiz and more.', tax_code: 'txcd_10103000' },
          },
        },
      ],
      success_url: `${i.frontendUrl}/trips/${i.tripId}?book=ok#kids-book`,
      cancel_url: `${i.frontendUrl}/trips/${i.tripId}`,
      metadata: { type: 'kids_book', tripId: i.tripId, ...(i.userId ? { userId: i.userId } : {}), ...waiver(i.waiverAt) },
    };
  }
  return {
    locale: i.lang ?? 'en',
    mode: 'payment',
    ...(i.email ? { customer_email: i.email } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: TRIP_PASS_CENTS,
          // €4.99 includes VAT; the tax code (SaaS for private customers) is required by Stripe Managed Payments.
          tax_behavior: 'inclusive',
          product_data: { name: 'RoamGem Trip pass', description: 'Every gem, the cheapest route and the printable PDF for one trip.', tax_code: 'txcd_10103000' },
        },
      },
    ],
    success_url: `${i.frontendUrl}/trips/${i.tripId}?pass=ok`,
    cancel_url: `${i.frontendUrl}/trips/${i.tripId}`,
    metadata: { type: 'trip_pass', tripId: i.tripId, ...(i.userId ? { userId: i.userId } : {}), ...waiver(i.waiverAt) },
  };
}

type Db = {
  user: Pick<PrismaClient['user'], 'update' | 'findUnique'>;
  trip: Pick<PrismaClient['trip'], 'findUnique' | 'update'>;
  gift: Pick<PrismaClient['gift'], 'updateMany' | 'findUnique'>;
  /** Optional so older callers and tests keep working; the webhook passes the real client. */
  purchase?: Pick<PrismaClient['purchase'], 'create'>;
  /** Optional too: the funnel's checkout_done step (24 Dec). */
  funnelEvent?: Pick<PrismaClient['funnelEvent'], 'create'>;
};

/** A checkout's params with where the buyer came from added to its metadata (17 Dec; read back by the webhook). */
export function withAttribution<T extends { metadata?: Stripe.MetadataParam }>(params: T, a: Attribution | null): T {
  const extra = attributionMetadata(a);
  return Object.keys(extra).length ? { ...params, metadata: { ...(params.metadata ?? {}), ...extra } } : params;
}

const PURCHASE_KINDS: Record<string, string> = { plus: 'plus', trip_pass: 'trip_pass', kids_book: 'kids_book', gift: 'gift' };

/** One Purchase row per paid checkout session, with its channel (a retried event finds it stored). Never throws. */
async function recordPurchase(db: Db, s: Stripe.Checkout.Session): Promise<void> {
  const meta = s.metadata ?? {};
  const kind = PURCHASE_KINDS[meta.type ?? ''] ?? (s.mode === 'subscription' && meta.userId ? 'plus' : null); // 29 Dec: a PlotFlight plan in the same Stripe account is no Plus
  if (!db.purchase || !kind || !s.id) return;
  try {
    await db.purchase.create({
      data: {
        stripeSessionId: s.id,
        kind,
        amountCents: typeof s.amount_total === 'number' ? s.amount_total : 0,
        userId: meta.userId || null,
        tripId: meta.tripId || null,
        ...attributionFromMetadata(meta),
      },
    });
  } catch {
    // Already recorded (unique session id), or counting failed: the grant itself must still go through.
    return;
  }
  // The funnel's last step, only when this session's purchase was new (a retried event is not counted twice).
  const done = checkoutDoneEvent(kind, meta);
  if (done) await recordFunnel(db, done);
}

/**
 * What a Stripe event changes in RoamGem. Safe to receive twice (Stripe retries). Returns the grant when a checkout
 * granted something for the first time (and the buyer left an address), so exactly one confirmation mail is sent.
 */
export async function applyStripeEvent(db: Db, event: Stripe.Event, now = new Date()): Promise<Grant | null> {
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object as Stripe.Checkout.Session;
    // A delayed payment method (SEPA, Bancontact later) completes the checkout unpaid: grant only once the money is
    // in, which Stripe reports with async_payment_succeeded (same grants below, safe to receive twice).
    if (s.payment_status !== 'paid' && s.payment_status !== 'no_payment_required') return null;
    const meta = s.metadata ?? {};
    await recordPurchase(db, s);
    const email = validEmail(s.customer_details?.email);
    const lang = isLang(s.locale) ? s.locale : 'en';
    const grant = (first: boolean, g: Omit<Grant, 'email' | 'lang'>): Grant | null => (first && email ? { ...g, email, lang } : null);
    if (meta.type === 'gift' && meta.giftId) {
      // A gift voucher: paid once, the receiver redeems it later with its code.
      const paid = await db.gift.updateMany({ where: { id: meta.giftId, paidAt: null }, data: { paidAt: now } });
      if (!paid.count) return null;
      const gift = await db.gift.findUnique({ where: { id: meta.giftId } });
      return gift ? grant(true, { kind: 'gift', giftCode: gift.code }) : null;
    }
    if (meta.type === 'kids_book' && meta.tripId) {
      // The book belongs to the trip: whoever opens the trip can download it, like a Trip pass.
      const trip = await db.trip.findUnique({ where: { id: meta.tripId } });
      if (!trip) return null;
      const planner = JSON.parse(trip.planner || '{}');
      await db.trip.update({ where: { id: trip.id }, data: { planner: JSON.stringify({ ...planner, kidsBook: true }) } });
      return grant(planner.kidsBook !== true, { kind: 'kids_book', tripId: trip.id });
    }
    if (meta.type === 'trip_pass' && meta.tripId) {
      const trip = await db.trip.findUnique({ where: { id: meta.tripId } });
      if (!trip) return null;
      const planner = JSON.parse(trip.planner || '{}');
      // A free traveller's extra trip is not kept in their account; the pass keeps it there.
      const keep = !trip.userId && meta.userId ? { userId: meta.userId } : {};
      await db.trip.update({ where: { id: trip.id }, data: { planner: JSON.stringify({ ...planner, pass: true }), ...keep } });
      return grant(planner.pass !== true, { kind: 'trip_pass', tripId: trip.id });
    }
    if (s.mode === 'subscription' && meta.userId) {
      // Until the first invoice tells the real end: a month from now.
      const expires = new Date(now);
      expires.setMonth(expires.getMonth() + 1);
      const subscription = typeof s.subscription === 'string' ? s.subscription : s.subscription?.id;
      // New for this user (a retried event finds it already stored): only then a welcome mail.
      const before = subscription ? await db.user.findUnique({ where: { id: meta.userId } }) : null;
      const first = !!subscription && !!before && before.stripeSubscriptionId !== subscription;
      await db.user.update({
        where: { id: meta.userId },
        data: { subscriptionTier: 'premium', subscriptionExpires: expires, plusCancelled: false, ...(subscription ? { stripeSubscriptionId: subscription } : {}) },
      });
      return grant(first, { kind: 'plus' });
    }
    return null;
  }
  if (event.type === 'invoice.payment_succeeded') {
    // Older API versions put the subscription's metadata on the invoice; newer ones (2025-03-31 and later) under parent.
    const invoice = event.data.object as Stripe.Invoice & {
      subscription_details?: { metadata?: Record<string, string> };
      parent?: { subscription_details?: { metadata?: Record<string, string> } };
    };
    const userId = invoice.parent?.subscription_details?.metadata?.userId ?? invoice.subscription_details?.metadata?.userId;
    const end = invoice.lines?.data?.[0]?.period?.end;
    if (userId && end) {
      await db.user.update({ where: { id: userId }, data: { subscriptionTier: 'premium', subscriptionExpires: new Date(end * 1000) } });
    }
    return null;
  }
  if (event.type === 'customer.subscription.deleted') {
    const sub = event.data.object as Stripe.Subscription;
    const userId = sub.metadata?.userId;
    if (!userId) return null;
    // Bonus days earned with invites still count after the paid subscription ends.
    const u = await db.user.findUnique({ where: { id: userId } });
    // Already handled (Stripe retries the event): a second pass would wipe the bonus days given the first time.
    if (!u?.stripeSubscriptionId) return null;
    // The end of an older subscription must never end the one the user took out since.
    if (sub.id && u.stripeSubscriptionId !== sub.id) return null;
    const bonus = u?.plusBonusDays ?? 0;
    await db.user.update({
      where: { id: userId },
      data: bonus > 0
        ? { subscriptionTier: 'premium', subscriptionExpires: new Date(now.getTime() + bonus * 86_400_000), plusBonusDays: 0, stripeSubscriptionId: null, plusCancelled: false }
        : { subscriptionTier: 'free', subscriptionExpires: null, stripeSubscriptionId: null, plusCancelled: false },
    });
  }
  return null;
}

/** The active monthly and yearly Plus prices among a product's prices (Stripe products hold them). */
export function planPricesFrom(prices: { id: string; active: boolean; recurring?: { interval?: string } | null }[]): { monthly?: string; yearly?: string } {
  const active = prices.filter((p) => p.active);
  return {
    monthly: active.find((p) => p.recurring?.interval === 'month')?.id,
    yearly: active.find((p) => p.recurring?.interval === 'year')?.id,
  };
}

/** Lookup keys of the Plus prices Routify creates itself when none are configured (a fresh live account). */
export const PLUS_PRICES = { monthly: 'roamgem_plus_monthly', yearly: 'roamgem_plus_yearly' } as const;

/** Plus a year: €35 since 10 Dec (was €59), in line with comparable apps; a month stays €9. */
export const PLUS_YEARLY_CENTS = 3500;

/** The stored yearly price still has an old amount: a new one takes over its lookup key. */
export const yearlyOutdated = (price?: { unit_amount?: number | null }) => Boolean(price) && price!.unit_amount !== PLUS_YEARLY_CENTS;

export function plusPriceParams(plan: 'monthly' | 'yearly', product: string, takeOverKey = false): Stripe.PriceCreateParams {
  return {
    product,
    currency: 'eur',
    unit_amount: plan === 'monthly' ? 900 : PLUS_YEARLY_CENTS,
    tax_behavior: 'inclusive',
    recurring: { interval: plan === 'monthly' ? 'month' : 'year' },
    lookup_key: PLUS_PRICES[plan],
    ...(takeOverKey ? { transfer_lookup_key: true } : {}),
  };
}
