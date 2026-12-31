// The website's pages (SERVE_FRONTEND): index.html with each page's own title, description and canonical (pages.ts),
// and since 17 Dec its content and JSON-LD written in by the server (ssrBody.ts), so crawlers that do not run
// JavaScript read the page. Unknown addresses get a real 404 (the app still shows its page).
import type { Request, Response } from 'express';
import { NOT_FOUND, pageMeta, renderIndex, tripMeta } from './pages';
import { injectSsr, ssrPage, type SsrDb } from './ssrBody';
import { adScene, goTarget, injectAdLanding, injectTripData, pageLang, type AdAssets, type PublicTrip } from './adLanding';
import { isLang } from '../i18n/lang';
import type { PrismaClient } from '@prisma/client';
import { board, feed } from '../community/service';

export interface SiteDb extends SsrDb {
  /** A shared trip's link preview. */
  trip(id: string): Promise<{ id: string; startLocation: string; destination: string; days: number; totalDistance: number } | null>;
  /** A trip exactly as GET /api/trips/:id gives it to an anonymous viewer (26 Dec: written into the page). */
  publicTrip?(id: string): Promise<PublicTrip | null>;
}

/** A read kept for a few minutes: crawlers may ask for the community pages often, the feed changes slowly. */
function kept<T>(ms: number, load: () => Promise<T>): () => Promise<T> {
  let at = 0;
  let value: Promise<T> | null = null;
  return () => {
    if (!value || Date.now() - at > ms) {
      at = Date.now();
      value = load().catch((err) => { value = null; throw err; });
    }
    return value;
  };
}

/** The site's reads from Prisma. */
export const prismaSiteDb = (prisma: PrismaClient, publicTrip?: SiteDb['publicTrip']): SiteDb => ({
  publicTrip,
  trip: (id) => prisma.trip.findUnique({ where: { id }, select: { id: true, startLocation: true, destination: true, days: true, totalDistance: true } }),
  destination: (slug) => prisma.destinationSeo.findUnique({ where: { slug } }),
  destinations: () => prisma.destinationSeo.findMany({ select: { slug: true, destination: true, metaDescription: true }, orderBy: { destination: 'asc' } }),
  gems: (destination) => prisma.destinationGem.findMany({ where: { destination }, take: 6 }),
  moments: kept(5 * 60_000, async () => (await feed(prisma, null, { period: 'week' })).map((m) => ({ caption: m.caption, gem: m.gem.name, address: m.gem.address, by: m.by, likes: m.likes }))),
  explorers: kept(5 * 60_000, () => board(prisma, { period: 'week', take: 20 })),
});

export function siteHandler(indexHtml: string, db: SiteDb, assets: AdAssets | null = null) {
  return async (req: Request, res: Response) => {
    // An ad's short link: straight to its trip.
    const go = goTarget(req.path, req.originalUrl);
    if (go) return void res.redirect(302, go);
    // ?lang=xx: the page in that language (the app reads it too); road trips get their own title in it.
    let meta = pageMeta(req.path, req.query.lang);
    // A shared trip: its own title and route map for link previews (falls back to the general one).
    const shared = req.path.match(/^\/trips\/([A-Za-z0-9_-]+)$/);
    if (shared) {
      const trip = await db.trip(shared[1]).catch(() => null);
      if (trip) meta = tripMeta({ id: trip.id, from: trip.startLocation, to: trip.destination, days: trip.days, km: trip.totalDistance });
    }
    // The content only for pages Google may show; a database hiccup leaves the page as the app alone.
    const lang = isLang(req.query.lang) ? req.query.lang : undefined;
    let dbFailed = false;
    const ssr = meta?.index ? await ssrPage(req.path, lang, db, req.query).catch(() => { dbFailed = true; return null; }) : null;
    // A destination the database does not hold is a 404, not an empty page (soft 404).
    if (meta && !ssr && !dbFailed && /^\/destinations\/[^/]+\/?$/.test(req.path)) meta = null;
    let html = renderIndex(indexHtml, meta ?? NOT_FOUND);
    if (ssr) html = injectSsr(html, ssr, lang);
    // A trip page carries its trip; one opened from its ad also its first screen (adLanding.ts). Any problem: as before.
    const trip = shared && meta && db.publicTrip ? await db.publicTrip(shared[1]).catch(() => null) : null;
    if (shared && trip) {
      const scene = adScene(shared[1], req.query.from_ad);
      const tripLang = pageLang(req.query.lang, req.headers['accept-language']);
      res.vary('Accept-Language');
      html = scene && assets && (trip.itinerary?.length ?? 0) > 0
        ? injectAdLanding(html, { slug: scene, trip, lang: tripLang, assets })
        : injectTripData(html, trip, assets, tripLang);
    }
    res.status(meta ? 200 : 404).type('html').send(html);
  };
}
