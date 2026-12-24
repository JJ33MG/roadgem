// "Send me this trip" (24 Dec): the flag the trip page reads, and the unsubscribe that deletes the address.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ tripFollowUp: { deleteMany: vi.fn(async (_a: unknown) => ({ count: 1 })) } }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
import tripMailRouter from './tripMail';

const TOKEN = 'A'.repeat(32);

describe('/api/trip-mail', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    const app = express();
    app.use('/api/trip-mail', tripMailRouter);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/trip-mail`;
  });
  afterEach(() => {
    server.close();
    vi.unstubAllEnvs();
  });

  it('GET /status: the email field and the consent only with a mailer configured', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    expect(await (await fetch(`${base}/status`)).json()).toEqual({ email: false, followUps: false });
    vi.stubEnv('RESEND_API_KEY', 're_test');
    vi.stubEnv('DRY_RUN', '');
    expect(await (await fetch(`${base}/status`)).json()).toEqual({ email: true, followUps: true });
  });

  it('GET /unsubscribe/:token only shows a button (mail scanners open links), it deletes nothing', async () => {
    const r = await fetch(`${base}/unsubscribe/${TOKEN}?lang=nl`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('method="post"');
    expect(html).toContain('Uitschrijven');
    expect(db.tripFollowUp.deleteMany).not.toHaveBeenCalled();
  });

  it('POST /unsubscribe/:token (the button, or one-click from the mail app) deletes the address', async () => {
    const r = await fetch(`${base}/unsubscribe/${TOKEN}?lang=en`, { method: 'POST' });
    expect(r.status).toBe(200);
    expect(await r.text()).toMatch(/unsubscribed/i);
    expect(db.tripFollowUp.deleteMany).toHaveBeenCalledWith({ where: { id: TOKEN } });
  });

  it('a malformed token is refused without touching the database', async () => {
    expect((await fetch(`${base}/unsubscribe/short`, { method: 'POST' })).status).toBe(400);
    expect(db.tripFollowUp.deleteMany).not.toHaveBeenCalled();
  });
});
