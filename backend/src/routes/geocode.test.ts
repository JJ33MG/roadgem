// 30 Nov: "Split" without a country found a place called Split in Berlin, so the planning map drew Munich → Berlin.
// A city by that name now wins; other places (lakes, parks) still work through the plain search.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
const results: Record<string, { lat: number; lng: number }[]> = {};
const cities: Record<string, string[]> = { Split: ['Split, Croatia', 'Splitter, Germany'], Lake: [] };
vi.mock('../utils/google', async (orig) => ({
  ...(await orig<typeof import('../utils/google')>()),
  autocompleteCities: async (input: string) => cities[input] ?? [],
  searchText: async (query: string) => { calls.push(query); return results[query] ?? []; },
}));

describe('geocode', () => {
  beforeEach(() => { calls.length = 0; process.env.GOOGLE_MAPS_API_KEY = 'k'; });

  it('takes the best-known city by that name (Split, Croatia, not a place called Split in Berlin)', async () => {
    results['Split, Croatia'] = [{ lat: 43.51, lng: 16.44 }];
    results['Split'] = [{ lat: 52.5, lng: 13.39 }];
    const { geocode } = await import('./route');
    expect(await geocode('Split')).toEqual({ lat: 43.51, lng: 16.44 });
    expect(calls).toEqual(['Split, Croatia']);
  });

  it('falls back to any place when no city has the name (a lake, a park)', async () => {
    results['Lake Bohinj'] = [{ lat: 46.28, lng: 13.86 }];
    const { geocode } = await import('./route');
    expect(await geocode('Lake Bohinj')).toEqual({ lat: 46.28, lng: 13.86 });
  });

  it('a famous area from the suggestions is its town, without asking Google (22 Dec)', async () => {
    const { geocode } = await import('./route');
    expect(await geocode('Lake Como, Italy')).toEqual({ lat: 45.8081, lng: 9.0852 });
    expect(await geocode('Cinque Terre, Italy')).toEqual({ lat: 44.1025, lng: 9.8241 });
    expect(calls).toEqual([]);
  });
});
