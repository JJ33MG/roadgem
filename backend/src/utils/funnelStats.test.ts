// Runs against Postgres when TEST_DATABASE_URL is set: the funnel block of /api/stats on real rows (24 Dec).
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildFunnelStats } from './funnel';

const url = process.env.TEST_DATABASE_URL;
const DAY = 86_400_000;

describe.skipIf(!url)('funnel stats', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  const now = new Date('2031-07-30T12:00:00Z');
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  const ev = (step: string, product: string, days: number, o: Record<string, unknown> = {}) => ({ step, product, createdAt: ago(days), ...o });

  beforeAll(async () => {
    await db.funnelEvent.deleteMany({ where: { createdAt: { gte: ago(60) } } });
    await db.funnelEvent.createMany({
      data: [
        ev('paywall_seen', 'trip_pass', 1, { source: 'instagram', medium: 'paid' }),
        ev('paywall_seen', 'trip_pass', 2, { source: 'instagram', medium: 'paid' }),
        ev('offer_open', 'trip_pass', 2, { source: 'instagram', medium: 'paid', signedIn: true }),
        ev('checkout_start', 'trip_pass', 2, { source: 'instagram', medium: 'paid' }),
        ev('offer_open', 'plus', 20, { source: 'google', medium: 'organic' }),
        ev('checkout_start', 'plus', 1, { internal: true }),
        ev('offer_open', 'gift', 45),
        ev('offer_popup_seen', 'plus', 1, { arm: 'popup' }),
        ev('offer_popup_seen', 'plus', 1, { arm: 'control' }),
        ev('checkout_start', 'plus', 1, { arm: 'popup' }),
        // Engagement on the trip page (25 Dec).
        ev('trip_view', 'trip_pass', 1, { source: 'instagram', medium: 'paid' }),
        ev('trip_view', 'trip_pass', 1, { source: 'instagram', medium: 'paid' }),
        ev('trip_view', 'trip_pass', 1, { source: 'instagram', medium: 'paid' }),
        ev('stay_10s', 'trip_pass', 1, { source: 'instagram', medium: 'paid' }),
        ev('stay_10s', 'trip_pass', 1, { source: 'instagram', medium: 'paid' }),
        ev('stay_30s', 'trip_pass', 1, { source: 'instagram', medium: 'paid' }),
        ev('scroll_half', 'trip_pass', 1, { source: 'google', medium: 'organic' }),
        ev('trip_view', 'trip_pass', 12),
        ev('trip_view', 'trip_pass', 1, { internal: true, medium: 'paid' }),
        ev('stay_10s', 'trip_pass', 1, { internal: true }),
      ],
    });
  });
  afterAll(async () => {
    await db.funnelEvent.deleteMany({ where: { createdAt: { gte: ago(60) } } });
    await db.$disconnect();
  });

  it('counts real steps per window, product and channel; own traffic apart', async () => {
    const f = await buildFunnelStats(db, now);
    expect(f.last7d.steps).toEqual({ paywall_seen: 2, offer_open: 1, checkout_start: 2, checkout_done: 0, trip_emailed: 0, offer_popup_seen: 2, trip_view: 3, stay_10s: 2, stay_30s: 1, scroll_half: 1, ad_days_tap: 0, ad_plan_tap: 0 });
    expect(f.last30d.steps.offer_open).toBe(2);
    expect(f.last30d.byProduct.plus.offer_open).toBe(1);
    expect(f.last7d.byChannel.paid.checkout_start).toBe(1);
    expect(f.last30d.byChannel.organic.offer_open).toBe(1);
    expect(f.last30d.bySource.instagram.paywall_seen).toBe(2);
    expect(f.ownTraffic.last7d.checkout_start).toBe(1);
    expect(f.since).not.toBeNull();
    // The discount popup's A/B arms (24 Dec).
    expect(f.last7d.byArm.popup).toMatchObject({ offer_popup_seen: 1, checkout_start: 1 });
    expect(f.last7d.byArm.control).toMatchObject({ offer_popup_seen: 1, checkout_start: 0 });
    // Engagement on the trip page (25 Dec): real visitors per channel and window, own traffic apart.
    expect(f.last7d.byChannel.paid).toMatchObject({ trip_view: 3, stay_10s: 2, stay_30s: 1, scroll_half: 0 });
    expect(f.last7d.byChannel.organic).toMatchObject({ trip_view: 0, scroll_half: 1 });
    expect(f.last30d.steps.trip_view).toBe(4);
    expect(f.last7d.byProduct.trip_pass).toMatchObject({ trip_view: 3, stay_10s: 2, stay_30s: 1, scroll_half: 1 });
    expect(f.ownTraffic.last7d).toMatchObject({ trip_view: 1, stay_10s: 1, stay_30s: 0 });
  });
});
