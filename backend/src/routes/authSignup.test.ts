// Sign-up stores where the traveller came from (17 Dec, first-party attribution), when the site sends it.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  user: {
    findFirst: vi.fn(async (_a: unknown) => null),
    create: vi.fn(async (a: { data: Record<string, unknown> }) => ({ id: 'u1', createdAt: new Date(), subscriptionTier: 'free', subscriptionExpires: null, ...a.data })),
  },
}));
vi.mock('../utils/prisma', () => ({ prisma: db }));
import authRouter from './auth';

describe('POST /api/auth/signup', () => {
  let url = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    const app = express();
    app.use(express.json());
    app.use('/api/auth', authRouter);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/signup`;
  });
  afterEach(() => server.close());
  const account = { email: 'new@example.com', password: 'longenough1', name: 'Sam' };

  it('stores the first and the latest source from x-rg-src', async () => {
    const src = encodeURIComponent(JSON.stringify({ first: { source: 'instagram', medium: 'social', campaign: 'launch', landing: '/', at: '2026-12-17T09:00:00Z' }, last: { source: 'coldmail', medium: 'email', campaign: 'launch' } }));
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-rg-src': src }, body: JSON.stringify(account) });
    expect(r.status).toBe(201);
    expect(db.user.create.mock.calls[0][0].data).toMatchObject({
      email: 'new@example.com', firstSource: 'instagram', firstMedium: 'social', firstCampaign: 'launch', firstLanding: '/', firstSeenAt: new Date('2026-12-17T09:00:00Z'),
      lastSource: 'coldmail', lastMedium: 'email', lastCampaign: 'launch',
    });
    // Never in the answer to the browser.
    expect(JSON.stringify(await r.json())).not.toMatch(/instagram/);
  });

  it('signs up as before without a source, or with a broken one', async () => {
    for (const headers of [{}, { 'x-rg-src': 'garbage%' }] as Record<string, string>[]) {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(account) });
      expect(r.status).toBe(201);
    }
    for (const call of db.user.create.mock.calls) expect(call[0].data.firstSource).toBeUndefined();
  });
});
