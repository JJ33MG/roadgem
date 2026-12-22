// Planning a trip (launch review, 15 Dec): a plan that comes back with fewer than 2 stops is no road trip; it is
// refused with the usual "not available" answer and never stored.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  trip: { create: vi.fn(async (_a: unknown) => ({ id: 'trip1' })), count: vi.fn(async (_a: unknown) => 0), update: vi.fn(), findUnique: vi.fn(async (_a: unknown) => null) },
  user: { findUnique: vi.fn(async (_a: unknown) => null) },
}));
const claude = vi.hoisted(() => ({ generateTripSkeleton: vi.fn(), generateExperiences: vi.fn(), generateTripDay: vi.fn() }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
vi.mock('../utils/claude', () => claude);
const ext = vi.hoisted(() => ({
  getWeather: vi.fn(async (..._a: unknown[]) => []),
  routeLine: vi.fn(async (..._a: unknown[]) => ({ points: [], encoded: '', legs: [] as { km: number; hours: number; countries: { code: string; km: number }[] }[] })),
}));
vi.mock('../utils/weather', () => ({ getWeather: ext.getWeather, weatherForTrip: () => [] }));
vi.mock('../utils/routeGems', async (orig) => ({ ...(await orig<object>()), routeLine: ext.routeLine }));
vi.mock('../utils/googleMaps', () => ({ calculateRoute: vi.fn(async () => ({ totalDistance: 300 })) }));
vi.mock('../utils/dayGems', async (orig) => ({ ...(await orig<object>()), findDayGems: vi.fn(async () => []) }));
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

  it('stores where the planner came from, sent by the site in x-rg-src (17 Dec)', async () => {
    claude.generateTripSkeleton.mockResolvedValue({ stops: [{ location: 'Ghent', latitude: 51, longitude: 3.7 }, { location: 'Lyon', latitude: 45.7, longitude: 4.8 }], overnights: ['Lyon', 'Lyon'], totalCost: 0, highlights: [], tips: [] });
    claude.generateTripDay.mockResolvedValue({ day: 1, activities: [] });
    claude.generateExperiences.mockResolvedValue([]);
    const src = encodeURIComponent(JSON.stringify({ first: { source: 'youtube', medium: 'shorts', campaign: 'launch', landing: '/' }, last: { source: 'reddit', medium: 'social', referrer: 'www.reddit.com' } }));
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-rg-src': src }, body: JSON.stringify(body) });
    expect(r.status).toBe(200);
    expect(db.trip.create.mock.calls[0][0]).toMatchObject({
      data: { firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstLanding: '/', lastSource: 'reddit', lastMedium: 'social', lastReferrer: 'www.reddit.com' },
    });
  });

  // 22 Dec: an area chosen from the suggestions ("Cinque Terre, Italy") is no town: the road goes to its town.
  it('plans a trip to an area: a stop named after it drives to its town, the weather is that town\'s', async () => {
    claude.generateTripSkeleton.mockResolvedValue({
      stops: [{ location: 'Ghent', latitude: 51.05, longitude: 3.72 }, { location: 'Cinque Terre', latitude: null, longitude: null }],
      overnights: ['Cinque Terre', 'Cinque Terre'], totalCost: 0, highlights: [], tips: [],
    });
    claude.generateTripDay.mockResolvedValue({ day: 1, activities: [] });
    claude.generateExperiences.mockResolvedValue([]);
    ext.routeLine.mockResolvedValueOnce({ points: [], encoded: 'abc', legs: [{ km: 1180, hours: 12, countries: [{ code: 'BE', km: 100 }, { code: 'FR', km: 700 }, { code: 'IT', km: 380 }] }] });
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, destination: 'Cinque Terre, Italy' }) });
    expect(r.status).toBe(200);
    expect(ext.routeLine.mock.calls[0][0]).toEqual([
      { lat: 51.05, lng: 3.72, label: 'Ghent' },
      { lat: 44.1025, lng: 9.8241, label: 'La Spezia, Italy' },
    ]);
    expect(ext.getWeather.mock.calls[0][0]).toBe('La Spezia, IT');
    const stored = db.trip.create.mock.calls[0][0] as { data: { destination: string; stops: string; totalDistance: number } };
    expect(stored.data.destination).toBe('Cinque Terre, Italy');
    expect(stored.data.totalDistance).toBe(1180);
    expect(JSON.parse(stored.data.stops)[1]).toMatchObject({ location: 'Cinque Terre', latitude: 44.1025, longitude: 9.8241 });
  });
});

// Live check 22 Dec: a January trip showed "Grand Tour of Switzerland - Foto Spot Furka" (the Furka pass is closed then).
describe('GET /api/trips/:id leaves out gems on a closed pass', () => {
  let server: ReturnType<express.Express['listen']>;
  let base = '';
  beforeEach(() => {
    const app = express();
    app.use('/api/trips', tripsRouter);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/trips`;
  });
  afterEach(() => server.close());

  const tripOn = (startDate: string, endDate: string) => ({
    id: 't-furka', userId: null, destination: 'Lake Como', startDate, endDate, days: 3, totalCost: 0, totalDistance: 1000, createdAt: new Date('2026-12-20'),
    stops: JSON.stringify([{ location: 'Amsterdam', latitude: 52.37, longitude: 4.9 }, { location: 'Como', latitude: 45.81, longitude: 9.08 }]),
    highlights: '[]', tips: '[]', weather: '[]', planner: JSON.stringify({ planning: false, gemsEnabled: true }), itineraryDays: [],
    hiddenGems: JSON.stringify([
      { name: 'Grand Tour of Switzerland - Foto Spot Furka', latitude: 46.5763, longitude: 8.3809, category: 'viewpoint', day: 2 },
      { name: 'Rheinfall', latitude: 47.6779, longitude: 8.6155, category: 'nature', day: 1 },
    ]),
  });

  it('in January the Furka photo spot is gone, in July it is there', async () => {
    db.trip.findUnique.mockResolvedValueOnce(tripOn('2027-01-12', '2027-01-15') as never);
    const wr = await fetch(`${base}/t-furka`); if (!wr.ok) throw new Error(await wr.text());
    const winter = (await wr.json()) as { hiddenGems: { name: string }[]; lockedGems?: number };
    const names = JSON.stringify(winter);
    expect(names).not.toContain('Furka');
    db.trip.findUnique.mockResolvedValueOnce(tripOn('2027-07-12', '2027-07-15') as never);
    const summer = JSON.stringify(await (await fetch(`${base}/t-furka`)).json());
    expect(summer).toContain('Rheinfall');
    expect(summer.includes('Furka') || /"lockedGems":2/.test(summer)).toBe(true);
  });
});
