// The discount popup (24 Dec): POST /api/offer/popup { arm, signedIn, internal, attribution }. The site calls it once
// per visitor, at the popup's moment (2 minutes of visible time on a trip page after its paywall was seen). Both arms
// record funnel step offer_popup_seen with their arm; only the popup arm gets the signed 24-hour token that the Plus
// checkout needs for the 50% first month. Stored like every funnel row: no IP, email, user or trip id.
import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { optionalAuth, AuthRequest } from '../middleware/auth';
import { readAttribution } from '../utils/attribution';
import { funnelEvent, recordFunnel } from '../utils/funnel';
import { isInternalRequest } from '../utils/internalTraffic';
import { hasPlus } from '../utils/billing';
import { isArm, issueOfferToken } from '../utils/offer';
import { rateLimiter } from './track';

const router = Router();
const allow = rateLimiter(10, 60_000);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|monitor/i;

router.post('/popup', optionalAuth, async (req: AuthRequest, res: Response) => {
  const { arm, signedIn, internal } = (req.body ?? {}) as { arm?: unknown; signedIn?: unknown; internal?: unknown };
  if (!isArm(arm)) return res.status(400).json({ error: 'Unknown arm' });
  if (BOT.test(String(req.headers['user-agent'] ?? ''))) return res.status(204).end();
  if (!allow(req.ip ?? 'unknown')) return res.status(429).json({ error: 'Too many requests' });
  if (req.userId) {
    const user = await prisma.user.findUnique({ where: { id: req.userId } }).catch(() => null);
    if (hasPlus(user)) return res.status(409).json({ error: 'You already have Plus.' });
  }
  await recordFunnel(prisma, funnelEvent('offer_popup_seen', 'plus', { signedIn: signedIn === true || !!req.userId, internal: internal === true || isInternalRequest(req), attribution: readAttribution(req), arm }));
  if (arm === 'control') return res.status(204).end();
  res.set('Cache-Control', 'no-store');
  res.json(issueOfferToken(new Date()));
});

export default router;
