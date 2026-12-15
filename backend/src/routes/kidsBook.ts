// The Onderweg-boekje (15 Dec): a printable activity book for children, made from a planned trip.
//   GET  /api/trips/:tripId/kids-book          → is it open for this viewer, the price
//   POST /api/trips/:tripId/kids-book/preview  { lang, names } → three marked preview pages (PNG)
//   POST /api/trips/:tripId/kids-book/pdf      { lang, names } → the PDF (Plus, or the book bought for this trip)
//   GET  /api/kids-book/samples[/:slug]        → the ten sample books for popular routes
// The children's names are only printed into the PDF: they are not stored, and a finished book is kept in memory for
// at most an hour so a second download is quick.
import { createHash } from 'node:crypto';
import { Router, type NextFunction, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { optionalAuth, type AuthRequest } from '../middleware/auth';
import { limit } from '../middleware/limits';
import { isLang, langOf, type Lang } from '../i18n/lang';
import { fromStoredTrip, planPages, type BookInput } from '../kidsBook/model';
import { bookPdf, previewPngs } from '../kidsBook/render';
import { bookUnlocked, cleanNames, KIDS_BOOK_CENTS } from '../kidsBook/access';
import { BookCache } from '../kidsBook/cache';
import { SAMPLE_BOOKS, sampleInput } from '../kidsBook/samples';
import { hasPlus } from '../utils/billing';

type Db = { trip: Pick<PrismaClient['trip'], 'findUnique'>; user: Pick<PrismaClient['user'], 'findUnique'> };

const HOUR = 60 * 60_000;
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
const keyOf = (input: BookInput, lang: Lang, names: string[], kind: string) => createHash('sha256').update(JSON.stringify({ input, lang, names, kind })).digest('hex');

export function kidsBookRouter(db: Db = prisma) {
  const router = Router();
  const cache = new BookCache(30, HOUR);
  const guard = limit('kids-book', 60, HOUR);

  async function load(req: AuthRequest) {
    const trip = await db.trip.findUnique({ where: { id: String(req.params.tripId) } });
    if (!trip) return null;
    const viewer = req.userId ? await db.user.findUnique({ where: { id: req.userId } }) : null;
    let planner: Record<string, unknown> = {};
    try {
      planner = JSON.parse(trip.planner || '{}');
    } catch {
      planner = {};
    }
    return { input: fromStoredTrip(trip), unlocked: bookUnlocked(planner, viewer), plus: hasPlus(viewer) };
  }
  const options = (req: AuthRequest) => ({ lang: isLang(req.body?.lang) ? req.body.lang : langOf(req.headers['x-lang']), names: cleanNames(req.body?.names) });

  router.get('/trips/:tripId/kids-book', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const t = await load(req);
      if (!t) return res.status(404).json({ error: 'Trip not found' });
      res.json({ unlocked: t.unlocked, plus: t.plus, priceCents: KIDS_BOOK_CENTS, pages: planPages(t.input).length });
    } catch (err) {
      next(err);
    }
  });

  router.post('/trips/:tripId/kids-book/preview', optionalAuth, guard, async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const t = await load(req);
      if (!t) return res.status(404).json({ error: 'Trip not found' });
      const o = options(req);
      const pngs = await previewPngs(t.input, o);
      res.set('Cache-Control', 'private, no-store');
      res.json({ pages: pngs.map((b) => `data:image/png;base64,${b.toString('base64')}`), total: planPages(t.input).length });
    } catch (err) {
      next(err);
    }
  });

  router.post('/trips/:tripId/kids-book/pdf', optionalAuth, guard, async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const t = await load(req);
      if (!t) return res.status(404).json({ error: 'Trip not found' });
      if (!t.unlocked) return res.status(402).json({ error: 'Buy the activity book first.' });
      const o = options(req);
      const key = keyOf(t.input, o.lang, o.names, 'pdf');
      const pdf = cache.get(key) ?? (await bookPdf(t.input, o));
      cache.set(key, pdf);
      res.set('Content-Type', 'application/pdf');
      res.set('Content-Disposition', `attachment; filename="roamgem-activity-book-${slug(t.input.from)}-${slug(t.input.to)}.pdf"`);
      res.set('Cache-Control', 'private, no-store');
      res.send(pdf);
    } catch (err) {
      next(err);
    }
  });

  router.get('/kids-book/samples', (_req, res) => {
    res.json({ samples: Object.entries(SAMPLE_BOOKS).map(([key, s]) => ({ key, title: s.title, from: s.input.from, to: s.input.to, pages: planPages(s.input).length })) });
  });

  router.get('/kids-book/samples/:key', guard, async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const key = req.params.key;
      if (!Object.prototype.hasOwnProperty.call(SAMPLE_BOOKS, key)) return res.status(404).json({ error: 'Not found' });
      const lang = isLang(req.query.lang) ? req.query.lang : langOf(req.headers['x-lang']);
      const input = sampleInput(key, lang);
      const ck = keyOf(input, lang, [], 'sample');
      const pdf = cache.get(ck) ?? (await bookPdf(input, { lang, names: [] }));
      cache.set(ck, pdf);
      res.set('Content-Type', 'application/pdf');
      res.set('Content-Disposition', `inline; filename="roamgem-activity-book-sample-${key}-${lang}.pdf"`);
      res.set('Cache-Control', 'public, max-age=86400');
      res.send(pdf);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
