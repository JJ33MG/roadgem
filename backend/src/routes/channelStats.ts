// Which channel brings people (17 Dec, launch plan step 2): visits, sign-ups, trips and purchases per source, for the
// last 7 and 30 days. First touch (where a person first came from) is the main view; last touch (the latest outside
// source before acting) is given beside it. Sources come from frontend/src/lib/attribution.ts; rows from before
// 17 Dec have none and count as "unknown". Team accounts and their trips are left out, and so are our own trips and
// visits (`internal`, 22 Dec: video captures and checks that use the live site).
import type { PrismaClient } from '@prisma/client';

export interface ChannelCounts {
  /** First-touch: first page views from this source. Last-touch: every visit from it (first or returning). */
  visits: number;
  signups: number;
  trips: number;
  /** Paid checkouts by kind, and what they brought in (cents, VAT included, as Stripe charged). */
  purchases: number;
  plus: number;
  tripPasses: number;
  kidsBooks: number;
  gifts: number;
  revenueCents: number;
}

export interface CampaignRow extends ChannelCounts {
  source: string;
  medium: string | null;
  campaign: string | null;
  content: string | null;
}

export interface ChannelStats {
  /** first = where a person first came from (the main view); last = the latest outside source before acting. */
  model: 'first-touch';
  last7d: Record<string, ChannelCounts>;
  last30d: Record<string, ChannelCounts>;
  lastTouch: { last7d: Record<string, ChannelCounts>; last30d: Record<string, ChannelCounts> };
  /** First-touch per source + medium + campaign + content (utm), last 30 days, most sign-ups and trips first (top 25). */
  campaigns30d: CampaignRow[];
}

type Db = Pick<PrismaClient, 'visit' | 'user' | 'trip' | 'purchase'>;

const DAY = 86_400_000;
const zero = (): ChannelCounts => ({ visits: 0, signups: 0, trips: 0, purchases: 0, plus: 0, tripPasses: 0, kidsBooks: 0, gifts: 0, revenueCents: 0 });
const KIND_FIELD: Record<string, keyof ChannelCounts> = { plus: 'plus', trip_pass: 'tripPasses', kids_book: 'kidsBooks', gift: 'gifts' };
const notTeamTrip = { internal: false, OR: [{ userId: null }, { user: { isTeam: false } }] };

async function bySide(db: Db, side: 'first' | 'last', since: Date): Promise<Record<string, ChannelCounts>> {
  const key = side === 'first' ? 'firstSource' : 'lastSource';
  const at = { createdAt: { gte: since } };
  const [visits, users, trips, purchases] = await Promise.all([
    db.visit.groupBy({ by: ['source'], where: side === 'first' ? { ...at, first: true, internal: false } : { ...at, internal: false }, _count: { _all: true } }),
    db.user.groupBy({ by: [key], where: { ...at, isTeam: false }, _count: { _all: true } }),
    db.trip.groupBy({ by: [key], where: { ...at, ...notTeamTrip }, _count: { _all: true } }),
    db.purchase.groupBy({ by: [key, 'kind'], where: at, _count: { _all: true }, _sum: { amountCents: true } }),
  ]);
  const out: Record<string, ChannelCounts> = {};
  const row = (source: string | null | undefined) => (out[source || 'unknown'] ??= zero());
  for (const v of visits) row(v.source).visits += v._count._all;
  for (const u of users) row((u as Record<string, unknown>)[key] as string | null).signups += u._count._all;
  for (const t of trips) row((t as Record<string, unknown>)[key] as string | null).trips += t._count._all;
  for (const p of purchases) {
    const r = row((p as Record<string, unknown>)[key] as string | null);
    r.purchases += p._count._all;
    const f = KIND_FIELD[p.kind];
    if (f) r[f] += p._count._all;
    r.revenueCents += p._sum.amountCents ?? 0;
  }
  return out;
}

async function campaigns(db: Db, since: Date): Promise<CampaignRow[]> {
  const at = { createdAt: { gte: since } };
  const by = ['firstSource', 'firstMedium', 'firstCampaign', 'firstContent'] as const;
  const [visits, users, trips, purchases] = await Promise.all([
    db.visit.groupBy({ by: ['source', 'medium', 'campaign', 'content'], where: { ...at, first: true, internal: false, campaign: { not: null } }, _count: { _all: true } }),
    db.user.groupBy({ by: [...by], where: { ...at, isTeam: false, firstCampaign: { not: null } }, _count: { _all: true } }),
    db.trip.groupBy({ by: [...by], where: { ...at, ...notTeamTrip, firstCampaign: { not: null } }, _count: { _all: true } }),
    db.purchase.groupBy({ by: [...by, 'kind'], where: { ...at, firstCampaign: { not: null } }, _count: { _all: true }, _sum: { amountCents: true } }),
  ]);
  const rows = new Map<string, CampaignRow>();
  const row = (source: string | null, medium: string | null, campaign: string | null, content: string | null) => {
    const k = JSON.stringify([source, medium, campaign, content]);
    let r = rows.get(k);
    if (!r) rows.set(k, (r = { source: source || 'unknown', medium, campaign, content, ...zero() }));
    return r;
  };
  for (const v of visits) row(v.source, v.medium, v.campaign, v.content).visits += v._count._all;
  for (const u of users) row(u.firstSource, u.firstMedium, u.firstCampaign, u.firstContent).signups += u._count._all;
  for (const t of trips) row(t.firstSource, t.firstMedium, t.firstCampaign, t.firstContent).trips += t._count._all;
  for (const p of purchases) {
    const r = row(p.firstSource, p.firstMedium, p.firstCampaign, p.firstContent);
    r.purchases += p._count._all;
    const f = KIND_FIELD[p.kind];
    if (f) r[f] += p._count._all;
    r.revenueCents += p._sum.amountCents ?? 0;
  }
  return [...rows.values()]
    .sort((a, b) => b.purchases - a.purchases || b.signups - a.signups || b.trips - a.trips || b.visits - a.visits)
    .slice(0, 25);
}

export async function buildChannelStats(db: Db, now: Date): Promise<ChannelStats> {
  const d7 = new Date(now.getTime() - 7 * DAY);
  const d30 = new Date(now.getTime() - 30 * DAY);
  const [f7, f30, l7, l30, c30] = await Promise.all([bySide(db, 'first', d7), bySide(db, 'first', d30), bySide(db, 'last', d7), bySide(db, 'last', d30), campaigns(db, d30)]);
  return { model: 'first-touch', last7d: f7, last30d: f30, lastTouch: { last7d: l7, last30d: l30 }, campaigns30d: c30 };
}
