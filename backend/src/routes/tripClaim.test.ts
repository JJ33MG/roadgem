import { describe, expect, it, vi } from 'vitest';
import { claimTrip } from './tripClaim';
import { newEditKey } from '../utils/edits';

const { key, hash } = newEditKey();

function fakeDb(o: { found?: boolean; userId?: string | null; owned?: number; tier?: string; planner?: Record<string, unknown>; raced?: boolean } = {}) {
  const trip = { id: 't1', userId: o.userId ?? null, planner: JSON.stringify({ editKeyHash: hash, ...o.planner }) };
  const updateMany = vi.fn(async (_a: unknown) => ({ count: o.raced ? 0 : 1 }));
  return {
    db: {
      trip: { findUnique: vi.fn(async () => (o.found === false ? null : trip)), updateMany, count: vi.fn(async () => o.owned ?? 0) },
      user: { findUnique: vi.fn(async () => ({ id: 'u1', subscriptionTier: o.tier ?? 'free', subscriptionExpires: null })), updateMany: vi.fn(async (_a: unknown) => ({ count: 1 })) },
    },
    updateMany,
  };
}

describe('claimTrip: a trip planned before signing in joins the new account (launch review, 16 Dec)', () => {
  it('attaches an anonymous trip to the user who holds its edit key, and only while it has no owner', async () => {
    const { db, updateMany } = fakeDb();
    expect(await claimTrip(db as never, { tripId: 't1', userId: 'u1', key })).toEqual({ status: 200, body: { claimed: true } });
    expect(updateMany.mock.calls[0][0]).toEqual({ where: { id: 't1', userId: null }, data: { userId: 'u1' } });
  });
  it('needs the right edit key (403) and a real trip (404)', async () => {
    expect((await claimTrip(fakeDb().db as never, { tripId: 't1', userId: 'u1', key: 'wrong' })).status).toBe(403);
    expect((await claimTrip(fakeDb().db as never, { tripId: 't1', userId: 'u1', key: undefined })).status).toBe(403);
    expect((await claimTrip(fakeDb({ found: false }).db as never, { tripId: 't1', userId: 'u1', key })).status).toBe(404);
  });
  it('never moves a trip that already has an owner', async () => {
    const { db, updateMany } = fakeDb({ userId: 'someone' });
    expect(await claimTrip(db as never, { tripId: 't1', userId: 'u1', key })).toEqual({ status: 200, body: { claimed: false, reason: 'owned' } });
    expect(updateMany).not.toHaveBeenCalled();
    expect((await claimTrip(fakeDb({ userId: 'u1' }).db as never, { tripId: 't1', userId: 'u1', key })).body).toEqual({ claimed: true });
    expect((await claimTrip(fakeDb({ raced: true }).db as never, { tripId: 't1', userId: 'u1', key })).body).toEqual({ claimed: false, reason: 'owned' });
  });
  it('the free plan keeps one trip, as when planning; Plus and a Trip pass keep it anyway', async () => {
    const full = fakeDb({ owned: 1 });
    expect((await claimTrip(full.db as never, { tripId: 't1', userId: 'u1', key })).body).toEqual({ claimed: false, reason: 'limit' });
    expect(full.updateMany).not.toHaveBeenCalled();
    expect((await claimTrip(fakeDb({ owned: 3, tier: 'premium' }).db as never, { tripId: 't1', userId: 'u1', key })).body).toEqual({ claimed: true });
    expect((await claimTrip(fakeDb({ owned: 1, planner: { pass: true } }).db as never, { tripId: 't1', userId: 'u1', key })).body).toEqual({ claimed: true });
  });
  it('fills in where the traveller came from, only where nothing is stored yet (17 Dec)', async () => {
    const { db, updateMany } = fakeDb();
    const attribution = { first: { source: 'youtube', medium: 'shorts', campaign: 'launch' }, last: { source: 'google', medium: 'organic' } };
    expect((await claimTrip(db as never, { tripId: 't1', userId: 'u1', key, attribution })).body).toEqual({ claimed: true });
    const data = { firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', lastSource: 'google', lastMedium: 'organic' };
    expect(updateMany.mock.calls[1][0]).toEqual({ where: { id: 't1', firstSource: null }, data });
    expect(db.user.updateMany.mock.calls[0][0]).toEqual({ where: { id: 'u1', firstSource: null }, data });
  });
  it('stores no source when the claim did not move the trip', async () => {
    const { db } = fakeDb({ raced: true });
    await claimTrip(db as never, { tripId: 't1', userId: 'u1', key, attribution: { first: { source: 'reddit' }, last: { source: 'reddit' } } });
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });
});
