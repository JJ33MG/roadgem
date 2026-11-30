// 30 Nov: "Split" without a country found a place called Split in Berlin, so the planning map drew Munich → Berlin.
// A city by that name now wins; other places (lakes, parks) still work through the plain search.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { query: string; cities?: boolean }[] = [];
const results: Record<string, { lat: number; lng: number }[]> = {};
vi.mock('../utils/google', async (orig) => ({
  ...(await orig<typeof import('../utils/google')>()),
  searchText: async (query: string, _key: string, opts: { cities?: boolean } = {}) => {
    calls.push({ query, cities: opts.cities });
    return results[`${opts.cities ? 'city' : 'any'}:${query}`] ?? [];
  },
}));

describe('geocode', () => {
  beforeEach(() => { calls.length = 0; process.env.GOOGLE_MAPS_API_KEY = 'k'; });

  it('takes the city when a city has that name (Split, Croatia, not a place in Berlin)', async () => {
    results['city:Split'] = [{ lat: 43.51, lng: 16.44 }];
    results['any:Split'] = [{ lat: 52.5, lng: 13.39 }];
    const { geocode } = await import('./route');
    expect(await geocode('Split')).toEqual({ lat: 43.51, lng: 16.44 });
    expect(calls[0]).toEqual({ query: 'Split', cities: true });
  });

  it('falls back to any place when no city has the name (a lake, a park)', async () => {
    results['any:Lake Garda'] = [{ lat: 45.6, lng: 10.63 }];
    const { geocode } = await import('./route');
    expect(await geocode('Lake Garda')).toEqual({ lat: 45.6, lng: 10.63 });
  });
});
