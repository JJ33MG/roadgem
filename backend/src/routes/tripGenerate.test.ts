// Planning a trip (launch review, 15 Dec): a plan that comes back with fewer than 2 stops is no road trip; it is
// refused with the usual "not available" answer and never stored.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  trip: { create: vi.fn(async (_a: unknown) => ({ id: 'trip1' })), count: vi.fn(async (_a: unknown) => 0), update: vi.fn(), findUnique: vi.fn(async (_a: unknown) => null) },
  user: { findUnique: vi.fn(async (_a: unknown) => null) },
  plannerEvent: { create: vi.fn(async (_a: unknown) => ({})), deleteMany: vi.fn(async (_a: unknown) => ({})) },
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
const goog = vi.hoisted(() => ({ searchNearby: vi.fn(async (..._a: unknown[]) => [] as unknown[]) }));
vi.mock('../utils/google', async (orig) => ({ ...(await orig<object>()), searchNearby: goog.searchNearby }));
import { decodePolyline } from '../utils/routeGems';
import tripsRouter from './trips';

const body = { startLocation: 'Ghent', destination: 'Lyon', startDate: '2027-06-01', endDate: '2027-06-03', budget: 800, travelStyle: 'balanced', priorities: [], transportType: 'own_car' };

describe('POST /api/trips/generate', () => {
  let url = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    const app = express();
    app.set('trust proxy', 1); // a test may come from its own address (6 plans an hour per address)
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

  it('keeps the stops and nights of the trip an ad showed (31 Dec: the night at Plitvice Lakes had moved)', async () => {
    const at = (location: string, latitude: number, longitude: number) => ({ location, latitude, longitude, activities: [] });
    const plan = { stops: [at('Zagreb, Croatia', 45.815, 15.98), at('Plitvice Lakes, Croatia', 44.865, 15.58), at('Split, Croatia', 43.508, 16.44)], overnights: ['Plitvice Lakes, Croatia', 'Split, Croatia', 'Split, Croatia'], totalCost: 0, highlights: [], tips: [] };
    claude.generateTripSkeleton.mockResolvedValue(structuredClone(plan));
    ext.routeLine.mockResolvedValue({ points: [], encoded: 'x', legs: [{ km: 132, hours: 2, countries: [] }, { km: 262, hours: 2.8, countries: [] }] });
    const via = [{ place: 'Plitvice Lakes, Croatia', nights: 1 }];
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify({ ...body, startLocation: 'Zagreb, Croatia', destination: 'Split, Croatia', endDate: '2027-06-04', days: 3, kmPerDay: 200, via }) });
    expect(r.status).toBe(200);
    expect(claude.generateTripSkeleton.mock.calls[0][7]).toMatchObject({ via });
    const trip = (await r.json()) as { stops: { location: string }[]; planner: { overnights: string[] } };
    expect(trip.stops.map((s) => s.location)).toEqual(plan.stops.map((s) => s.location));
    expect(trip.planner.overnights).toEqual(plan.overnights);
    ext.routeLine.mockResolvedValue({ points: [], encoded: '', legs: [] });
  });

  // 1 Jan: Merano → Como over the Stelvio in April. Google finds no road over a closed pass, so the trip had no distance, time or costs.
  it('leaves a pass that is closed on the dates out of the road, and keeps saying it is closed', async () => {
    const at = (location: string, latitude: number, longitude: number) => ({ location, latitude, longitude, activities: [] });
    const plan = { stops: [at('Merano, Italy', 46.67, 11.16), at('Stelvio Pass, Italy', 46.5285, 10.4528), at('Como, Italy', 45.81, 9.08)], overnights: ['Como, Italy', 'Como, Italy'], totalCost: 0, highlights: [], tips: [] };
    ext.routeLine.mockImplementation(async (stops: unknown) => ((stops as unknown[]).length === 2 ? { points: [], encoded: 'x', legs: [{ km: 340, hours: 4, countries: [] }] } : { points: [], encoded: '', legs: [] }));
    const ask = (dates: object, ip: string) => {
      claude.generateTripSkeleton.mockResolvedValue(structuredClone(plan));
      return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify({ ...body, startLocation: 'Merano, Italy', destination: 'Como, Italy', via: [{ place: 'Stelvio Pass, Italy', nights: 0 }], ...dates }) }).then((r) => r.json() as Promise<{ stops: { location: string }[]; totalDistance: number; roadClosures: { id: string }[] }>);
    };
    const april = await ask({ startDate: '2027-04-20', endDate: '2027-04-22' }, '203.0.113.21');
    expect(april.stops.map((s) => s.location)).toEqual(['Merano, Italy', 'Como, Italy']);
    expect(april.totalDistance).toBe(340);
    expect(april.roadClosures.map((r) => r.id)).toEqual(['stelvio']);
    const { data } = db.trip.create.mock.calls[0][0] as { data: { planner: string } };
    expect(JSON.parse(data.planner).closedStops).toEqual(['Stelvio Pass, Italy']); // the stored trip keeps the warning
    const july = await ask({ startDate: '2027-07-20', endDate: '2027-07-22' }, '203.0.113.22');
    expect(july.stops).toHaveLength(3);
    expect(july.roadClosures).toEqual([]);
    ext.routeLine.mockReset();
    ext.routeLine.mockResolvedValue({ points: [], encoded: '', legs: [] });
  });

  it('stores tolls only where the toll-free road is another road (31 Dec: Split → Dubrovnik €14 instead of €7.30)', async () => {
    const r = JSON.parse(readFileSync(join(__dirname, '../costs/fixtures/tollRoutes.json'), 'utf8'))['split-dubrovnik'];
    const at = (location: string, latitude: number, longitude: number) => ({ location, latitude, longitude, activities: [] });
    claude.generateTripSkeleton.mockResolvedValue({ stops: [at('Split, Croatia', 43.5081, 16.4402), at('Dubrovnik, Croatia', 42.6507, 18.0944)], overnights: ['Dubrovnik, Croatia', 'Dubrovnik, Croatia'], totalCost: 0, highlights: ['Crossing into Bosnia at Neum', 'City walls'], tips: [] });
    ext.routeLine.mockImplementation(async (_stops: unknown, o?: unknown) => ((o as { avoidTolls?: boolean })?.avoidTolls ? { points: [], encoded: r.free, legs: r.freeLegs } : { points: decodePolyline(r.route), encoded: r.route, legs: r.legs }) as never);
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.10' }, body: JSON.stringify({ ...body, startLocation: 'Split, Croatia', destination: 'Dubrovnik, Croatia' }) });
    expect(res.status).toBe(200);
    const { data } = db.trip.create.mock.calls[0][0] as { data: { planner: string; highlights: string } };
    const planner = JSON.parse(data.planner);
    expect(planner.legs[0].countries[0].toll).toBeGreaterThan(5);
    expect(planner.legs[0].countries[0].toll).toBeLessThan(9);
    expect(planner.alt.tollFree).toBe(true);
    expect(JSON.parse(data.highlights)).toEqual(['City walls']);
    expect(ext.routeLine).toHaveBeenCalledTimes(2);
    ext.routeLine.mockReset();
    ext.routeLine.mockResolvedValue({ points: [], encoded: '', legs: [] });
  });

  // 23-24 Dec: the Anthropic credit ran out; every plan failed for ~13 hours while paid ads sent visitors.
  it('records a failed plan on credit as credit_exhausted, with the paid-ads visitor marked (no personal data)', async () => {
    claude.generateTripSkeleton.mockRejectedValue(
      Object.assign(new Error('400 Your credit balance is too low to access the Anthropic API.'), { status: 400, headers: {}, error: { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } } }),
    );
    const src = encodeURIComponent(JSON.stringify({ first: { source: 'facebook', medium: 'paid', campaign: 'roamgem-test-jan' } }));
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-rg-src': src }, body: JSON.stringify(body) });
    expect(r.ok).toBe(false); // 502 behind the app's errorHandler
    await new Promise((res) => setTimeout(res, 10));
    expect(db.plannerEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ kind: 'trip', ok: false, reason: 'credit_exhausted', paid: true }) });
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
    // Planner health (24 Dec): a good plan leaves an ok row, not from paid ads.
    await new Promise((res) => setTimeout(res, 10));
    expect(db.plannerEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ kind: 'trip', ok: true, reason: null, paid: false }) });
  });

  // Live check 22 Dec: Amsterdam → Lake Como, 3 days at 350 km a day gave day 1 Amsterdam → Freiburg 687 km.
  const comoPlan = () => ({
    stops: [{ location: 'Amsterdam', latitude: 52.37, longitude: 4.9, reason: 'Start' }, { location: 'Freiburg im Breisgau', latitude: 48.0, longitude: 7.84, reason: 'ideal overnight after ~530 km, adjusted to ~420 km via E40/A3/A5' }, { location: 'Lugano', latitude: 46.0, longitude: 8.95 }, { location: 'Como', latitude: 45.81, longitude: 9.09 }],
    overnights: ['Freiburg im Breisgau', 'Lugano', 'Como'], totalCost: 0, highlights: [], tips: [],
  });
  const comoBody = { ...body, startLocation: 'Amsterdam', destination: 'Como', startDate: '2027-05-01', endDate: '2027-05-04', days: 3, kmPerDay: 350 };
  const leg = (km: number) => ({ km, hours: km / 90, countries: [] });

  it('moves the first night to a town on the road so no day drives more than 420 km', async () => {
    process.env.GOOGLE_MAPS_API_KEY = 'k';
    claude.generateTripSkeleton.mockResolvedValue(comoPlan());
    claude.generateTripDay.mockResolvedValue({ day: 1, activities: [] });
    claude.generateExperiences.mockResolvedValue([]);
    goog.searchNearby.mockResolvedValue([{ id: 'p1', name: 'Bad Hersfeld', lat: 50.0, lng: 6.4, address: 'Bad Hersfeld', types: ['locality'], rating: 0, reviews: 0, photo: null, open: true, priceLevel: null }]);
    ext.routeLine
      .mockResolvedValueOnce({ points: [], encoded: 'a', legs: [leg(687), leg(330), leg(35)] })
      .mockResolvedValueOnce({ points: [], encoded: 'b', legs: [leg(352), leg(340), leg(330), leg(35)] });
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(comoBody) });
    delete process.env.GOOGLE_MAPS_API_KEY;
    expect(r.status).toBe(200);
    const stored = db.trip.create.mock.calls[0][0] as { data: { stops: string; planner: string; totalDistance: number } };
    const planner = JSON.parse(stored.data.planner);
    expect(planner.overnights).toEqual(['Bad Hersfeld', 'Freiburg im Breisgau', 'Como']);
    expect(planner.legs.map((l: { km: number }) => l.km)).toEqual([352, 340, 330, 35]);
    expect(planner.longDays).toBeUndefined();
    expect(JSON.parse(stored.data.stops).map((st: { location: string }) => st.location)).toEqual(['Amsterdam', 'Bad Hersfeld', 'Freiburg im Breisgau', 'Lugano', 'Como']);
    expect(stored.data.totalDistance).toBe(1057);
  });

  it('flags the long day when no better split is found', async () => {
    claude.generateTripSkeleton.mockResolvedValue(comoPlan());
    claude.generateTripDay.mockResolvedValue({ day: 1, activities: [] });
    claude.generateExperiences.mockResolvedValue([]);
    ext.routeLine.mockResolvedValueOnce({ points: [], encoded: 'a', legs: [leg(687), leg(330), leg(35)] });
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(comoBody) });
    expect(r.status).toBe(200);
    const planner = JSON.parse((db.trip.create.mock.calls[0][0] as { data: { planner: string } }).data.planner);
    expect(planner.overnights).toEqual(['Freiburg im Breisgau', 'Lugano', 'Como']);
    expect(planner.longDays).toEqual([{ day: 1, km: 687 }]);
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
  // Last in this block: the anonymous limit (6 an hour per address) is shared by these tests. The marker and other
  // agents are covered in utils/internalTraffic.test.ts.
  it('marks a trip from our own scripts as internal, never one from a real browser (22 Dec)', async () => {
    claude.generateTripSkeleton.mockResolvedValue({ stops: [{ location: 'Ghent', latitude: 51, longitude: 3.7 }, { location: 'Lyon', latitude: 45.7, longitude: 4.8 }], overnights: ['Lyon', 'Lyon'], totalCost: 0, highlights: [], tips: [] });
    claude.generateTripDay.mockResolvedValue({ day: 1, activities: [] });
    claude.generateExperiences.mockResolvedValue([]);
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    const plan = (headers: Record<string, string>) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    expect((await plan({ 'user-agent': chrome })).status).toBe(200);
    expect((await plan({ 'user-agent': chrome.replace('Chrome/', 'HeadlessChrome/') })).status).toBe(200);
    const internal = db.trip.create.mock.calls.map((c) => (c[0] as { data: { internal: boolean } }).data.internal);
    expect(internal).toEqual([false, true]);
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

  it('never shows the planning note of the model stored in an older stop', async () => {
    const t = tripOn('2027-07-12', '2027-07-15');
    t.stops = JSON.stringify([{ location: 'Amsterdam', latitude: 52.37, longitude: 4.9, reason: 'Start' }, { location: 'Freiburg', latitude: 48, longitude: 7.84, reason: 'ideal overnight after ~530 km... adjusted to ~420 km via E40/A3/A5', description: 'A good town to sleep.' }]);
    db.trip.findUnique.mockResolvedValueOnce(t as never);
    const out = (await (await fetch(`${base}/t-furka`)).json()) as { stops: { reason: string; description: string }[] };
    expect(JSON.stringify(out)).not.toContain('adjusted');
    expect(out.stops[1].description).toBe('A good town to sleep.');
  });
});
