import { describe, expect, it } from 'vitest';
import { maskEmail, userBreakdown } from './userBreakdown';

describe('who the RoamGem users are (Jarne, 12 Dec: "why 7 users before launch?")', () => {
  const at = new Date('2026-12-05T10:00:00Z');
  const u = (email: string, extra: Record<string, unknown> = {}) => ({ email, isTeam: false, subscriptionTier: 'free', createdAt: at, _count: { trips: 1 }, ...extra });

  it('masks every address so the Brain never shows a full one', () => {
    expect(maskEmail('jarne@gmail.com')).toBe('j***@gmail.com');
    expect(maskEmail('x')).toBe('***');
  });

  it('sorts accounts into team, test and real visitors', () => {
    const r = userBreakdown([
      u('owner@gmail.com'),
      u('team@roamgem.com'),
      u('qa+1@example.com'),
      u('roamgem-test-3@test.dev'),
      u('anna@outlook.com', { isTeam: true }),
      u('delivered@resend.dev'),
      u('visitor@gmx.de', { _count: { trips: 2 }, subscriptionTier: 'premium' }),
    ], 'owner@gmail.com');
    expect(r.counts).toEqual({ team: 3, test: 3, real: 1 });
    expect(r.list.find((x) => x.email === 'v***@gmx.de')).toEqual({ email: 'v***@gmx.de', since: '2026-12-05', trips: 2, plus: true, kind: 'real' });
    expect(JSON.stringify(r)).not.toMatch(/owner@|visitor@/);
  });
});
