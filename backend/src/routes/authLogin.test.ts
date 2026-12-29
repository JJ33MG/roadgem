// Login: junk input is a 400, and an unknown address takes the same work as a wrong password (29 Dec).
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ user: { findFirst: vi.fn(async (_a: unknown): Promise<unknown> => null) } }));
const bcrypt = vi.hoisted(() => ({ compare: vi.fn(async (_p: unknown, _h: unknown) => false), hash: vi.fn() }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
vi.mock('bcrypt', () => ({ default: bcrypt, ...bcrypt }));
import authRouter from './auth';

describe('POST /api/auth/login', () => {
  let url = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    server = express().use(express.json()).use('/api/auth', authRouter).listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/login`;
  });
  afterEach(() => server.close());
  const login = (body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('refuses a password or address that is no text', async () => {
    expect((await login({ email: 'a@b.co', password: { a: 1 } })).status).toBe(400);
    expect((await login({ email: ['a@b.co'], password: 'longenough1' })).status).toBe(400);
    expect(db.user.findFirst).not.toHaveBeenCalled();
  });

  it('answers the same, after the same check, for an unknown address and a wrong password', async () => {
    const unknown = await login({ email: 'nobody@b.co', password: 'longenough1' });
    expect(bcrypt.compare).toHaveBeenCalledTimes(1);
    expect(String(bcrypt.compare.mock.calls[0][1])).toMatch(/^\$2b\$10\$.{53}$/);
    db.user.findFirst.mockResolvedValueOnce({ id: 'u1', password: '$2b$10$x' });
    const wrong = await login({ email: 'ann@b.co', password: 'longenough1' });
    expect([unknown.status, wrong.status]).toEqual([401, 401]);
    expect(await unknown.json()).toEqual(await wrong.json());
  });
});
