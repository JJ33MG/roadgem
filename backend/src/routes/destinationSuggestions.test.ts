// 22 Dec: the planner's suggestions put Europe first: the famous areas (lakes, coasts, regions), then Google's towns
// with the European ones before the American ones. Still one Google call per new text, none for a repeat.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCitySuggestions } from '../utils/google';

const google = vi.hoisted(() => ({ autocompleteCities: vi.fn(async (_q: string, _k: string, _l?: string): Promise<string[]> => []) }));
vi.mock('../utils/google', async (orig) => ({ ...(await orig<object>()), autocompleteCities: google.autocompleteCities }));
vi.mock('../utils/prisma', () => ({ prisma: {} }));
import destinations from './destinations';

describe('GET /api/destinations/suggestions', () => {
  let url = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    google.autocompleteCities.mockReset();
    process.env.GOOGLE_MAPS_API_KEY = 'k';
    const app = express();
    app.use('/api/destinations', destinations);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/destinations/suggestions`;
  });
  afterEach(() => server.close());
  const ask = async (q: string) => (await (await fetch(`${url}?query=${encodeURIComponent(q)}`)).json()) as string[];

  it('Lake Como: the Italian lake first, before the town in New Jersey', async () => {
    google.autocompleteCities.mockResolvedValue(['Lake Como, NJ, USA', 'Como, Province of Como, Italy']);
    const r = await ask('Lake Como');
    expect(r[0]).toBe('Lake Como, Italy');
    expect(r).toContain('Lake Como, NJ, USA');
    expect(r.length).toBeLessThanOrEqual(5);
  });

  it('Cinque Terre and Lake Bled are suggested though Google knows no town by that name', async () => {
    google.autocompleteCities.mockResolvedValue([]);
    expect(await ask('Cinque Terre')).toEqual(['Cinque Terre, Italy']);
    expect(await ask('Lake Bled')).toEqual(['Lake Bled, Slovenia']);
  });

  it('a town still comes from Google', async () => {
    google.autocompleteCities.mockResolvedValue(['Ghent, Belgium']);
    expect(await ask('Ghent')).toEqual(['Ghent, Belgium']);
  });

  it('asks Google once for the same text; an empty answer is never kept', async () => {
    google.autocompleteCities.mockResolvedValue(['Dolomites thing, Italy']);
    await ask('Dolomit');
    await ask('dolomit ');
    expect(google.autocompleteCities).toHaveBeenCalledTimes(1);
    google.autocompleteCities.mockResolvedValue([]);
    await ask('Zzyzx');
    await ask('Zzyzx');
    expect(google.autocompleteCities).toHaveBeenCalledTimes(3);
  });

  it('a Google failure still gives the areas', async () => {
    google.autocompleteCities.mockRejectedValue(new Error('quota'));
    expect(await ask('Lake Garda')).toEqual(['Lake Garda, Italy']);
  });
});

describe('parseCitySuggestions: Google towns, European first', () => {
  it('puts places far from Europe after the European ones, keeping Google\'s order otherwise', () => {
    const data = {
      suggestions: [
        { placePrediction: { text: { text: 'Lake Como, NJ, USA' }, distanceMeters: 6_400_000 } },
        { placePrediction: { text: { text: 'Como, Province of Como, Italy' }, distanceMeters: 450_000 } },
        { placePrediction: { text: { text: 'Comodoro Rivadavia, Argentina' }, distanceMeters: 12_000_000 } },
        { placePrediction: { text: { text: 'Comoros' } } },
        { placePrediction: { text: { text: 'Comănești, Romania' }, distanceMeters: 1_300_000 } },
      ],
    };
    expect(parseCitySuggestions(data)).toEqual(['Como, Province of Como, Italy', 'Comoros', 'Comănești, Romania', 'Lake Como, NJ, USA', 'Comodoro Rivadavia, Argentina']);
    expect(parseCitySuggestions({})).toEqual([]);
  });
});
