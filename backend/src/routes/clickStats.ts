// Booking clicks for the Brain (25 Dec, Jarne on the tile "Boekingskliks 101": what does it mean? while only a handful
// of real visitors planned a trip that week). A click counts as a visitor's only when the request was looked at when it
// was stored (`checked`: no bot, no prefetch) and it was not ours (`internal`: our marker or a script) and not a team or
// test account's. Rows from before that check carry nothing about who clicked: they are reported apart as unclassified,
// never as customers.
//
// A trip planned by our own scripts (Trip.internal) does NOT make a click ours: the ads land real visitors on exactly
// those trips. For the old rows the number on such trips is only given as a hint.
import type { PrismaClient } from '@prisma/client';
import { kindOf } from './userBreakdown';

export interface ClickStats {
  /** Clicks of real visitors in the last 7 days (checked rows only). */
  last7d: number;
  byPartner: Record<string, number>;
  /** The first checked click of all: before this moment nobody's origin was stored. Null until one exists. */
  since: string | null;
  /** Older rows inside the 7 days whose origin is unknown (can be our own tests or crawlers). */
  unclassified7d: number;
  unclassifiedByPartner: Record<string, number>;
  /** Of those, the ones on a trip our own scripts planned (ad and video trips: ours or an ad visitor's). */
  unclassifiedOnOwnTrips7d: number;
  /** Clicks shown to be ours (marker, script, team or test account) in the last 7 days. */
  own7d: number;
}

export type ClickRow = { partner: string; tripId: string | null; userId: string | null; internal: boolean; checked: boolean; createdAt: Date };

const WEEK_MS = 7 * 86_400_000;
const bump = (m: Record<string, number>, k: string) => void (m[k] = (m[k] ?? 0) + 1);

export function summariseClicks(rows: ClickRow[], known: { ownTripIds: Set<string>; ownUserIds: Set<string>; since: Date | null }): ClickStats {
  const s: ClickStats = { last7d: 0, byPartner: {}, since: known.since ? known.since.toISOString() : null, unclassified7d: 0, unclassifiedByPartner: {}, unclassifiedOnOwnTrips7d: 0, own7d: 0 };
  for (const r of rows) {
    if (r.internal || (r.userId && known.ownUserIds.has(r.userId))) s.own7d++;
    else if (r.checked) {
      s.last7d++;
      bump(s.byPartner, r.partner);
    } else {
      s.unclassified7d++;
      bump(s.unclassifiedByPartner, r.partner);
      if (r.tripId && known.ownTripIds.has(r.tripId)) s.unclassifiedOnOwnTrips7d++;
    }
  }
  return s;
}

export async function buildClickStats(db: PrismaClient, now: Date, admins = process.env.ADMIN_EMAILS): Promise<ClickStats> {
  const [rows, first] = await Promise.all([
    db.affiliateClick.findMany({
      where: { createdAt: { gte: new Date(now.getTime() - WEEK_MS) } },
      select: { partner: true, tripId: true, userId: true, internal: true, checked: true, createdAt: true },
    }),
    db.affiliateClick.findFirst({ where: { checked: true }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
  ]);
  const ids = (pick: (r: ClickRow) => string | null) => [...new Set(rows.map(pick).filter((x): x is string => Boolean(x)))];
  const oldTripIds = ids((r) => (r.checked ? null : r.tripId));
  const userIds = ids((r) => r.userId);
  const [trips, users] = await Promise.all([
    oldTripIds.length ? db.trip.findMany({ where: { id: { in: oldTripIds }, internal: true }, select: { id: true } }) : [],
    userIds.length ? db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true, isTeam: true } }) : [],
  ]);
  return summariseClicks(rows, {
    ownTripIds: new Set(trips.map((t) => t.id)),
    ownUserIds: new Set(users.filter((u) => kindOf(u, admins) !== 'real').map((u) => u.id)),
    since: first?.createdAt ?? null,
  });
}
