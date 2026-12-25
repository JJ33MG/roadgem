// Counts clicks on booking and rental links (affiliate partners), sent by the browser as a beacon.
import { Router, Request, Response } from 'express';
import { prisma } from '../utils/prisma';
import { optionalAuth, AuthRequest } from '../middleware/auth';
import { PARTNERS as PARTNER_LINKS, partnerTarget } from '../utils/partners';
import { parseTouch, readAttribution } from '../utils/attribution';
import { BROWSER_STEPS, funnelEvent, isEngagementStep, isFunnelProduct, isFunnelStep, recordFunnel } from '../utils/funnel';
import { isInternalRequest } from '../utils/internalTraffic';
import { readArm } from '../utils/offer';

const router = Router();

/** The partners the site links to (see frontend/src/lib/track.ts). */
const PARTNERS = new Set(['autoeurope', ...Object.keys(PARTNER_LINKS)]);
export const isKnownPartner = (p: unknown): p is string => typeof p === 'string' && PARTNERS.has(p);

/** A fixed-window counter per key, kept in memory (one instance; a restart resets it). */
export function rateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { start: number; count: number }>();
  return (key: string, now = Date.now()): boolean => {
    const h = hits.get(key);
    if (!h || now - h.start > windowMs) {
      if (hits.size > 10_000) hits.clear();
      hits.set(key, { start: now, count: 1 });
      return true;
    }
    h.count += 1;
    return h.count <= max;
  };
}

const allowClick = rateLimiter(30, 60_000);
const CUID = /^[a-z0-9]{20,40}$/;

router.post('/click', optionalAuth, async (req: AuthRequest, res: Response) => {
  const { partner, tripId } = (req.body ?? {}) as { partner?: unknown; tripId?: unknown };
  if (!isKnownPartner(partner)) return res.status(400).json({ error: 'Unknown partner' });
  if (!allowClick(req.ip ?? 'unknown')) return res.status(429).json({ error: 'Too many clicks' });
  try {
    await prisma.affiliateClick.create({
      data: { partner, tripId: typeof tripId === 'string' && CUID.test(tripId) ? tripId : null, userId: req.userId ?? null },
    });
  } catch {
    // A lost click count never breaks the visitor's way to the booking site.
  }
  res.status(204).end();
});

const allowVisit = rateLimiter(20, 60_000);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|monitor/i;

// A visit from a new source (17 Dec): the site sends one on a visitor's first page view and when they come back from
// another outside source. Stored without IP, user or any id: only where the visit came from. Bots and headless browsers
// are not stored; our own sessions (marker or script) are stored as internal and left out of /api/stats (22 Dec).
router.post('/visit', async (req: Request, res: Response) => {
  const { first, touch, internal } = (req.body ?? {}) as { first?: unknown; touch?: unknown; internal?: unknown };
  const t = parseTouch(touch);
  if (!t) return res.status(400).json({ error: 'No source' });
  if (BOT.test(String(req.headers['user-agent'] ?? ''))) return res.status(204).end();
  if (!allowVisit(req.ip ?? 'unknown')) return res.status(429).json({ error: 'Too many visits' });
  try {
    await prisma.visit.create({
      data: { first: first === true, source: t.source, medium: t.medium ?? null, campaign: t.campaign ?? null, content: t.content ?? null, referrer: t.referrer ?? null, landing: t.landing ?? null,
        // Our own sessions (22 Dec): the site's marker in the beacon (a beacon carries no header) or a script.
        internal: internal === true || isInternalRequest(req) },
    });
  } catch {
    // Counting is best effort.
  }
  res.status(204).end();
});

const allowFunnel = rateLimiter(30, 60_000);

// How close people came to buying (24 Dec): the two steps only the browser sees, as a beacon: the Trip pass block came
// into view (paywall_seen) or an offer was opened (offer_open). The checkout steps are recorded by the server itself.
// Stored without IP, user or any id: step, product, signed in or not, and the visit's first-touch source.
// Since 25 Dec also the trip page's engagement steps (trip_view, stay_10s, stay_30s, scroll_half; product trip_pass only).
router.post('/funnel', async (req: Request, res: Response) => {
  const { step, product, signedIn, internal } = (req.body ?? {}) as { step?: unknown; product?: unknown; signedIn?: unknown; internal?: unknown };
  if (!isFunnelStep(step) || !BROWSER_STEPS.includes(step) || !isFunnelProduct(product)) return res.status(400).json({ error: 'Unknown step' });
  if (isEngagementStep(step) && product !== 'trip_pass') return res.status(400).json({ error: 'Unknown step' });
  if (BOT.test(String(req.headers['user-agent'] ?? ''))) return res.status(204).end();
  if (!allowFunnel(req.ip ?? 'unknown')) return res.status(429).json({ error: 'Too many events' });
  await recordFunnel(prisma, funnelEvent(step, product, { signedIn: signedIn === true, internal: internal === true || isInternalRequest(req), attribution: readAttribution(req), arm: readArm(req) }));
  res.status(204).end();
});

// A partner link: counted, credited to RoamGem (affiliate id or network deep link), then on to the partner.
router.get('/go/:partner', optionalAuth, async (req: AuthRequest, res: Response) => {
  const to = partnerTarget(req.params.partner, String(req.query.to ?? ''));
  if (!to) return res.status(400).json({ error: 'Unknown partner link' });
  const tripId = String(req.query.trip ?? '');
  if (allowClick(req.ip ?? 'unknown')) {
    prisma.affiliateClick
      .create({ data: { partner: req.params.partner, tripId: CUID.test(tripId) ? tripId : null, userId: req.userId ?? null } })
      .catch(() => undefined); // counting never blocks the way to the partner
  }
  res.set('Cache-Control', 'no-store');
  res.redirect(302, to);
});

export default router;
