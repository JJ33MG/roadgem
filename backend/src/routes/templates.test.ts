// Trip templates (launch review, 15 Dec): Plus is decided by hasPlus (an ended subscription no longer owns every
// template), the route uses the shared database client, and a clone is marked so the daily AI cap skips it.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(async (_a: unknown): Promise<unknown> => null) },
  templatePurchase: { findUnique: vi.fn(async (_a: unknown): Promise<unknown> => null), findMany: vi.fn(async (_a: unknown) => [] as unknown[]) },
  tripTemplate: {
    findMany: vi.fn(async (_a: unknown) => [{ id: 'tpl1', title: 'Alps' }]),
    findUnique: vi.fn(async (_a: unknown): Promise<unknown> => ({
      id: 'tpl1', startLocation: 'Ghent', destination: 'Alps', days: 5, budget: 900, travelStyle: 'balanced',
      highlights: '[]', stops: '[]', tips: '[]', totalCost: 800, totalDistance: 1200,
    })),
  },
  trip: { create: vi.fn(async (_a: { data: Record<string, unknown> }) => ({ id: 'trip1' })) },
}));
vi.mock('../utils/prisma', () => ({ prisma: db }));
import templatesRouter from './templates';
import { signToken } from '../utils/jwt';

const ended = { id: 'u1', subscriptionTier: 'premium', subscriptionExpires: new Date('2020-01-01T00:00:00Z'), plusBonusDays: 0 };
const plus = { id: 'u1', subscriptionTier: 'premium', subscriptionExpires: new Date(Date.now() + 30 * 86_400_000), plusBonusDays: 0 };

describe('trip templates', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  const auth = { authorization: `Bearer ${signToken({ userId: 'u1' })}` };

  beforeEach(() => {
    vi.clearAllMocks();
    const app = express();
    app.use(express.json());
    app.use('/api/templates', templatesRouter);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/templates`;
  });
  afterEach(() => server.close());

  it('a member whose Plus has ended no longer owns every template', async () => {
    db.user.findUnique.mockResolvedValue(ended);
    const list = (await (await fetch(base, { headers: auth })).json()) as { templates: { owned: boolean }[] };
    expect(list.templates[0].owned).toBe(false);
    expect((await fetch(`${base}/tpl1/use`, { method: 'POST', headers: auth })).status).toBe(403);
  });

  it('a Plus member uses a template; the clone is marked as one, so it is not an AI-planned trip', async () => {
    db.user.findUnique.mockResolvedValue(plus);
    const list = (await (await fetch(base, { headers: auth })).json()) as { templates: { owned: boolean }[] };
    expect(list.templates[0].owned).toBe(true);
    const r = await fetch(`${base}/tpl1/use`, { method: 'POST', headers: auth });
    expect(r.status).toBe(200);
    expect(db.trip.create.mock.calls[0][0].data.fromTemplate).toBe('template:tpl1');
  });
});
