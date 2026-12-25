// Booking clicks (25 Dec): only a real visitor's click counts. Bots and link prefetches are sent on but not stored;
// our own sessions, scripts and team/test accounts are stored as internal.
import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  affiliateClick: { create: vi.fn(async (_a: unknown) => ({})) },
  user: { findUnique: vi.fn(async (_a: unknown) => null as { email: string; isTeam: boolean } | null) },
  visit: { create: vi.fn() },
}));
vi.mock('../utils/prisma', () => ({ prisma: db }));
vi.mock('../utils/jwt', () => ({ verifyToken: (t: string) => ({ userId: t }) }));
import trackRouter from './track';

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]';
const TRIP = 'cmxz19dw0003xb39s6h7btl0g';
const TO = encodeURIComponent('https://www.booking.com/searchresults.html?ss=Bled');
const stored = () => db.affiliateClick.create.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);
const settle = () => new Promise((r) => setTimeout(r, 20));

describe('booking clicks', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    db.user.findUnique.mockResolvedValue(null);
    const app = express();
    app.use(express.json());
    app.use('/api/track', trackRouter);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/track`;
  });
  afterEach(() => server.close());
  const go = (query = '', headers: Record<string, string> = {}) =>
    fetch(`${base}/go/booking?to=${TO}&trip=${TRIP}${query}`, { redirect: 'manual', headers: { 'user-agent': PHONE, ...headers } });
  const click = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}/click`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': PHONE, ...headers }, body: JSON.stringify(body) });

  it('stores a real visitor\'s click on a partner link as checked and not internal, and sends them on', async () => {
    const r = await go();
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toContain('booking');
    await settle();
    expect(stored()).toEqual([{ partner: 'booking', tripId: TRIP, userId: null, internal: false, checked: true }]);
  });

  it('sends a crawler or a link prefetch on to the partner without counting it', async () => {
    for (const ua of ['Googlebot/2.1', 'facebookexternalhit/1.1', 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)', 'Mozilla/5.0 HeadlessChrome/131.0 Safari/537.36']) {
      expect((await go('', { 'user-agent': ua })).status).toBe(302);
    }
    expect((await go('', { 'sec-purpose': 'prefetch;prerender' })).status).toBe(302);
    expect((await go('', { purpose: 'prefetch' })).status).toBe(302);
    expect((await click({ partner: 'booking' }, { 'user-agent': 'bingbot/2.0' })).status).toBe(204);
    await settle();
    expect(db.affiliateClick.create).not.toHaveBeenCalled();
  });

  it('keeps our own clicks apart: the site\'s mark in the link (i=1), our header, or a script', async () => {
    await go('&i=1');
    await go('', { 'x-rg-internal': '1' });
    await go('', { 'user-agent': 'curl/8.5.0' });
    await go('', { 'user-agent': 'python-requests/2.32' });
    await go('&i=0');
    await settle();
    expect(stored().map((d) => d.internal)).toEqual([true, true, true, true, false]);
    expect(stored().every((d) => d.checked === true)).toBe(true);
  });

  it('the click beacon follows the same rules, and a team or test account is our own', async () => {
    await click({ partner: 'booking', tripId: TRIP });
    await click({ partner: 'booking', internal: true });
    await click({ partner: 'booking', internal: 'yes' });
    db.user.findUnique.mockResolvedValue({ email: 'qa+test1@gmail.com', isTeam: false });
    await click({ partner: 'booking' }, { authorization: 'Bearer u-test' });
    db.user.findUnique.mockResolvedValue({ email: 'someone@gmail.com', isTeam: true });
    await click({ partner: 'booking' }, { authorization: 'Bearer u-team' });
    db.user.findUnique.mockResolvedValue({ email: 'traveller@gmail.com', isTeam: false });
    await click({ partner: 'booking' }, { authorization: 'Bearer u-real' });
    expect(stored()).toEqual([
      { partner: 'booking', tripId: TRIP, userId: null, internal: false, checked: true },
      { partner: 'booking', tripId: null, userId: null, internal: true, checked: true },
      { partner: 'booking', tripId: null, userId: null, internal: false, checked: true },
      { partner: 'booking', tripId: null, userId: 'u-test', internal: true, checked: true },
      { partner: 'booking', tripId: null, userId: 'u-team', internal: true, checked: true },
      { partner: 'booking', tripId: null, userId: 'u-real', internal: false, checked: true },
    ]);
  });

  it('an unknown partner is still refused, and a failed count never blocks the way to the partner', async () => {
    expect((await click({ partner: 'nope' })).status).toBe(400);
    db.affiliateClick.create.mockRejectedValueOnce(new Error('db down'));
    expect((await go()).status).toBe(302);
    db.user.findUnique.mockRejectedValueOnce(new Error('db down'));
    expect((await click({ partner: 'booking' }, { authorization: 'Bearer u1' })).status).toBe(204);
  });
});
