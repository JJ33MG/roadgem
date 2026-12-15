// The Onderweg-boekje API (15 Dec): anyone may see the preview; the PDF needs Plus or a bought book; the names are
// only printed, never stored.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/prisma', () => ({ prisma: {} }));
import { kidsBookRouter } from './kidsBook';
import { signToken } from '../utils/jwt';
import { errorHandler } from '../middleware/errors';

const trip = {
  id: 't1',
  destination: 'Lake Garda',
  days: 2,
  totalDistance: 940,
  stops: JSON.stringify([
    { location: 'Brussels, Belgium', latitude: 50.85, longitude: 4.35 },
    { location: 'Munich, Germany', latitude: 48.14, longitude: 11.58 },
    { location: 'Riva del Garda, Italy', latitude: 45.89, longitude: 10.84 },
  ]),
  hiddenGems: JSON.stringify([{ name: 'Cascata del Varone', latitude: 45.9, longitude: 10.82, day: 2 }]),
  planner: JSON.stringify({ overnights: ['Munich', 'Riva del Garda'] }),
};

describe('activity book API', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  const db = {
    trip: { findUnique: vi.fn(async (_a: unknown): Promise<unknown> => trip), update: vi.fn() },
    user: { findUnique: vi.fn(async (_a: unknown): Promise<unknown> => ({ id: 'u1', subscriptionTier: 'free', subscriptionExpires: null })) },
  };
  const json = { 'content-type': 'application/json' };
  const auth = (userId = 'u1') => ({ ...json, authorization: `Bearer ${signToken({ userId })}` });

  beforeEach(() => {
    const app = express();
    app.use(express.json());
    app.use('/api', kidsBookRouter(db as never));
    app.use(errorHandler);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    vi.clearAllMocks();
    db.trip.findUnique.mockImplementation(async () => trip);
    db.user.findUnique.mockImplementation(async () => ({ id: 'u1', subscriptionTier: 'free', subscriptionExpires: null }));
  });
  afterEach(() => server.close());

  it('says whether the book is open for this viewer, and its price', async () => {
    const res = await fetch(`${base}/trips/t1/kids-book`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ unlocked: false, plus: false, priceCents: 399 });
  });

  it('a trip that does not exist has no book', async () => {
    db.trip.findUnique.mockImplementationOnce(async () => null);
    expect((await fetch(`${base}/trips/nope/kids-book`)).status).toBe(404);
  });

  it('shows three preview pages to everyone', async () => {
    const res = await fetch(`${base}/trips/t1/kids-book/preview`, { method: 'POST', headers: json, body: JSON.stringify({ lang: 'nl', names: ['Emma'] }) });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { pages: string[]; total: number };
    expect(body.pages).toHaveLength(3);
    expect(body.pages[0]).toMatch(/^data:image\/png;base64,/);
    expect(body.total).toBeGreaterThanOrEqual(16);
    expect(res.headers.get('cache-control')).toContain('no-store');
  }, 30_000);

  it('the PDF needs Plus or a bought book', async () => {
    const res = await fetch(`${base}/trips/t1/kids-book/pdf`, { method: 'POST', headers: json, body: JSON.stringify({ lang: 'en' }) });
    expect(res.status).toBe(402);
  });

  it('a Plus member downloads it, with the names in it, and nothing is written to the database', async () => {
    db.user.findUnique.mockImplementation(async () => ({ id: 'u1', subscriptionTier: 'premium', subscriptionExpires: null }));
    const res = await fetch(`${base}/trips/t1/kids-book/pdf`, { method: 'POST', headers: auth(), body: JSON.stringify({ lang: 'de', names: ['Mia', 'Ben'] }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="roamgem-activity-book-brussels-riva-del-garda\.pdf"/);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const pdf = Buffer.from(await res.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(db.trip.update).not.toHaveBeenCalled();
  }, 30_000);

  it('a bought book opens for whoever opens the trip, without an account', async () => {
    db.trip.findUnique.mockImplementation(async () => ({ ...trip, planner: JSON.stringify({ overnights: ['Munich', 'Riva del Garda'], kidsBook: true }) }));
    const status = (await fetch(`${base}/trips/t1/kids-book`).then((r) => r.json())) as { unlocked: boolean };
    expect(status.unlocked).toBe(true);
    const res = await fetch(`${base}/trips/t1/kids-book/pdf`, { method: 'POST', headers: json, body: JSON.stringify({ lang: 'fr' }) });
    expect(res.status).toBe(200);
  }, 30_000);

  it('serves the sample books, and nothing else', async () => {
    const list = (await fetch(`${base}/kids-book/samples`).then((r) => r.json())) as { samples: unknown[] };
    expect(list.samples).toHaveLength(10);
    const res = await fetch(`${base}/kids-book/samples/lake-garda?lang=it`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect((await fetch(`${base}/kids-book/samples/../../etc`)).status).toBe(404);
  }, 30_000);
});
