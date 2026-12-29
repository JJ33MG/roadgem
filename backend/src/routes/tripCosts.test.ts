// Trip routes that ask a paid service are limited per visitor, and one trip is written by one run at a time (29 Dec).
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newEditKey } from '../utils/edits';

const db = vi.hoisted(() => ({
  trip: { findUnique: vi.fn(async (_a: unknown): Promise<unknown> => null), update: vi.fn(async (_a: unknown) => ({})) },
  tripDay: { create: vi.fn(async (_a: unknown) => ({})) },
  booking: { create: vi.fn(async (a: { data: unknown }) => a.data) },
}));
const claude = vi.hoisted(() => ({ generateTripSkeleton: vi.fn(), generateExperiences: vi.fn(async () => []), generateTripDay: vi.fn() }));
const nearby = vi.hoisted(() => vi.fn(async () => []));
vi.mock('../utils/prisma', () => ({ prisma: db }));
vi.mock('../utils/claude', () => claude);
vi.mock('../utils/places', async (orig) => ({ ...(await orig<typeof import('../utils/places')>()), findNearbyPlaces: nearby }));

const { key, hash } = newEditKey();
const trip = {
  id: 't1', userId: null, days: 1, destination: 'Lyon', startLocation: 'Gent', startDate: '2027-06-15', endDate: '2027-06-16', travelStyle: 'balanced', priorities: '[]', hiddenGems: '[]', itineraryDays: [],
  createdAt: new Date(Date.now() - 3_600_000), stops: JSON.stringify([{ location: 'Gent', latitude: 51, longitude: 3.7 }, { location: 'Lyon', latitude: 45.7, longitude: 4.8 }]),
  planner: JSON.stringify({ editKeyHash: hash, gemsEnabled: false, overnights: ['Lyon'], legs: [] }),
};

describe('costly trip routes', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();
    db.trip.findUnique.mockResolvedValue(trip);
    const { default: tripsRouter } = await import('./trips');
    server = express().use(express.json()).use('/api/trips', tripsRouter).listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/trips/t1`;
  });
  afterEach(() => server.close());
  const post = (path: string, body: unknown = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-edit-key': key }, body: JSON.stringify(body) });

  it('writes the missing days in one run at a time', async () => {
    let done = () => undefined as void;
    claude.generateTripDay.mockImplementation(() => new Promise((r) => { done = () => r({ day: 1, overnight: '', morning: null }); }));
    expect((await post('/days/retry')).status).toBe(200);
    expect((await post('/days/retry')).status).toBe(409);
    await vi.waitFor(() => expect(claude.generateTripDay).toHaveBeenCalledTimes(1));
    done();
  });

  it('stops repeated retries from one visitor', async () => {
    claude.generateTripDay.mockResolvedValue(null);
    const codes: number[] = [];
    for (let i = 0; i < 25; i++) codes.push((await post('/days/retry')).status);
    expect(codes[0]).toBe(200);
    expect(codes.at(-1)).toBe(429);
  });

  it('limits the hotel and restaurant searches together', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 70; i++) codes.push((await fetch(`${base}/${i % 2 ? 'hotel' : 'restaurant'}-options`)).status);
    expect(codes.slice(0, 40).every((c) => c === 200)).toBe(true);
    expect(codes.at(-1)).toBe(429);
  });

  it('stores a booking only from short texts', async () => {
    expect((await post('/book', { type: 'hotel', optionId: 'abc' })).status).toBe(200);
    for (const bad of [{ type: { a: 1 }, optionId: 'x' }, { type: 'hotel', optionId: 'x'.repeat(5000) }]) expect((await post('/book', bad)).status).toBe(400);
    expect(db.booking.create).toHaveBeenCalledTimes(1);
  });
});
