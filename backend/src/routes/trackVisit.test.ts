// The visit beacon (17 Dec): one row per visit from a new source, with no IP, user or id.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ visit: { create: vi.fn(async (_a: unknown) => ({})) }, affiliateClick: { create: vi.fn() } }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
import trackRouter from './track';

describe('POST /api/track/visit', () => {
  let url = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    const app = express();
    app.use(express.json());
    app.use('/api/track', trackRouter);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/track/visit`;
  });
  afterEach(() => server.close());
  const post = (body: unknown, ua = 'Mozilla/5.0 (iPhone)') => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': ua }, body: JSON.stringify(body) });

  it('stores the cleaned source of a first visit and nothing that identifies the visitor', async () => {
    const r = await post({ first: true, touch: { source: 'YouTube', medium: 'shorts', campaign: 'launch', landing: '/road-trip?x=1', userId: 'u1' } });
    expect(r.status).toBe(204);
    expect(db.visit.create.mock.calls[0][0]).toEqual({ data: { first: true, source: 'youtube', medium: 'shorts', campaign: 'launch', content: null, referrer: null, landing: '/road-trip', internal: false } });
  });

  it('refuses a visit without a source and ignores bots', async () => {
    expect((await post({ first: true, touch: {} })).status).toBe(400);
    expect((await post({ first: true, touch: { source: 'google' } }, 'Googlebot/2.1')).status).toBe(204);
    expect(db.visit.create).not.toHaveBeenCalled();
  });

  it('keeps our own visits apart: the marker from the site (?rg_internal=1) or a script, never a real browser (22 Dec)', async () => {
    await post({ first: true, internal: true, touch: { source: 'direct' } });
    await post({ first: true, touch: { source: 'direct' } }, 'curl/8.5.0');
    await post({ first: true, internal: 'yes', touch: { source: 'direct' } });
    const flags = db.visit.create.mock.calls.map((c) => (c[0] as { data: { internal: boolean } }).data.internal);
    expect(flags).toEqual([true, true, false]);
  });

  it('still drops a headless browser without storing it, as before', async () => {
    await post({ first: true, internal: true, touch: { source: 'direct' } }, 'Mozilla/5.0 HeadlessChrome/131.0 Safari/537.36');
    expect(db.visit.create).not.toHaveBeenCalled();
  });
});
