import { beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { googleBlock, googleCost, googleDay, storeCounts } from './googleUsage';

describe('what the Google calls of a month cost (2 Jan: a bill of 41 euro that nobody saw coming)', () => {
  it('is nothing within the free use and the list price for every call above it', () => {
    expect(googleCost('searchNearby', 1000)).toBe(0);
    expect(googleCost('searchNearby', 1200)).toBeCloseTo(7, 5);
    expect(googleCost('computeRoutes', 10_000)).toBe(0);
    expect(googleCost('placePhoto', 2000)).toBeCloseTo(7, 5);
    expect(googleCost('placeDetails', 50_000)).toBe(0);
  });
  it('takes the dearest price for a kind it does not know, so nothing stays hidden', () => {
    expect(googleCost('somethingNew', 2000)).toBeCloseTo(35, 5);
  });
  it('counts days in Google\'s own time zone: its month starts at midnight in California', () => {
    expect(googleDay(new Date('2027-02-01T05:00:00Z'))).toBe('2027-01-31');
    expect(googleDay(new Date('2027-02-01T09:00:00Z'))).toBe('2027-02-01');
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('the month in the database', () => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL } } });
  beforeEach(async () => { await db.googleUsageDay.deleteMany(); });

  it('adds up the calls of this month only, dearest kind first', async () => {
    await storeCounts(db, [['searchNearby', 900]], new Date('2026-12-31T12:00:00Z'));
    await storeCounts(db, [['searchNearby', 700], ['computeRoutes', 30]], new Date('2027-01-02T12:00:00Z'));
    await storeCounts(db, [['searchNearby', 500]], new Date('2027-01-02T13:00:00Z'));
    const b = await googleBlock(db, new Date('2027-01-05T12:00:00Z'));
    expect(b.month).toBe('2027-01');
    expect(b.costUsd).toBeCloseTo(7, 2);
    expect(b.kinds[0]).toEqual({ kind: 'searchNearby', calls: 1200, free: 1000, costUsd: 7 });
    expect(b.kinds[1]).toMatchObject({ kind: 'computeRoutes', calls: 30, costUsd: 0 });
    expect(b.since).toBe('2026-12-31');
  });
  it('is empty and free before anything was counted', async () => {
    expect(await googleBlock(db, new Date('2027-01-05T12:00:00Z'))).toEqual({ month: '2027-01', since: null, costUsd: 0, kinds: [] });
  });
});
