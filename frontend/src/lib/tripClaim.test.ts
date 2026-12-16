import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ post: vi.fn(async (..._a: unknown[]) => ({ data: { claimed: true } })) }));
vi.mock('./apiClient', async (orig) => { const m = await orig<typeof import('./apiClient')>(); return { ...m, apiClient: { ...m.apiClient, post: api.post } }; });
import { claimHeldTrips, heldEditKeys, saveEditKey } from './tripEdits';

describe('trips planned before signing in join the account (launch review, 16 Dec)', () => {
  beforeEach(() => { localStorage.clear(); api.post.mockClear(); });

  it('finds every edit key this browser holds', () => {
    saveEditKey('t1', 'k1');
    saveEditKey('t2', 'k2');
    localStorage.setItem('other', 'x');
    expect(heldEditKeys().sort((a, b) => a.tripId.localeCompare(b.tripId))).toEqual([{ tripId: 't1', key: 'k1' }, { tripId: 't2', key: 'k2' }]);
  });

  it('claims each with its key, and never fails the sign-in when a claim fails', async () => {
    saveEditKey('t1', 'k1');
    saveEditKey('t2', 'k2');
    api.post.mockRejectedValueOnce(new Error('403'));
    await expect(claimHeldTrips()).resolves.toBeUndefined();
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(api.post).toHaveBeenCalledWith('/trips/t1/claim', {}, { headers: { 'x-edit-key': 'k1' } });
  });
});
