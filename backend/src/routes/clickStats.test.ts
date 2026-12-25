import { describe, expect, it, vi } from 'vitest';
import { buildClickStats, summariseClicks } from './clickStats';

const at = (iso: string) => new Date(iso);
const row = (partner: string, o: Partial<{ tripId: string; userId: string; internal: boolean; checked: boolean; createdAt: Date }> = {}) =>
  ({ partner, tripId: null, userId: null, internal: false, checked: true, createdAt: at('2026-12-26T10:00:00Z'), ...o });

describe('summariseClicks', () => {
  it('counts only checked clicks of real visitors; our own and the old unknown ones stand apart', () => {
    const s = summariseClicks(
      [
        row('booking'), row('booking'), row('tiqets'),
        row('booking', { internal: true }),
        row('airalo', { userId: 'team' }),
        row('airalo', { userId: 'test' }),
        row('airalo', { userId: 'real' }),
        row('booking', { checked: false }),
        row('booking', { checked: false, tripId: 'own-trip' }),
        row('safetywing', { checked: false, tripId: 'visitor-trip' }),
        row('safetywing', { checked: false, userId: 'team' }),
      ],
      { ownTripIds: new Set(['own-trip']), ownUserIds: new Set(['team', 'test']), since: at('2026-12-25T23:10:00Z') },
    );
    expect(s).toEqual({
      last7d: 4, byPartner: { booking: 2, tiqets: 1, airalo: 1 },
      since: '2026-12-25T23:10:00.000Z',
      unclassified7d: 3, unclassifiedByPartner: { booking: 2, safetywing: 1 }, unclassifiedOnOwnTrips7d: 1,
      own7d: 4,
    });
  });

  it('a click on a trip our scripts planned is not own by that alone: ad visitors land on exactly those trips', () => {
    const s = summariseClicks([row('booking', { tripId: 'own-trip' })], { ownTripIds: new Set(['own-trip']), ownUserIds: new Set(), since: null });
    expect(s.last7d).toBe(1);
    expect(s.own7d).toBe(0);
  });

  it('nothing measured yet: zeros and no start date', () => {
    expect(summariseClicks([], { ownTripIds: new Set(), ownUserIds: new Set(), since: null })).toEqual({
      last7d: 0, byPartner: {}, since: null, unclassified7d: 0, unclassifiedByPartner: {}, unclassifiedOnOwnTrips7d: 0, own7d: 0,
    });
  });
});

describe('buildClickStats', () => {
  it('reads the week\'s clicks, the first checked click, and who the trips and accounts belong to', async () => {
    const db = {
      affiliateClick: {
        findMany: vi.fn(async (_a: any) => [row('booking', { userId: 'u1' }), row('booking', { checked: false, tripId: 't1' }), row('viator', { userId: 'u2' })]),
        findFirst: vi.fn(async (_a: any) => ({ createdAt: at('2026-12-25T23:10:00Z') })),
      },
      trip: { findMany: vi.fn(async (_a: any) => [{ id: 't1' }]) },
      user: { findMany: vi.fn(async (_a: any) => [{ id: 'u1', email: 'boss@roamgem.com', isTeam: false }, { id: 'u2', email: 'ann@gmail.com', isTeam: false }]) },
    };
    const s = await buildClickStats(db as any, at('2026-12-27T12:00:00Z'));
    expect(db.affiliateClick.findMany.mock.calls[0][0].where.createdAt.gte.toISOString()).toBe('2026-12-20T12:00:00.000Z');
    expect(db.affiliateClick.findFirst.mock.calls[0][0]).toMatchObject({ where: { checked: true }, orderBy: { createdAt: 'asc' } });
    expect(db.trip.findMany.mock.calls[0][0].where).toEqual({ id: { in: ['t1'] }, internal: true });
    expect(s).toMatchObject({ last7d: 1, byPartner: { viator: 1 }, own7d: 1, unclassified7d: 1, unclassifiedOnOwnTrips7d: 1, since: '2026-12-25T23:10:00.000Z' });
  });
});
