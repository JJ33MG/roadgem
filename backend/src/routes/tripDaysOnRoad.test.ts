// Live check 22 Dec, trip cmxz19lqy009ob39sfn50aktx (Munich → Como, 15–17 Jun 2027, car, hotel, 2 travellers): the
// road went over the Arlberg and through Switzerland, the day-2 text "via Brenner Pass" to "Riva del Garda". The day
// texts are now written along the routed road and checked against it; the tips naming the Brenner are dropped.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../utils/fixtures/munichComo.json';
import { decodePolyline } from '../utils/routeGems';

const db = vi.hoisted(() => ({
  trip: { create: vi.fn(async (_a: unknown) => ({ id: 'trip1' })), count: vi.fn(async (_a: unknown) => 0), update: vi.fn(async (_a: unknown) => ({})), findUnique: vi.fn(async (_a: unknown): Promise<unknown> => null) },
  tripDay: { create: vi.fn(async (_a: unknown) => ({})) },
  user: { findUnique: vi.fn(async (_a: unknown) => null) },
}));
const claude = vi.hoisted(() => ({ generateTripSkeleton: vi.fn(), generateExperiences: vi.fn(async () => []), generateTripDay: vi.fn() }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
vi.mock('../utils/claude', () => claude);
const ext = vi.hoisted(() => ({ routeLine: vi.fn() }));
vi.mock('../utils/weather', () => ({ getWeather: vi.fn(async () => []), weatherForTrip: () => [] }));
vi.mock('../utils/routeGems', async (orig) => ({ ...(await orig<object>()), routeLine: ext.routeLine }));
vi.mock('../utils/dayGems', async (orig) => ({ ...(await orig<object>()), findDayGems: vi.fn(async () => []) }));
vi.mock('../utils/commonsPhoto', async (orig) => ({ ...(await orig<object>()), commonsPhotoNear: vi.fn(async () => null) }));
const goog = vi.hoisted(() => ({ searchNearby: vi.fn(), searchText: vi.fn() }));
vi.mock('../utils/google', async (orig) => ({ ...(await orig<object>()), searchNearby: goog.searchNearby, searchText: goog.searchText }));
import tripsRouter, { fillDays } from './trips';

const place = (name: string, lat: number, lng: number) => ({ id: name, name, address: name, lat, lng, types: ['locality'], rating: 0, reviews: 0, photo: null, open: true, priceLevel: null });
const slot = (activity: string, location: string) => ({ time: '', activity, location, description: '', estimatedCost: 0, notes: '' });
const day2AsWritten = fixture.itinerary[1];
const day2OnRoad = { morning: slot('Through the Arlberg tunnel to Feldkirch', 'Feldkirch, Austria'), afternoon: slot('Over the San Bernardino Pass', 'Chur, Switzerland'), evening: slot('Lakeside walk', 'Como, Italy') };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.GOOGLE_MAPS_API_KEY = 'k';
  // Google's town at a point of the road: by longitude, the towns the Munich → Como road really passes.
  goog.searchNearby.mockImplementation(async (p: { lat: number; lng: number }) => [p.lng > 11.6 ? place('Holzkirchen', p.lat, p.lng) : p.lng > 10.4 ? place('Landeck', p.lat, p.lng) : p.lat > 46.7 ? place('Chur', p.lat, p.lng) : place('Bellinzona', p.lat, p.lng)]);
  goog.searchText.mockImplementation(async (q: string) => {
    const at: Record<string, [number, number]> = { Riva: [45.885, 10.8405], Mittenwald: [47.4425, 11.2617], Feldkirch: [47.2378, 9.5983], Chur: [46.8508, 9.532] };
    const hit = Object.keys(at).find((k) => q.startsWith(k));
    return hit ? [place(q.split(',')[0], ...at[hit])] : [];
  });
});
afterEach(() => {
  delete process.env.GOOGLE_MAPS_API_KEY;
});

