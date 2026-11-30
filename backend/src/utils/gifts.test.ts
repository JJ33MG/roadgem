// Gift vouchers: buy a year of Plus or a Trip pass for someone else, print the voucher, redeem it with the code.
// The database part runs against Postgres when TEST_DATABASE_URL is set.
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { GIFT_CENTS, giftCheckoutParams, markGiftPaid, newGiftCode, redeemGift, useGiftPass } from './gifts';

describe('gift codes and checkout', () => {
  it('makes readable codes without letters that look alike', () => {
    const codes = new Set(Array.from({ length: 200 }, () => newGiftCode()));
    expect(codes.size).toBe(200);
    for (const c of codes) expect(c).toMatch(/^RG-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  });

  it('charges the normal prices once (a year of Plus €59, a Trip pass €4.99), VAT included', () => {
    expect(GIFT_CENTS).toEqual({ plus_year: 5900, trip_pass: 499 });
    const p = giftCheckoutParams({ id: 'g1', code: 'RG-AAAA-BBBB', kind: 'plus_year' }, { frontendUrl: 'https://roamgem.com', lang: 'nl' });
    expect(p.mode).toBe('payment');
    expect(p.locale).toBe('nl');
    expect(p.line_items?.[0]?.price_data).toMatchObject({ currency: 'eur', unit_amount: 5900, tax_behavior: 'inclusive' });
    expect(p.metadata).toEqual({ type: 'gift', giftId: 'g1' });
    expect(p.success_url).toBe('https://roamgem.com/gift/RG-AAAA-BBBB?paid=1');
    expect(p.cancel_url).toBe('https://roamgem.com/gift');
  });
});

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('redeeming a gift', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  let n = 0;
  const user = (data: Record<string, unknown> = {}) => db.user.create({ data: { email: `g${++n}-${Date.now()}@test.local`, password: 'x', name: 'G', ...data } });
  const gift = (kind: string, paid = true) => db.gift.create({ data: { code: newGiftCode(), kind, amountCents: 1, paidAt: paid ? new Date() : null } });
  const now = new Date('2026-12-01T10:00:00Z');
  beforeEach(async () => { await db.gift.deleteMany(); });
  afterAll(() => db?.$disconnect());

  it('only counts as paid after Stripe says so, once', async () => {
    const g = await gift('plus_year', false);
    await expect(redeemGift(db, g.code, (await user()).id, now)).rejects.toThrow(/not paid/);
    await markGiftPaid(db, g.id, now);
    await markGiftPaid(db, g.id, new Date('2026-12-02T00:00:00Z'));
    expect((await db.gift.findUnique({ where: { id: g.id } }))?.paidAt).toEqual(now);
  });

  it('a year of Plus for someone without Plus: Plus until a year from now', async () => {
    const u = await user();
    const g = await gift('plus_year');
    const r = await redeemGift(db, g.code.toLowerCase(), u.id, now);
    expect(r.kind).toBe('plus_year');
    const after = await db.user.findUnique({ where: { id: u.id } });
    expect(after?.subscriptionTier).toBe('premium');
    expect(after?.subscriptionExpires).toEqual(new Date('2027-12-01T10:00:00Z'));
  });

  it('a year of Plus for a paying member: 365 extra days after the paid period', async () => {
    const u = await user({ subscriptionTier: 'premium', subscriptionExpires: new Date('2026-12-20T00:00:00Z'), plusBonusDays: 10, stripeSubscriptionId: 'sub_1' });
    await redeemGift(db, (await gift('plus_year')).code, u.id, now);
    const after = await db.user.findUnique({ where: { id: u.id } });
    expect(after?.plusBonusDays).toBe(375);
    expect(after?.subscriptionExpires).toEqual(new Date('2026-12-20T00:00:00Z'));
  });

  it('works once: a second try, or someone else, is refused', async () => {
    const g = await gift('trip_pass');
    await redeemGift(db, g.code, (await user()).id, now);
    await expect(redeemGift(db, g.code, (await user()).id, now)).rejects.toThrow(/already used/);
    await expect(redeemGift(db, 'RG-NOPE-NOPE', (await user()).id, now)).rejects.toThrow(/not found/);
  });

  it('a Trip pass becomes a credit that unlocks one trip of the traveller\'s choice', async () => {
    const u = await user();
    await redeemGift(db, (await gift('trip_pass')).code, u.id, now);
    expect((await db.user.findUnique({ where: { id: u.id } }))?.tripPassCredits).toBe(1);
    const base = { startLocation: 'Gent', destination: 'Toscane', startDate: '', endDate: '', days: 5, budget: 0, travelStyle: '', priorities: '', totalCost: 0, totalDistance: 0, stops: '[]', highlights: '[]', tips: '[]', weather: '{}', planner: JSON.stringify({ days: 5 }) };
    const trip = await db.trip.create({ data: { ...base, userId: u.id } });
    await useGiftPass(db, u.id, trip.id);
    expect(JSON.parse((await db.trip.findUnique({ where: { id: trip.id } }))!.planner!)).toEqual({ days: 5, pass: true });
    expect((await db.user.findUnique({ where: { id: u.id } }))?.tripPassCredits).toBe(0);
    // Using it again on the same, already open trip costs nothing; another trip needs a credit.
    await useGiftPass(db, u.id, trip.id);
    const other = await db.trip.create({ data: { ...base, userId: u.id } });
    await expect(useGiftPass(db, u.id, other.id)).rejects.toThrow(/no gift pass/);
  });
});
