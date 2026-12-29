// The older community lists show names and places only, and nothing goes on the site from an automatic yes (29 Dec).
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  communityGem: { findMany: vi.fn(async (_a: { select?: Record<string, unknown> }) => []), groupBy: vi.fn(async (_a: unknown) => [{ userId: 'u1', _count: { id: 2 } }]) },
  user: { findMany: vi.fn(async (_a: unknown) => [{ id: 'u1', name: 'Ann' }]) },
}));
vi.mock('../utils/prisma', () => ({ prisma: db }));
import communityRouter from './community';
import { signToken } from '../utils/jwt';

describe('community lists', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    server = express().use(express.json()).use('/api/community', communityRouter).listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/community`;
  });
  afterEach(() => server.close());

  it('lists gems without account ids or the review notes', async () => {
    expect((await fetch(`${base}/gems`)).status).toBe(200);
    const select = db.communityGem.findMany.mock.calls[0][0].select!;
    expect(Object.keys(select)).toContain('name');
    for (const inside of ['userId', 'aiScore', 'aiFeedback']) expect(select).not.toHaveProperty(inside);
  });

  it('shows names on the leaderboard, no account ids', async () => {
    expect(await (await fetch(`${base}/leaderboard`)).json()).toEqual({ leaderboard: [{ name: 'Ann', gemCount: 2 }] });
  });

  it('no longer takes gems here: suggestions go through /suggest, with a photo and a review', async () => {
    const r = await fetch(`${base}/gems`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${signToken({ userId: 'u1' })}` }, body: '{}' });
    expect(r.status).toBe(404);
  });
});
