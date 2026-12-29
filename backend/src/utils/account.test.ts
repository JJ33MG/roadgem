// GDPR (30 Nov): a traveller can download everything RoamGem keeps about them, and delete their account themselves.
// Runs against Postgres when TEST_DATABASE_URL is set.
import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { deleteAccount, exportAccount } from './account';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('account: export and delete', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  afterAll(() => db?.$disconnect());

  async function traveller() {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const u = await db.user.create({ data: { email: `acc-${tag}@test.local`, password: 'hash-secret', resetTokenHash: `reset-secret-${tag}`, resetTokenExpires: new Date(), name: 'Ann', stripeSubscriptionId: 'sub_1' } });
    const friend = await db.user.create({ data: { email: `friend-${tag}@test.local`, password: 'x', name: 'Bo', invitedById: u.id } });
    const trip = await db.trip.create({ data: { userId: u.id, startLocation: 'Munich', destination: 'Split', startDate: '2026-12-01', endDate: '2026-12-03', days: 3, budget: 0, travelStyle: 'balanced', priorities: '[]', totalCost: 0, totalDistance: 0, stops: '[]', highlights: '[]', tips: '[]', weather: '[]', hiddenGems: '[]' } as never });
    await db.affiliateClick.create({ data: { partner: 'booking', userId: u.id, tripId: trip.id } as never });
    await db.feedback.create({ data: { type: 'idea', message: 'more gems', page: '/', userId: u.id, email: u.email } as never });
    await db.invite.create({ data: { inviterId: u.id, inviteeId: friend.id } });
    await db.gift.create({ data: { code: `RG-${tag}`, kind: 'trip_pass', amountCents: 499, buyerUserId: u.id } });
    return { u, friend, trip };
  }

  it('exports the account, trips, clicks, feedback and gifts, never the password', async () => {
    const { u, trip } = await traveller();
    const data = await exportAccount(db, u.id);
    expect(data.account.email).toBe(u.email);
    expect(JSON.stringify(data)).not.toMatch(/hash-secret|reset-secret|resetToken/);
    expect(data.trips.map((t) => t.id)).toContain(trip.id);
    expect(data.partnerClicks).toHaveLength(1);
    expect(data.feedback).toHaveLength(1);
    expect(data.giftsBought).toHaveLength(1);
  });

  it('deletes the account and its trips, stops the subscription, and keeps others intact', async () => {
    const { u, friend, trip } = await traveller();
    const cancelled: string[] = [];
    await deleteAccount(db, u.id, { cancelSubscription: async (id) => { cancelled.push(id); } });
    expect(cancelled).toEqual(['sub_1']);
    expect(await db.user.findUnique({ where: { id: u.id } })).toBeNull();
    expect(await db.trip.findUnique({ where: { id: trip.id } })).toBeNull();
    expect(await db.affiliateClick.count({ where: { userId: u.id } })).toBe(0);
    const fb = await db.feedback.findFirst({ where: { message: 'more gems', email: '' } });
    expect(fb?.userId ?? null).toBeNull(); // the idea stays, without who sent it
    expect((await db.user.findUniqueOrThrow({ where: { id: friend.id } })).invitedById).toBeNull();
    expect(await db.invite.count({ where: { inviterId: u.id } })).toBe(0);
    expect((await db.gift.findFirstOrThrow({ where: { amountCents: 499, buyerUserId: null, code: { startsWith: 'RG-' } } })).buyerUserId).toBeNull();
  });

  it('still deletes the account when Stripe cannot be reached, and says so', async () => {
    const { u } = await traveller();
    const r = await deleteAccount(db, u.id, { cancelSubscription: async () => { throw new Error('offline'); } });
    expect(r.subscriptionNote).toMatch(/offline/);
    expect(await db.user.findUnique({ where: { id: u.id } })).toBeNull();
  });
});
