// Runs against Postgres when TEST_DATABASE_URL is set.
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildChannelStats } from './channelStats';

const url = process.env.TEST_DATABASE_URL;
const DAY = 86_400_000;

describe.skipIf(!url)('channel stats (17 Dec)', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  // Far in the future, so rows of other tests (created "now") fall outside these windows.
  const now = new Date('2031-06-30T12:00:00Z');
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  const tag = `ch${Date.now()}`;
  let n = 0;
  const user = (data: Record<string, unknown>) => db.user.create({ data: { email: `${tag}-${++n}@test.local`, password: 'x', name: 'u', ...data } });
  const trip = (data: Record<string, unknown>) =>
    db.trip.create({ data: { startLocation: 'A', destination: 'B', startDate: '2031-07-01', endDate: '2031-07-03', days: 2, budget: 0, travelStyle: 'balanced', priorities: '[]', totalCost: 0, totalDistance: 0, stops: '[]', highlights: '[]', tips: '[]', weather: '[]', ...data } });

  beforeAll(async () => {
    await db.visit.deleteMany({ where: { createdAt: { gte: ago(60) } } });
    await db.purchase.deleteMany({ where: { createdAt: { gte: ago(60) } } });
    // Visits: 3 first from YouTube (one 20 days ago), 1 first from Google, 1 return from Reddit.
    await db.visit.createMany({
      data: [
        { first: true, source: 'youtube', medium: 'shorts', campaign: 'launch', content: 'alps', createdAt: ago(1) },
        { first: true, source: 'youtube', medium: 'shorts', campaign: 'launch', content: 'alps', createdAt: ago(2) },
        { first: true, source: 'youtube', medium: 'shorts', campaign: 'launch', content: 'dolomites', createdAt: ago(20) },
        { first: true, source: 'google', medium: 'organic', referrer: 'www.google.com', createdAt: ago(3) },
        { first: false, source: 'reddit', medium: 'social', createdAt: ago(1) },
        // Our own sessions (22 Dec): kept, never counted.
        { first: true, source: 'youtube', medium: 'shorts', campaign: 'launch', content: 'alps', internal: true, createdAt: ago(1) },
        { first: true, source: 'direct', internal: true, createdAt: ago(1) },
      ],
    });
    const yt = await user({ firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstContent: 'alps', lastSource: 'reddit', createdAt: ago(1) });
    await user({ firstSource: 'google', firstMedium: 'organic', lastSource: 'google', createdAt: ago(10) });
    await user({ createdAt: ago(2) }); // before measuring: unknown
    const team = await user({ isTeam: true, firstSource: 'direct', createdAt: ago(1) });
    await user({ firstSource: 'youtube', createdAt: ago(40) }); // outside both windows
    await trip({ userId: yt.id, firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstContent: 'alps', lastSource: 'reddit', createdAt: ago(1) });
    await trip({ firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstContent: 'alps', lastSource: 'youtube', createdAt: ago(3) });
    await trip({ userId: team.id, firstSource: 'direct', createdAt: ago(1) });
    // Planned by our own scripts (22 Dec): kept, never counted.
    await trip({ firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstContent: 'alps', lastSource: 'reddit', internal: true, createdAt: ago(1) });
    await trip({ internal: true, createdAt: ago(2) });
    await db.purchase.createMany({
      data: [
        { stripeSessionId: `${tag}-1`, kind: 'trip_pass', amountCents: 499, firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstContent: 'alps', lastSource: 'reddit', createdAt: ago(1) },
        { stripeSessionId: `${tag}-2`, kind: 'plus', amountCents: 900, firstSource: 'google', firstMedium: 'organic', lastSource: 'google', createdAt: ago(12) },
      ],
    });
  });
  afterAll(async () => {
    await db.trip.deleteMany({ where: { createdAt: { gte: ago(60) } } });
    await db.user.deleteMany({ where: { email: { startsWith: tag } } });
    await db.visit.deleteMany({ where: { createdAt: { gte: ago(60) } } });
    await db.purchase.deleteMany({ where: { stripeSessionId: { startsWith: tag } } });
    await db.$disconnect();
  });

  it('counts first-touch visits, sign-ups, trips and purchases per channel for 7 and 30 days, without the team', async () => {
    const s = await buildChannelStats(db, now);
    expect(s.model).toBe('first-touch');
    expect(s.last7d.youtube).toEqual({ visits: 2, signups: 1, trips: 2, purchases: 1, plus: 0, tripPasses: 1, kidsBooks: 0, gifts: 0, revenueCents: 499 });
    expect(s.last7d.google).toMatchObject({ visits: 1, signups: 0, purchases: 0 });
    expect(s.last7d.unknown).toMatchObject({ signups: 1, trips: 0 }); // our own trip without a source is not counted
    expect(s.last7d.direct).toBeUndefined(); // team account and its trip, and our own direct visit
    expect(s.last30d.youtube).toMatchObject({ visits: 3, signups: 1, trips: 2 });
    expect(s.last30d.google).toMatchObject({ visits: 1, signups: 1, purchases: 1, plus: 1, revenueCents: 900 });
  });

  it('gives the last-touch view beside it', async () => {
    const s = await buildChannelStats(db, now);
    expect(s.lastTouch.last7d.reddit).toMatchObject({ visits: 1, signups: 1, trips: 1, purchases: 1, revenueCents: 499 });
    expect(s.lastTouch.last7d.youtube).toMatchObject({ trips: 1, signups: 0 });
  });

  it('lists campaigns (utm) with their content, best first', async () => {
    const s = await buildChannelStats(db, now);
    expect(s.campaigns30d[0]).toMatchObject({ source: 'youtube', medium: 'shorts', campaign: 'launch', content: 'alps', visits: 2, signups: 1, trips: 2, purchases: 1 });
    expect(s.campaigns30d.find((r) => r.content === 'dolomites')).toMatchObject({ visits: 1, signups: 0 });
    expect(s.campaigns30d.some((r) => r.source === 'google')).toBe(false);
  });
});
