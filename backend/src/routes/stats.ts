import { seedMonthly } from '../gems/seedRun';
// Numbers for the AI Agency Brain (repo ai-workflow): read daily with the STATS_TOKEN header.
import { timingSafeEqual } from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { PARTNERS } from '../utils/partners';
import { recentErrors } from '../middleware/errors';
import { mapStatus, type MapStatus } from './tripMap';
import { userBreakdown } from './userBreakdown';
import { buildChannelStats, type ChannelStats } from './channelStats';
import { plannerBlock, type PlannerBlock } from '../utils/plannerHealth';
import { googleBlock, type GoogleBlock } from '../utils/googleUsage';
import { buildFunnelStats, type FunnelStats } from '../utils/funnel';
import { readPayments } from '../utils/payments';
import { buildClickStats, type ClickStats } from './clickStats';

export interface RoutifyStats {
  generatedAt: string;
  users: { total: number; last7d: number };
  /** 12 Dec: team, test accounts and real visitors, newest first (masked addresses). */
  people: ReturnType<typeof userBreakdown>;
  /** Trips of real visitors (our own scripts' trips are left out since 22 Dec, see ownTraffic). */
  trips: { total: number; last7d: number };
  /** 22 Dec: trips and visits of our own scripts (video captures, checks) in the last 7 days, kept apart; 25 Dec: clicks too. */
  ownTraffic: { trips7d: number; visits7d: number; clicks7d: number };
  plus: number;
  /** 25 Dec: booking clicks of real visitors only (last7d, byPartner); older rows of unknown origin and our own apart. */
  affiliateClicks: ClickStats;
  community: { pending: number; approved: number };
  /** The gem library and how far its first fill (seed) has come. */
  gems: { library: number; seedSearches: number; seedBudget: number };
  /** What is set up, by name only (never a key): the Brain's launch list ticks these off. */
  setup: { mapsStatic: MapStatus; stripe: boolean; partners: string[]; adminEmails: boolean; metaCapi: boolean };
  /** Server errors (5xx) in the last 24 hours, and the latest one. */
  health: { errors24h: number; lastError: { at: string; message: string } | null };
  /** 17 Dec: visits, sign-ups, trips and purchases per channel (first touch, with last touch beside it). */
  channels: ChannelStats;
  /** 24 Dec: is the trip planner working? Failures per reason (credit!), paid visitors hit, the planner's Claude spend. */
  planner: PlannerBlock;
  /** 2 Jan: this server's billed Google calls this month and what they cost at list price. */
  google: GoogleBlock;
  /** 24 Dec: how close people came to buying: paywall seen, offer opened, checkout started, paid; real traffic only. */
  funnel: FunnelStats;
}

const WEEK_MS = 7 * 86_400_000;

export async function buildStats(db: PrismaClient, now: Date): Promise<RoutifyStats> {
  const since = { createdAt: { gte: new Date(now.getTime() - WEEK_MS) } };
  const [users, users7, trips, trips7, ownTrips7, ownVisits7, plus, clicks, pending, approved, library, seedSearches, accounts, channels] = await Promise.all([
    db.user.count(),
    db.user.count({ where: since }),
    db.trip.count({ where: { internal: false } }),
    db.trip.count({ where: { ...since, internal: false } }),
    db.trip.count({ where: { ...since, internal: true } }),
    db.visit.count({ where: { ...since, internal: true } }),
    db.user.count({ where: { subscriptionTier: 'premium' } }),
    buildClickStats(db, now),
    db.post.count({ where: { status: 'pending' } }),
    db.post.count({ where: { status: 'public' } }),
    db.placeGem.count(),
    db.gemSearch.count({ where: { source: 'seed' } }),
    db.user.findMany({ orderBy: { createdAt: 'desc' }, take: 50, select: { email: true, isTeam: true, subscriptionTier: true, createdAt: true, _count: { select: { trips: true } } } }),
    buildChannelStats(db, now),
  ]);
  const planner = await plannerBlock(db, now);
  const google = await googleBlock(db, now);
  const funnel = await buildFunnelStats(db, now);
  const env = process.env;
  const set = (v?: string) => Boolean(v && !/YOUR_|^$/.test(v));
  return {
    generatedAt: now.toISOString(),
    users: { total: users, last7d: users7 },
    people: userBreakdown(accounts),
    trips: { total: trips, last7d: trips7 },
    ownTraffic: { trips7d: ownTrips7, visits7d: ownVisits7, clicks7d: clicks.own7d },
    plus,
    affiliateClicks: clicks,
    community: { pending, approved },
    gems: { library, seedSearches, seedBudget: seedMonthly() },
    setup: {
      mapsStatic: mapStatus(),
      // The app creates its prices itself (routes/stripe.ts), so the secret key is all it needs.
      stripe: set(env.STRIPE_SECRET_KEY),
      // Built-in deeplinks (Travelpayouts) earn without any setting, so they count too.
      partners: Object.entries(PARTNERS).filter(([id, p]) => set(p.param && env[p.param.env]) || set(env[p.deeplinkEnv ?? `${id.toUpperCase()}_DEEPLINK`]) || set(p.deeplink)).map(([id]) => id),
      adminEmails: set(env.ADMIN_EMAILS),
      // Meta Conversions API (22 Dec): both the pixel id and the server token are set (names only, never the token).
      metaCapi: set(env.META_PIXEL_ID) && set(env.META_CAPI_TOKEN),
    },
    health: recentErrors(now.getTime()),
    channels,
    planner,
    google,
    funnel,
  };
}

/** True only when a token is configured and the header matches it exactly. */
export function tokenMatches(header: unknown, configured = process.env.STATS_TOKEN): boolean {
  if (!configured || typeof header !== 'string' || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(configured);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function statsRouter(db: PrismaClient = prisma) {
  const router = Router();
  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    if (!tokenMatches(req.headers['x-stats-token'])) return res.status(401).json({ error: 'Unauthorized' });
    try {
      res.json(await buildStats(db, new Date()));
    } catch (err) {
      next(err);
    }
  });
  // 29 Dec: every paid checkout in our Stripe account with whether the buyer got it, for the Brain's customer list.
  router.get('/payments', async (req: Request, res: Response, next: NextFunction) => {
    if (!tokenMatches(req.headers['x-stats-token'])) return res.status(401).json({ error: 'Unauthorized' });
    try {
      res.json(await readPayments(db));
    } catch (err) {
      next(err);
    }
  });
  return router;
}
