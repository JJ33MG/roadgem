import { langOf } from '../i18n/lang';
import { sitemapXml } from '../seo/pages';
import { Router, Request, Response, NextFunction } from 'express';
import { autocompleteCities } from '../utils/google';
import { matchAreas } from '../utils/europeDestinations';
import dotenv from 'dotenv';
import { prisma } from '../utils/prisma';

dotenv.config();

const router = Router();

const MAX_SUGGESTIONS = 5;
/** At most this many famous areas, so Google's towns still show. */
const MAX_AREAS = 3;

// Google's answers per text and language: the same text typed again (or by the next visitor) costs no new call.
// Only answers with suggestions are kept (never cache empty results).
const googleCache = new Map<string, string[]>();
async function googleSuggestions(query: string, key: string, lang: string): Promise<string[]> {
  const id = `${lang}|${query.toLowerCase()}`;
  const hit = googleCache.get(id);
  if (hit) return hit;
  const found = await autocompleteCities(query, key, lang).catch(() => [] as string[]);
  if (found.length) {
    if (googleCache.size > 5000) googleCache.clear();
    googleCache.set(id, found);
  }
  return found;
}

// 22 Dec: the famous European areas (Lake Como, Cinque Terre, the Dolomites) first, then Google's towns,
// European ones before American ones.
router.get('/suggestions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = String(req.query.query || '').trim().slice(0, 100);
    if (!query) {
      return res.json([]);
    }

    const areas = matchAreas(query, MAX_AREAS);
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    const towns = apiKey ? await googleSuggestions(query, apiKey, langOf(req.headers['x-lang'])) : [];
    const seen = new Set(areas.map((a) => a.toLowerCase()));
    const suggestions = [...areas, ...towns.filter((t) => !seen.has(t.toLowerCase()))].slice(0, MAX_SUGGESTIONS);

    res.json(suggestions);
  } catch (err) {
    next(err);
  }
});

// GET /api/destinations/sitemap — XML sitemap for all destination pages
router.get('/sitemap', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const destinations = await prisma.destinationSeo.findMany({ select: { slug: true, updatedAt: true } });
    const xml = sitemapXml(destinations);

    res.set('Content-Type', 'application/xml');
    res.send(xml);
  } catch (err) {
    next(err);
  }
});

// GET /api/destinations/seo — list all destinations with SEO content
router.get('/seo', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const destinations = await (prisma as any).destinationSeo.findMany({
      select: { slug: true, destination: true, title: true, metaDescription: true, h1: true, updatedAt: true },
      orderBy: { destination: 'asc' },
    });

    // Also attach gem count per destination
    const gems = await prisma.destinationGem.groupBy({
      by: ['destination'],
      _count: { id: true },
    });
    const gemMap = Object.fromEntries(gems.map((g) => [g.destination, g._count.id]));

    const result = destinations.map((d: any) => ({
      ...d,
      gemCount: gemMap[d.destination] ?? 0,
    }));

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/destinations/seo/:slug — full SEO content for one destination
router.get('/seo/:slug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slug } = req.params;
    const seo = await (prisma as any).destinationSeo.findUnique({ where: { slug } });
    if (!seo) return res.status(404).json({ error: 'Destination not found' });

    const gems = await prisma.destinationGem.findMany({
      where: { destination: seo.destination },
      take: 6,
    });

    res.json({
      ...seo,
      topKeywords: JSON.parse(seo.topKeywords || '[]'),
      faq: JSON.parse(seo.faq || '[]'),
      internalLinkSuggestions: JSON.parse(seo.internalLinkSuggestions || '[]'),
      gems,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
