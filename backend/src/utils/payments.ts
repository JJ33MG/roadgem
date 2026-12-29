// Payments for the Brain's customer list (Jarne, 29 Dec: "zodat ik kan nakijken of dat alles correct verloopt"). Stripe is
// the truth: a paid checkout that RoamGem did not store or grant shows up here as exactly that. Never a name or address.
import Stripe from 'stripe';
import type { PrismaClient } from '@prisma/client';
import { kindOf } from '../routes/userBreakdown';

const KINDS = ['plus', 'trip_pass', 'kids_book', 'gift'];
const DAY = 86_400_000;

export interface PaymentRow {
  id: string;
  at: string;
  amountCents: number;
  currency: string;
  /** null for a subscription: its refunds are not on the checkout. */
  refundedCents: number | null;
  /** What was bought on RoamGem; null = another product of ours in the same Stripe account (see ref). */
  kind: string | null;
  /** The payment link's client_reference_id: a Crash Explainer or PlotFlight order. */
  ref: string | null;
  internal: boolean;
  recorded: boolean;
  /** The buyer has what they paid for right now; null = not for us to say (another product, or an old subscription). */
  granted: boolean | null;
  mailedAt: string | null;
}
export interface Payments { at: string; payments: PaymentRow[]; /** Public payment-link addresses of this Stripe account; null = could not be read. */ links: string[] | null }

type Db = Pick<PrismaClient, 'purchase' | 'user' | 'trip' | 'gift'>;
type Api = { checkout: { sessions: { list: (p: Stripe.Checkout.SessionListParams) => PromiseLike<{ data: Stripe.Checkout.Session[] }> } }; paymentLinks: { list: (p: Stripe.PaymentLinkListParams) => PromiseLike<{ data: { url: string }[] }> } };

function client(): Api {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.includes('YOUR')) throw Object.assign(new Error('Stripe is not configured'), { status: 503 });
  return new Stripe(key);
}

async function grantedNow(db: Db, kind: string, meta: Stripe.Metadata, at: Date, now: Date): Promise<boolean | null> {
  if (kind === 'plus') {
    const u = meta.userId ? await db.user.findUnique({ where: { id: meta.userId } }) : null;
    // After the first month a cancelled subscription has rightly ended.
    return u?.subscriptionTier === 'premium' ? true : now.getTime() - at.getTime() > 25 * DAY ? null : false;
  }
  if (kind === 'gift') return Boolean(meta.giftId && (await db.gift.findUnique({ where: { id: meta.giftId } }))?.paidAt);
  const trip = meta.tripId ? await db.trip.findUnique({ where: { id: meta.tripId } }) : null;
  const planner = JSON.parse(trip?.planner || '{}') as { pass?: boolean; kidsBook?: boolean };
  return kind === 'trip_pass' ? planner.pass === true : planner.kidsBook === true;
}

export async function readPayments(db: Db, now = new Date(), api: Api = client()): Promise<Payments> {
  const [list, links] = await Promise.all([
    api.checkout.sessions.list({ status: 'complete', limit: 100, created: { gte: Math.floor((now.getTime() - 90 * DAY) / 1000) }, expand: ['data.payment_intent.latest_charge'] }),
    Promise.resolve(api.paymentLinks.list({ active: true, limit: 100 })).then((r) => r.data.map((l) => l.url), () => null),
  ]);
  const paid = list.data.filter((s) => s.payment_status === 'paid' || s.payment_status === 'no_payment_required');
  const stored = new Map((await db.purchase.findMany({ where: { stripeSessionId: { in: paid.map((s) => s.id) } } })).map((p) => [p.stripeSessionId, p]));
  const payments: PaymentRow[] = [];
  for (const s of paid) {
    const meta = s.metadata ?? {};
    const kind = KINDS.includes(meta.type) ? meta.type : null;
    const at = new Date(s.created * 1000);
    const buyer = kind && meta.userId ? await db.user.findUnique({ where: { id: meta.userId } }) : null;
    const pi = s.payment_intent as Stripe.PaymentIntent | string | null;
    const charge = pi && typeof pi === 'object' ? pi.latest_charge : null;
    payments.push({
      id: s.id, at: at.toISOString(), amountCents: s.amount_total ?? 0, currency: (s.currency ?? 'eur').toUpperCase(),
      refundedCents: charge && typeof charge === 'object' ? charge.amount_refunded : null,
      kind, ref: !kind && /^[\w-]{1,64}$/.test(s.client_reference_id ?? '') ? s.client_reference_id : null,
      internal: meta.rgInternal === '1' || !s.livemode || Boolean(buyer && kindOf(buyer) !== 'real'),
      recorded: stored.has(s.id), granted: kind ? await grantedNow(db, kind, meta, at, now) : null,
      mailedAt: stored.get(s.id)?.mailedAt?.toISOString() ?? null,
    });
  }
  return { at: now.toISOString(), payments, links };
}
