import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeRoute } from './google';
import { calculateRoute } from './googleMaps';

vi.mock('./google', () => ({ computeRoute: vi.fn() }));
const stops = [{ location: 'Split', latitude: 43.5, longitude: 16.4 }, { location: 'Dubrovnik', latitude: 42.6, longitude: 18.1 }];

// 31 Dec: without a route the planner stored a random distance between 50 and 150 km per stop as if it were real.
describe('calculateRoute', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('gives no distance when the road is not known, never an invented one', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '');
    expect(await calculateRoute(stops)).toEqual({ totalDistance: 0, totalTime: 0 });
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'k');
    vi.mocked(computeRoute).mockRejectedValueOnce(new Error('down'));
    expect(await calculateRoute(stops)).toEqual({ totalDistance: 0, totalTime: 0 });
  });
  it('adds up the routed legs', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'k');
    vi.mocked(computeRoute).mockResolvedValueOnce({ legs: [{ meters: 100_000, seconds: 3600 }, { meters: 135_000, seconds: 7200 }] } as never);
    expect(await calculateRoute(stops)).toEqual({ totalDistance: 235, totalTime: 3 });
  });
});
