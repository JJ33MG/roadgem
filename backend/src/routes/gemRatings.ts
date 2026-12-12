// Gem ratings under /api/community (12 Dec): rate a gem of your trip after the visit, read the totals, report a note;
// the Brain reads the quietly flagged gems and can take a note down (both with the stats token).
import { Router, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { optionalAuth, requireAuth, AuthRequest } from '../middleware/auth';
import { checkPendingNotes, flaggedGems, hideNote, MIN_RATINGS, rateGem, ratingsFor, removeRating, reportNote } from '../community/ratings';
import type { ReportReason } from '../community/report';
import { rateLimiter } from './track';
import { tokenMatches } from './stats';
import { tellBrain } from '../utils/brain';

type Handler = (req: AuthRequest, res: Response) => Promise<unknown>;
const wrap = (h: Handler) => (req: AuthRequest, res: Response, next: NextFunction) => h(req, res).catch(next);
const editKey = (req: AuthRequest) => (typeof req.headers['x-edit-key'] === 'string' ? req.headers['x-edit-key'] : undefined);
const brainOnly = (req: AuthRequest, res: Response) => {
  if (tokenMatches(req.headers['x-stats-token'])) return true;
  res.status(401).json({ error: 'Unauthorized' });
  return false;
};

export function gemRatingsRouter(db: PrismaClient = prisma) {
  const router = Router();
  const allowRate = rateLimiter(30, 60 * 60_000);
  const allowReport = rateLimiter(20, 60 * 60_000);

  // Before /gem-ratings/:placeId, so "flagged" is never read as a place.
  router.get('/gem-ratings/flagged', wrap(async (req, res) => {
    if (!brainOnly(req, res)) return;
    res.json({ minRatings: MIN_RATINGS, flagged: await flaggedGems(db) });
  }));

  router.get('/gem-ratings', optionalAuth, wrap(async (req, res) => {
    const placeIds = String(req.query.placeIds ?? '').split(',').map((p) => p.trim()).filter(Boolean);
    const tripId = typeof req.query.tripId === 'string' && req.query.tripId ? req.query.tripId : undefined;
    res.set('Cache-Control', 'private, no-store');
    res.json(await ratingsFor(db, { placeIds, viewerId: req.userId ?? null, tripId, editKey: editKey(req) }));
  }));

  router.put('/gem-ratings/:placeId', requireAuth, wrap(async (req, res) => {
    if (!allowRate(req.userId!)) return res.status(429).json({ error: 'That is a lot of ratings. Try again in an hour.' });
    const { tripId, recommend, note } = (req.body ?? {}) as { tripId?: unknown; recommend?: unknown; note?: unknown };
    const saved = await rateGem(db, { userId: req.userId!, tripId: String(tripId ?? ''), placeId: req.params.placeId, recommend, note, editKey: editKey(req) });
    // The note is checked right away (like a photo); the sweep tries again when the check fails.
    if (saved.mine.noteStatus === 'pending') void checkPendingNotes(db, undefined, [saved.id]).catch(() => undefined);
    res.json(saved);
  }));

  router.delete('/gem-ratings/:placeId', requireAuth, wrap(async (req, res) => {
    res.json(await removeRating(db, req.userId!, req.params.placeId));
  }));

  router.post('/gem-ratings/:id/report', optionalAuth, wrap(async (req, res) => {
    if (!allowReport(req.userId ?? req.ip ?? 'anon')) return res.status(429).json({ error: 'Thanks! That is a lot of feedback for one hour: try again later.' });
    res.json(await reportNote(db, {
      ratingId: req.params.id, reason: String(req.body?.reason ?? '') as ReportReason, note: String(req.body?.note ?? ''), reporterId: req.userId ?? null, email: String(req.body?.email ?? ''),
    }, (message) => tellBrain({ kind: 'feedback', type: 'report', message, page: `/gem-note/${req.params.id}` })));
  }));

  router.post('/gem-ratings/:id/hide', wrap(async (req, res) => {
    if (!brainOnly(req, res)) return;
    res.json(await hideNote(db, req.params.id));
  }));

  return router;
}
