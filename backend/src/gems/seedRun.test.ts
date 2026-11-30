import { describe, expect, it } from 'vitest';
import { cityPairs } from './seedRun';

describe('seed routes', () => {
  it('links each city to its nearest neighbours once, never across the continent', () => {
    const pts = [{ lat: 50.85, lng: 4.35 }, { lat: 51.22, lng: 4.4 }, { lat: 52.37, lng: 4.9 }, { lat: 48.86, lng: 2.35 }, { lat: 38.72, lng: -9.14 }];
    const pairs = cityPairs(pts, 2, 700);
    const keys = pairs.map(([a, b]) => [pts.indexOf(a), pts.indexOf(b)].sort().join('-'));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('0-1');
    expect(keys.some((k) => k.includes('4'))).toBe(false); // Lisbon is over 700 km from all
  });
});

describe('seed within the free Google allowance (30 Nov)', () => {
  it('uses at most the monthly seed budget, and leaves room for real trips under Google free 1,000 per month', async () => {
    const { seedAllowance } = await import('./seedRun');
    expect(seedAllowance({ seedThisMonth: 0, allThisMonth: 0, monthly: 600 })).toBe(600);
    expect(seedAllowance({ seedThisMonth: 550, allThisMonth: 550, monthly: 600 })).toBe(50);
    // trips used 400 this month: seeding stops at 800 in total, so 200 stay free for travellers
    expect(seedAllowance({ seedThisMonth: 300, allThisMonth: 700, monthly: 600 })).toBe(100);
    expect(seedAllowance({ seedThisMonth: 0, allThisMonth: 900, monthly: 600 })).toBe(0);
    expect(seedAllowance({ seedThisMonth: 0, allThisMonth: 0, monthly: 5000 })).toBe(800);
  });
});
