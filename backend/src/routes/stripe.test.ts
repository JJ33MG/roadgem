// Buying the activity book (15 Dec): like the Trip pass, without an account, after the immediate-start consent,
// and a clear "not open yet" while Stripe has no keys.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/prisma', () => ({ prisma: { trip: { findUnique: vi.fn(async () => ({ id: 't1' })) }, user: { findUnique: vi.fn(async () => null) } } }));
import stripeRouter from './stripe';

describe('activity book checkout', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  const key = process.env.STRIPE_SECRET_KEY;
  beforeEach(() => {
    delete process.env.STRIPE_SECRET_KEY;
    const app = express();
    app.use(express.json());
    app.use('/api/stripe', stripeRouter);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/stripe`;
  });
  afterEach(() => {
    server.close();
    if (key) process.env.STRIPE_SECRET_KEY = key;
  });

  it('says payments are not open yet while Stripe has no keys', async () => {
    const res = await fetch(`${base}/kids-book`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tripId: 't1', consent: true }) });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Payments are not open yet.' });
  });

  it('asks for the immediate-start consent first', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy_for_tests';
    const res = await fetch(`${base}/kids-book`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tripId: 't1' }) });
    expect(res.status).toBe(400);
  });
});
