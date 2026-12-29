import { describe, expect, it, vi } from 'vitest';
import { copyTrip } from './tripCopy';
import { editKeyMatches } from '../utils/edits';

function fakeDb(opts: { found?: boolean; user?: { subscriptionTier: string } | null; owned?: number; planner?: Record<string, unknown> } = {}) {
  const src = {
    id: 't1', userId: 'owner', startLocation: 'Madrid, Spain', destination: 'Brussels, Belgium',
    startDate: '2026-05-14', endDate: '2026-05-18', days: 4, budget: 900, travelStyle: 'balanced', priorities: '[]',
    totalCost: 500, totalDistance: 1600, stops: '[]', highlights: '[]', tips: '[]', weather: '[]', hiddenGems: '[]',
    fromTemplate: null, createdAt: new Date(),
    planner: JSON.stringify({ overnights: ['Burgos'], editKeyHash: 'secret-of-the-owner', ...opts.planner }),
    itineraryDays: [{ id: 'd1', tripId: 't1', day: 1, activities: [{ id: 'a1', tripDayId: 'd1', slot: 'morning', time: '09:00', activity: 'Walk', location: 'Burgos', description: 'x', estimatedCost: 0, notes: '' }] }],
  };
  const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'copy1', ...data }));
  const db = {
    trip: { findUnique: vi.fn(async () => (opts.found === false ? null : src)), create, count: vi.fn(async () => opts.owned ?? 0) },
    user: { findUnique: vi.fn(async () => (opts.user === undefined ? { subscriptionTier: 'free' } : opts.user)) },
  };
  return { db, create };
}

describe('copyTrip', () => {
  it('copies the plan, its days and activities into a new trip with a fresh edit key', async () => {
    const { db, create } = fakeDb();
    const out = await copyTrip(db as never, { tripId: 't1', userId: 'u2' });
    expect(out.tripId).toBe('copy1');
    const data = create.mock.calls[0][0].data as Record<string, unknown> & { itineraryDays: { create: { day: number; activities: { create: { activity: string }[] } }[] } };
    expect(data.userId).toBe('u2');
    expect(data.destination).toBe('Brussels, Belgium');
    expect(data.fromTemplate).toBe('copy:t1');
    expect(data.itineraryDays.create[0].day).toBe(1);
    expect(data.itineraryDays.create[0].activities.create[0].activity).toBe('Walk');
    const planner = JSON.parse(String(data.planner));
    expect(planner.overnights).toEqual(['Burgos']);
    expect(planner.editKeyHash).not.toBe('secret-of-the-owner');
    expect(editKeyMatches(planner.editKeyHash, out.editKey)).toBe(true);
    expect(out.notKept).toBeUndefined();
  });

  it('marks a copy made by our own scripts as internal, a visitor\'s copy not (22 Dec)', async () => {
    const { db, create } = fakeDb();
    await copyTrip(db as never, { tripId: 't1' });
    await copyTrip(db as never, { tripId: 't1', internal: true });
    expect(create.mock.calls.map((c) => c[0].data.internal)).toEqual([false, true]);
  });

  it('a visitor without an account gets a copy owned by no one, changed with its edit key', async () => {
    const { db, create } = fakeDb();
    await copyTrip(db as never, { tripId: 't1' });
    expect(create.mock.calls[0][0].data.userId).toBeNull();
  });

  it('the free plan keeps one trip: a copy beyond it is shown but not kept', async () => {
    const { db, create } = fakeDb({ owned: 1 });
    const out = await copyTrip(db as never, { tripId: 't1', userId: 'u2' });
    expect(create.mock.calls[0][0].data.userId).toBeNull();
    expect(out.notKept).toBe(true);
  });

  it('a Trip pass bought for the original does not unlock the copy', async () => {
    const { db, create } = fakeDb({ planner: { pass: true } });
    await copyTrip(db as never, { tripId: 't1', userId: 'u2' });
    expect(JSON.parse(String(create.mock.calls[0][0].data.planner)).pass).toBeUndefined();
  });

  it('an activity book bought for the original does not unlock the copy (29 Dec)', async () => {
    const { db, create } = fakeDb({ planner: { kidsBook: true } });
    await copyTrip(db as never, { tripId: 't1' });
    expect(JSON.parse(String(create.mock.calls[0][0].data.planner)).kidsBook).toBeUndefined();
  });

  it('a trip still being written cannot be copied yet (409)', async () => {
    const { db, create } = fakeDb({ planner: { planning: true } });
    await expect(copyTrip(db as never, { tripId: 't1' })).rejects.toMatchObject({ status: 409 });
    expect(create).not.toHaveBeenCalled();
  });

  it('a missing trip is a 404', async () => {
    const { db } = fakeDb({ found: false });
    await expect(copyTrip(db as never, { tripId: 'nope' })).rejects.toMatchObject({ status: 404 });
  });
});
