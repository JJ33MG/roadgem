import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limit, generateLimit } from './limits';

let server: any;
afterEach(() => server?.close());

async function serve(mw: express.RequestHandler, userId?: string) {
  const app = express();
  app.use((req: any, _res, next) => { req.userId = userId; next(); });
  app.get('/x', mw, (_req, res) => res.json({ ok: true }));
  server = app.listen(0);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
}

describe('limits on costly routes', () => {
  it('refuses with 429 and a clear message after the allowed number of requests', async () => {
    const url = await serve(limit('t1', 2, 60_000));
    expect((await fetch(url)).status).toBe(200);
    expect((await fetch(url)).status).toBe(200);
    const r = await fetch(url);
    expect(r.status).toBe(429);
    expect(((await r.json()) as { error: string }).error).toMatch(/Too many requests/);
  });

  it('lets a visitor without an account plan 6 trips an hour', async () => {
    const url = await serve(generateLimit());
    for (let i = 0; i < 6; i++) expect((await fetch(url)).status).toBe(200);
    const r = await fetch(url);
    expect(r.status).toBe(429);
    expect(((await r.json()) as { error: string }).error).toMatch(/Make a free account/);
  });

  it('counts only trips that were planned: a refused or failed request keeps its slot (launch review, 15 Dec)', async () => {
    let fail = true;
    const app = express();
    app.get('/x', generateLimit(), (_req, res) => (fail ? res.status(502).json({ error: 'down' }) : res.json({ ok: true })));
    server = app.listen(0);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
    for (let i = 0; i < 8; i++) expect((await fetch(url)).status).toBe(502);
    fail = false;
    for (let i = 0; i < 6; i++) expect((await fetch(url)).status).toBe(200);
    expect((await fetch(url)).status).toBe(429);
  });

  it('still stops a script hammering the route: at most 20 attempts an hour per address', async () => {
    const app = express();
    app.get('/x', generateLimit(), (_req, res) => res.status(400).json({ error: 'bad' }));
    server = app.listen(0);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
    for (let i = 0; i < 20; i++) expect((await fetch(url)).status).toBe(400);
    expect((await fetch(url)).status).toBe(429);
  });

  it('refuses parallel requests beyond the attempt limit, even before any trip is counted', async () => {
    const app = express();
    app.get('/x', generateLimit(), async (_req, res) => { await new Promise((r) => setTimeout(r, 50)); res.json({ ok: true }); });
    server = app.listen(0);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
    const statuses = await Promise.all(Array.from({ length: 25 }, () => fetch(url).then((r) => r.status)));
    expect(statuses.filter((s) => s === 200).length).toBeLessThanOrEqual(20);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(5);
  });
});

describe('daily cap on AI trips for the whole site (29 Nov review)', () => {
  const capDb = (n: () => number, user: unknown = null) => {
    const counted: any[] = [];
    return {
      counted,
      db: {
        trip: { count: async (a: any) => { counted.push(a.where); return a.where.createdAt.gte instanceof Date ? n() : -1; } },
        user: { findUnique: async () => user },
      },
    };
  };

  it('stops planning for everyone once the day\'s trips reach the cap, with a clear message', async () => {
    const { dailyTripCap } = await import('./limits');
    let count = 149;
    const { db } = capDb(() => count);
    const url = await serve(dailyTripCap(db as any, 150, () => undefined));
    expect((await fetch(url)).status).toBe(200);
    count = 150;
    const r = await fetch(url);
    expect(r.status).toBe(503);
    expect(((await r.json()) as { code: string }).code).toBe('DAILY_CAP');
  });

  it('counts only trips the AI planned, not copies or template clones (launch review, 15 Dec)', async () => {
    const { dailyTripCap } = await import('./limits');
    const { db, counted } = capDb(() => 0);
    const url = await serve(dailyTripCap(db as any, 150, () => undefined));
    await fetch(url);
    expect(counted[0]).toMatchObject({ fromTemplate: null });
  });

  it('never stops a Plus member: they pay for their trips', async () => {
    const { dailyTripCap } = await import('./limits');
    const { db } = capDb(() => 500, { subscriptionTier: 'premium', subscriptionExpires: null });
    const url = await serve(dailyTripCap(db as any, 150, () => undefined), 'u1');
    expect((await fetch(url)).status).toBe(200);
    const free = capDb(() => 500, { subscriptionTier: 'free', subscriptionExpires: null });
    server.close();
    const url2 = await serve(dailyTripCap(free.db as any, 150, () => undefined), 'u2');
    expect((await fetch(url2)).status).toBe(503);
  });

  it('warns the Brain once a day when the day reaches 80% of the cap', async () => {
    const { dailyTripCap } = await import('./limits');
    let count = 100;
    const { db } = capDb(() => count);
    const alert = vi.fn();
    const url = await serve(dailyTripCap(db as any, 150, alert));
    await fetch(url);
    expect(alert).not.toHaveBeenCalled();
    count = 120;
    await fetch(url);
    await fetch(url);
    count = 130;
    await fetch(url);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toMatch(/120 of 150/);
  });
});

describe('visitorKey: one connection is one visitor (29 Dec)', () => {
  it('counts an IPv6 network (/64) as one address and leaves IPv4 alone', async () => {
    const { visitorKey } = await import('./limits');
    expect(visitorKey('2001:db8:1:2:aaaa::1')).toBe(visitorKey('2001:db8:1:2:bbbb:1:2:3'));
    expect(visitorKey('2001:db8:1:3::1')).not.toBe(visitorKey('2001:db8:1:2::1'));
    expect(visitorKey('2001:db8::1')).toBe('2001:db8:0:0');
    expect(visitorKey('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(visitorKey('1.2.3.4')).toBe('1.2.3.4');
    expect(visitorKey(undefined)).toBe('unknown');
  });
});
