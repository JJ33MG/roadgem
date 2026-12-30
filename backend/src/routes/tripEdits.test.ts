import { describe, expect, it, vi } from 'vitest';
import { editTrip, repairRestDayGems } from './tripEdits';
import { newEditKey } from '../utils/edits';

function fakeDb(userId: string | null, hash: string, opts: { stale?: boolean; planner?: Record<string, unknown>; hiddenGems?: string } = {}) {
  const trip = {
    id: 't1', userId, days: 2, endDate: '2026-12-03', hiddenGems: opts.hiddenGems ?? null,
    stops: JSON.stringify([{ location: 'Madrid, Spain' }, { location: 'Burgos, Spain' }, { location: 'Bordeaux, France' }]),
    planner: JSON.stringify(opts.planner ? { ...opts.planner, editKeyHash: hash } : { overnights: ['Burgos', 'Bordeaux'], editKeyHash: hash }),
  };
  // The write only lands when the planner is still the one that was read (another edit did not slip in).
  const update = vi.fn(async ({ where, data }: { where: { planner: string }; data: Record<string, unknown> }) => ({ count: opts.stale || where.planner !== trip.planner ? 0 : 1, data }));
  const db = {
    trip: { findUnique: vi.fn(async () => trip), updateMany: update },
    tripDay: { updateMany: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  };
  return { db, update };
}

describe('editTrip', () => {
  it('refuses a wrong or missing key with 403 and changes nothing', async () => {
    const { hash } = newEditKey();
    const { db, update } = fakeDb(null, hash);
    await expect(editTrip(db as never, { tripId: 't1', edit: { type: 'hideGem', placeId: 'p' }, key: 'nope' })).rejects.toMatchObject({ status: 403 });
    await expect(editTrip(db as never, { tripId: 't1', edit: { type: 'hideGem', placeId: 'p' } })).rejects.toMatchObject({ status: 403 });
    expect(update).not.toHaveBeenCalled();
  });

  it('applies the change with the right key, or for the signed-in owner', async () => {
    const { key, hash } = newEditKey();
    const a = fakeDb(null, hash);
    await editTrip(a.db as never, { tripId: 't1', edit: { type: 'night', day: 1, stopIndex: 2 }, key });
    expect(JSON.parse(String(a.update.mock.calls[0][0].data.planner)).overnights).toEqual(['Bordeaux, France', 'Bordeaux']);
    const b = fakeDb('u1', hash);
    await editTrip(b.db as never, { tripId: 't1', edit: { type: 'hideGem', placeId: 'p' }, userId: 'u1' });
    expect(JSON.parse(String(b.update.mock.calls[0][0].data.planner)).hiddenGems).toEqual(['p']);
  });

  it('a rest day adds one day to the trip and its end date', async () => {
    const { key, hash } = newEditKey();
    const { db, update } = fakeDb(null, hash);
    await editTrip(db as never, { tripId: 't1', edit: { type: 'restDay', afterDay: 1 }, key });
    expect(update.mock.calls[0][0].data).toMatchObject({ days: 3, endDate: '2026-12-04' });
    expect(db.tripDay.create).toHaveBeenCalled();
  });

  it('a rest day moves the gems and the flagged days after it along (30 Dec: Plitvice showed a trail in Sibenik)', async () => {
    const { key, hash } = newEditKey();
    const { db, update } = fakeDb(null, hash, {
      planner: { overnights: ['Burgos', 'Bordeaux'], failedDays: [2], longDays: [{ day: 1, km: 400 }, { day: 2, km: 500 }] },
      hiddenGems: JSON.stringify([{ name: 'A', day: 1 }, { name: 'B', day: 2 }, { name: 'C' }]),
    });
    await editTrip(db as never, { tripId: 't1', edit: { type: 'restDay', afterDay: 1 }, key });
    const { where, data } = update.mock.calls[0][0] as { where: Record<string, unknown>; data: Record<string, unknown> };
    expect(JSON.parse(String(data.hiddenGems))).toEqual([{ name: 'A', day: 1 }, { name: 'B', day: 3 }, { name: 'C' }]);
    expect(JSON.parse(String(data.planner))).toMatchObject({ failedDays: [3], longDays: [{ day: 1, km: 400 }, { day: 3, km: 500 }], restGems: true });
    // A gem added in another tab meanwhile is not lost: the write asks for the gems that were read.
    expect(where.hiddenGems).toBeTypeOf('string');
  });

  it('refuses a change made on an outdated plan (two tabs) and adds no day', async () => {
    const { key, hash } = newEditKey();
    const { db } = fakeDb(null, hash, { stale: true });
    await expect(editTrip(db as never, { tripId: 't1', edit: { type: 'restDay', afterDay: 1 }, key })).rejects.toMatchObject({ status: 409 });
    expect(db.tripDay.create).not.toHaveBeenCalled();
    expect(db.tripDay.updateMany).not.toHaveBeenCalled();
  });

  it('switching to the toll-free route is for Plus: 403 for the free plan, saved for Plus', async () => {
    const { key, hash } = newEditKey();
    const a = fakeDb(null, hash, { planner: { route: 'F', legs: [], alt: { route: 'T', legs: [], tollFree: true } } });
    await expect(editTrip(a.db as never, { tripId: 't1', edit: { type: 'route' }, key })).rejects.toMatchObject({ status: 403, message: 'The cheapest route comes with Plus.' });
    expect(a.update).not.toHaveBeenCalled();
    await editTrip(a.db as never, { tripId: 't1', edit: { type: 'route' }, key, premium: true });
    expect(a.update).toHaveBeenCalled();
  });
});

describe('repairRestDayGems (trips with a rest day from before 30 Dec)', () => {
  const REST = 'No driving today. Sleep in and explore at your own pace.';
  const db = (planner: Record<string, unknown>) => {
    const updateMany = vi.fn(async (_: { where: Record<string, unknown>; data: Record<string, unknown> }) => ({ count: 1 }));
    const trip = {
      id: 't1', days: 5, planner: JSON.stringify(planner),
      hiddenGems: JSON.stringify([{ name: 'A', day: 1 }, { name: 'B', day: 2 }, { name: 'C', day: 3 }, { name: 'own', day: 2, added: true }]),
      itineraryDays: [{ day: 2 }, { day: 4 }],
    };
    return { updateMany, db: { trip: { findMany: vi.fn(async (_: unknown) => [trip]), updateMany } } };
  };

  it('puts each gem on the driving day it was found for; a gem the traveller added stays', async () => {
    const f = db({ overnights: [] });
    expect(await repairRestDayGems(f.db as never)).toBe(1);
    expect(JSON.stringify(f.db.trip.findMany.mock.calls[0][0])).toContain(REST);
    const { data } = f.updateMany.mock.calls[0][0];
    // Days 2 and 4 are rest days: the old days 1, 2 and 3 are now 1, 3 and 5.
    expect(JSON.parse(String(data.hiddenGems)).map((g: { day: number }) => g.day)).toEqual([1, 3, 5, 2]);
    expect(JSON.parse(String(data.planner)).restGems).toBe(true);
  });

  it('never moves the same gems twice', async () => {
    const f = db({ restGems: true });
    expect(await repairRestDayGems(f.db as never)).toBe(0);
    expect(f.updateMany).not.toHaveBeenCalled();
  });
});
