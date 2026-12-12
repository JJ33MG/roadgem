// The gem rating API (12 Dec): signed-in travellers rate; anyone reads totals; the Brain reads the flagged list.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/prisma', () => ({ prisma: {} }));
const svc = vi.hoisted(() => ({
  MIN_RATINGS: 3,
  reportNote: vi.fn(async () => ({ reported: true })),
  hideNote: vi.fn(async () => ({ hidden: true })),
  rateGem: vi.fn(async () => ({ mine: { recommend: true, note: '', noteStatus: 'none' }, id: 'r1' })),
  removeRating: vi.fn(async () => ({ removed: true })),
  ratingsFor: vi.fn(async () => ({ p1: { count: 3, recommendPct: 100, notes: [], mine: null, canRate: false } })),
  flaggedGems: vi.fn(async () => [{ placeId: 'p9', name: 'Bad', count: 4, recommendPct: 25, notes: [] }]),
  checkPendingNotes: vi.fn(async () => ({ checked: 0 })),
}));
vi.mock('../community/ratings', () => svc);
import { gemRatingsRouter } from './gemRatings';
import { signToken } from '../utils/jwt';
import { errorHandler } from '../middleware/errors';

describe('gem ratings API', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  const auth = (userId = 'u1') => ({ authorization: `Bearer ${signToken({ userId })}`, 'content-type': 'application/json' });

  beforeEach(() => {
    process.env.STATS_TOKEN = 'tok-for-tests-123';
    const app = express();
    app.use(express.json());
    app.use('/api/community', gemRatingsRouter({} as never));
    app.use(errorHandler);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/community`;
    vi.clearAllMocks();
  });
  afterEach(() => server.close());

  it('rating needs an account', async () => {
    const res = await fetch(`${base}/gem-ratings/p1`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tripId: 't1', recommend: true }) });
    expect(res.status).toBe(401);
    expect(svc.rateGem).not.toHaveBeenCalled();
  });

  it('saves the rating of the signed-in traveller, with the device\'s edit key', async () => {
    const res = await fetch(`${base}/gem-ratings/p1`, { method: 'PUT', headers: { ...auth(), 'x-edit-key': 'k' }, body: JSON.stringify({ tripId: 't1', recommend: true, note: 'Nice' }) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ mine: { recommend: true, note: '', noteStatus: 'none' }, id: 'r1' });
    expect(svc.rateGem).toHaveBeenCalledWith({}, { userId: 'u1', tripId: 't1', placeId: 'p1', recommend: true, note: 'Nice', editKey: 'k' });
  });

  it('limits how many ratings one traveller sends in an hour', async () => {
    let last = 0;
    for (let i = 0; i < 31; i++) {
      last = (await fetch(`${base}/gem-ratings/p1`, { method: 'PUT', headers: auth('busy'), body: JSON.stringify({ tripId: 't1', recommend: true }) })).status;
    }
    expect(last).toBe(429);
  });

  it('takes a rating back', async () => {
    const res = await fetch(`${base}/gem-ratings/p1`, { method: 'DELETE', headers: auth() });
    expect(await res.json()).toEqual({ removed: true });
    expect(svc.removeRating).toHaveBeenCalledWith({}, 'u1', 'p1');
  });

  it('reads totals for anyone, and passes the viewer and trip when known', async () => {
    const anon = await fetch(`${base}/gem-ratings?placeIds=p1,p2`);
    expect(anon.status).toBe(200);
    expect(svc.ratingsFor).toHaveBeenLastCalledWith({}, { placeIds: ['p1', 'p2'], viewerId: null, tripId: undefined, editKey: undefined });
    await fetch(`${base}/gem-ratings?placeIds=p1&tripId=t1`, { headers: auth('u7') });
    expect(svc.ratingsFor).toHaveBeenLastCalledWith({}, { placeIds: ['p1'], viewerId: 'u7', tripId: 't1', editKey: undefined });
  });

  it('anyone can report a note with a reason, and the team hears it', async () => {
    const res = await fetch(`${base}/gem-ratings/r1/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason: 'hateful', note: 'rude' }) });
    expect(await res.json()).toEqual({ reported: true });
    expect(svc.reportNote).toHaveBeenCalledWith({}, { ratingId: 'r1', reason: 'hateful', note: 'rude', reporterId: null, email: '' }, expect.any(Function));
  });

  it('the team can take a note down (stats token)', async () => {
    expect((await fetch(`${base}/gem-ratings/r1/hide`, { method: 'POST' })).status).toBe(401);
    const ok = await fetch(`${base}/gem-ratings/r1/hide`, { method: 'POST', headers: { 'x-stats-token': 'tok-for-tests-123' } });
    expect(await ok.json()).toEqual({ hidden: true });
    expect(svc.hideNote).toHaveBeenCalledWith({}, 'r1');
  });

  it('the flagged list is for the Brain only (stats token)', async () => {
    expect((await fetch(`${base}/gem-ratings/flagged`)).status).toBe(401);
    expect((await fetch(`${base}/gem-ratings/flagged`, { headers: { 'x-stats-token': 'wrong' } })).status).toBe(401);
    const ok = await fetch(`${base}/gem-ratings/flagged`, { headers: { 'x-stats-token': 'tok-for-tests-123' } });
    expect(await ok.json()).toEqual({ minRatings: 3, flagged: [{ placeId: 'p9', name: 'Bad', count: 4, recommendPct: 25, notes: [] }] });
  });
});
