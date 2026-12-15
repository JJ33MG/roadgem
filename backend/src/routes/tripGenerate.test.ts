// Planning a trip (launch review, 15 Dec): a plan that comes back with fewer than 2 stops is no road trip; it is
// refused with the usual "not available" answer and never stored.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  trip: { create: vi.fn(async (_a: unknown) => ({ id: 'trip1' })), count: vi.fn(async (_a: unknown) => 0), update: vi.fn() },
  user: { findUnique: vi.fn(async (_a: unknown) => null) },
}));
const claude = vi.hoisted(() => ({ generateTripSkeleton: vi.fn(), generateExperiences: vi.fn(), generateTripDay: vi.fn() }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
vi.mock('../utils/claude', () => claude);
vi.mock('../utils/weather', () => ({ getWeather: vi.fn(async () => []) }));
import tripsRouter from './trips';

const body = { startLocation: 'Ghent', destination: 'Lyon', startDate: '2027-06-01', endDate: '2027-06-03', budget: 800, travelStyle: 'balanced', priorities: [], transportType: 'own_car' };

describe('POST /api/trips/generate', () => {
  let url = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    const app = express();
    app.use(express.json());
    app.use('/api/trips', tripsRouter);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/trips/generate`;
  });
  afterEach(() => server.close());

  it('refuses a plan with fewer than 2 stops and stores nothing', async () => {
    claude.generateTripSkeleton.mockResolvedValue({ stops: [{ location: 'Ghent', latitude: 51, longitude: 3.7 }], overnights: ['Ghent', 'Ghent'], totalCost: 0, highlights: [], tips: [] });
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect(r.status).toBe(502);
    expect(((await r.json()) as { error: string }).error).toBe('Trip planning is not available right now. Please try again later.');
    expect(db.trip.create).not.toHaveBeenCalled();
  });
});