describe('fillDays writes each day along its routed road', () => {
  const trip = {
    id: 'cmxz', destination: 'Como, Italy', days: 2, startDate: '2027-06-15', endDate: '2027-06-17', travelStyle: 'balanced', priorities: '[]', createdAt: new Date(),
    stops: JSON.stringify(fixture.stops), hiddenGems: '[]', itineraryDays: [],
    planner: JSON.stringify({ planning: true, gemsEnabled: false, vehicle: 'car', stayTypes: ['hotel'], transportType: 'own_car', overnights: fixture.overnights, route: fixture.route, legs: fixture.legs, language: 'en' }),
  };

  it('gives each day its corridor, writes day 2 again when it leaves the road, and stores the version on the road', async () => {
    db.trip.findUnique.mockResolvedValue(trip);
    claude.generateTripDay.mockImplementation(async (i: { day: number; fix?: string }) => (i.day === 1 ? fixture.itinerary[0] : i.fix ? day2OnRoad : day2AsWritten));
    await fillDays('cmxz');

    const calls = claude.generateTripDay.mock.calls.map((c) => c[0] as { day: number; road?: string; fix?: string });
    const firstDay2 = calls.find((c) => c.day === 2 && !c.fix)!;
    expect(firstDay2.road).toContain('Austria → Liechtenstein → Switzerland → Italy');
    expect(firstDay2.road).toContain('It passes: Landeck, Chur, Bellinzona.');
    expect(firstDay2.road).toContain('It crosses: Arlberg, San Bernardino Pass.');
    expect(calls.find((c) => c.day === 1)!.road).toContain('Germany → Austria');
    expect(calls.filter((c) => c.day === 1)).toHaveLength(1); // Mittenwald (22 km) is a fair detour
    expect(calls.find((c) => c.day === 2 && c.fix)!.fix).toMatch(/"Brenner Pass".*"Riva del Garda, Italy"|"Riva del Garda, Italy".*"Brenner Pass"/);

    const stored = db.tripDay.create.mock.calls.map((c) => (c[0] as { data: { day: number; activities: { create: { location: string; activity: string }[] } } }).data);
    const day2 = stored.find((d) => d.day === 2)!;
    expect(day2.activities.create.map((a) => a.location)).toEqual(['Feldkirch, Austria', 'Chur, Switzerland', 'Como, Italy']);
    expect(JSON.stringify(day2)).not.toMatch(/Brenner|Garda/);
    const last = JSON.parse((db.trip.update.mock.calls.at(-1)![0] as { data: { planner: string } }).data.planner);
    expect(last).toMatchObject({ planning: false, failedDays: [] });
    expect(last.offRoad).toBeUndefined();
  });

  it('flags a day that still leaves the road after the second try', async () => {
    db.trip.findUnique.mockResolvedValue(trip);
    claude.generateTripDay.mockImplementation(async (i: { day: number }) => (i.day === 1 ? fixture.itinerary[0] : day2AsWritten));
    await fillDays('cmxz');
    expect(claude.generateTripDay).toHaveBeenCalledTimes(3);
    const last = JSON.parse((db.trip.update.mock.calls.at(-1)![0] as { data: { planner: string } }).data.planner);
    expect(last.offRoad[2].sort()).toEqual(['Brenner Pass', 'Riva del Garda, Italy']);
  });

  it('public transport trips are not checked against a road', async () => {
    db.trip.findUnique.mockResolvedValue({ ...trip, planner: JSON.stringify({ ...JSON.parse(trip.planner), transportType: 'public' }) });
    claude.generateTripDay.mockImplementation(async (i: { day: number }) => (i.day === 1 ? fixture.itinerary[0] : day2AsWritten));
    await fillDays('cmxz');
    expect(claude.generateTripDay).toHaveBeenCalledTimes(2);
    expect((claude.generateTripDay.mock.calls[0][0] as { road?: string }).road).toBeUndefined();
  });
});

describe('POST /api/trips/generate drops highlights and tips that name a pass off the road', () => {
  let server: ReturnType<express.Express['listen']>;
  let url = '';
  beforeEach(() => {
    const app = express();
    app.use(express.json());
    app.use('/api/trips', tripsRouter);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/trips/generate`;
  });
  afterEach(() => server.close());

  it('Munich → Como over the Arlberg keeps no Brenner tip', async () => {
    claude.generateTripSkeleton.mockResolvedValue({ stops: fixture.stops, overnights: fixture.overnights, totalCost: 0, highlights: fixture.highlights, tips: fixture.tips });
    claude.generateTripDay.mockResolvedValue(fixture.itinerary[0]);
    ext.routeLine.mockResolvedValue({ points: decodePolyline(fixture.route), encoded: fixture.route, legs: fixture.legs });
    const body = { startLocation: 'Munich, Germany', destination: 'Como, Italy', startDate: '2027-06-15', endDate: '2027-06-17', budget: 800, travelStyle: 'balanced', priorities: [], transportType: 'own_car', kmPerDay: 350, gemsEnabled: false };
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect(r.status).toBe(200);
    const out = (await r.json()) as { highlights: string[]; tips: string[] };
    expect([...out.highlights, ...out.tips].join(' ')).not.toMatch(/Brenner/);
    expect(out.tips).toContain('Leave Munich early to enjoy Innsbruck without rushing.');
    const stored = (db.trip.create.mock.calls[0][0] as { data: { tips: string; highlights: string } }).data;
    expect(stored.tips).not.toMatch(/Brenner/);
    expect(stored.highlights).not.toMatch(/Brenner/);
  });
});
