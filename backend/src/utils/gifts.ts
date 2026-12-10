// Gift vouchers (30 Nov): buy a year of Plus or a Trip pass for someone else. Stripe takes the payment once,
// the buyer gets a printable voucher with a code, and the receiver redeems the code when logged in.
// A year of Plus adds 365 days; a Trip pass becomes a credit the traveller spends on one trip of their choice.
import { randomInt } from 'node:crypto';
import type Stripe from 'stripe';
import type { PrismaClient } from '@prisma/client';
import type { Lang } from '../i18n/lang';
import { PLUS_YEARLY_CENTS, TRIP_PASS_CENTS, hasPlus } from './billing';

export type GiftKind = 'plus_year' | 'trip_pass';
export const GIFT_KINDS: GiftKind[] = ['plus_year', 'trip_pass'];
/** The normal prices, VAT included: a year of Plus and one Trip pass. */
export const GIFT_CENTS: Record<GiftKind, number> = { plus_year: PLUS_YEARLY_CENTS, trip_pass: TRIP_PASS_CENTS };
export const isGiftKind = (x: unknown): x is GiftKind => typeof x === 'string' && (GIFT_KINDS as string[]).includes(x);

// No 0/O, 1/I/L: easy to read off a printed voucher and to type.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const block = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
export const newGiftCode = () => `RG-${block()}-${block()}`;
export const normalizeCode = (code: string) => code.trim().toUpperCase();

const NAMES: Record<GiftKind, { name: string; description: string }> = {
  plus_year: { name: 'RoamGem Plus, one year (gift)', description: 'A year of RoamGem Plus as a gift: unlimited trips, every gem, the cheapest route and the PDF.' },
  trip_pass: { name: 'RoamGem Trip pass (gift)', description: 'A Trip pass as a gift: everything Plus gives, for one trip.' },
};

export function giftCheckoutParams(
  gift: { id: string; code: string; kind: GiftKind },
  o: { frontendUrl: string; lang?: Lang; email?: string },
): Stripe.Checkout.SessionCreateParams {
  return {
    locale: o.lang ?? 'en',
    mode: 'payment',
    ...(o.email ? { customer_email: o.email } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: GIFT_CENTS[gift.kind],
          tax_behavior: 'inclusive',
          product_data: { ...NAMES[gift.kind], tax_code: 'txcd_10103000' },
        },
      },
    ],
    success_url: `${o.frontendUrl}/gift/${gift.code}?paid=1`,
    cancel_url: `${o.frontendUrl}/gift`,
    metadata: { type: 'gift', giftId: gift.id },
  };
}

type Db = Pick<PrismaClient, 'gift' | 'user' | 'trip' | '$transaction'>;

/** Stripe confirmed the payment. Safe to receive twice: the first time counts. */
export async function markGiftPaid(db: Pick<PrismaClient, 'gift'>, giftId: string, now = new Date()): Promise<void> {
  await db.gift.updateMany({ where: { id: giftId, paidAt: null }, data: { paidAt: now } });
}

/** Redeems a paid, unused code for this user. Refuses unknown, unpaid and used codes. */
export async function redeemGift(db: Db, rawCode: string, userId: string, now = new Date()): Promise<{ kind: GiftKind }> {
  const code = normalizeCode(rawCode);
  return db.$transaction(async (tx) => {
    const gift = await tx.gift.findUnique({ where: { code } });
    if (!gift || !isGiftKind(gift.kind)) throw new Error('Gift code not found');
    if (!gift.paidAt) throw new Error('This gift is not paid yet');
    // Claim it first: of two tries at the same time only one gets the row.
    const claimed = await tx.gift.updateMany({ where: { id: gift.id, redeemedAt: null }, data: { redeemedAt: now, redeemedById: userId } });
    if (claimed.count === 0) throw new Error('This gift code was already used');
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('User not found');
    if (gift.kind === 'trip_pass') {
      await tx.user.update({ where: { id: userId }, data: { tripPassCredits: { increment: 1 } } });
    } else if (user.stripeSubscriptionId && hasPlus(user, now)) {
      // A paying member: the year comes after the paid period, like invite days.
      await tx.user.update({ where: { id: userId }, data: { plusBonusDays: { increment: 365 } } });
    } else {
      const from = user.subscriptionTier === 'premium' && user.subscriptionExpires && user.subscriptionExpires > now ? user.subscriptionExpires : now;
      const until = new Date(from);
      until.setUTCFullYear(until.getUTCFullYear() + 1);
      await tx.user.update({ where: { id: userId }, data: { subscriptionTier: 'premium', subscriptionExpires: until } });
    }
    return { kind: gift.kind };
  });
}

/** Spends one gift Trip pass on one of the user's trips (or a shared trip they opened). */
export async function useGiftPass(db: Db, userId: string, tripId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const trip = await tx.trip.findUnique({ where: { id: tripId } });
    if (!trip) throw new Error('Trip not found');
    const planner = JSON.parse(trip.planner || '{}');
    if (planner.pass === true) return; // already open: keep the credit
    const spent = await tx.user.updateMany({ where: { id: userId, tripPassCredits: { gt: 0 } }, data: { tripPassCredits: { decrement: 1 } } });
    if (spent.count === 0) throw new Error('You have no gift pass left');
    await tx.trip.update({ where: { id: tripId }, data: { planner: JSON.stringify({ ...planner, pass: true }) } });
  });
}
