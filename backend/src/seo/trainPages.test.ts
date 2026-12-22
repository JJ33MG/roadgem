// Train trip test pages (22 Dec): English only, every number sourced and dated, no invented places, in the sitemap
// and server-written for crawlers, with an honest call to action (RoamGem plans road trips; trains are considered).
import { describe, expect, it } from 'vitest';
import { INTERRAIL, TRAINS_CHECKED, TRAIN_ROUTES, findTrainRoute, gemsIn, trainPagePaths, trainRouteView, trainSource } from './trainPages';
import { ROAD_TRIPS } from './roadTrips';
import { findCostRoute } from './roadTrips';
import { pageMeta, renderIndex, sitemapXml } from './pages';
import { DESC_MAX, DESC_MIN, TITLE_MAX } from './fit';

describe('the train routes', () => {
  it('has 3 to 5 pages with unique lower-case slugs like the cost pages', () => {
    expect(TRAIN_ROUTES.length).toBeGreaterThanOrEqual(3);
    expect(TRAIN_ROUTES.length).toBeLessThanOrEqual(5);
    expect(new Set(TRAIN_ROUTES.map((r) => r.slug)).size).toBe(TRAIN_ROUTES.length);
    for (const r of TRAIN_ROUTES) expect(r.slug).toMatch(/^[a-z]+-to-[a-z]+$/);
    expect(findTrainRoute('amsterdam-to-vienna')?.to).toBe('Vienna');
    expect(findTrainRoute('nowhere')).toBeUndefined();
  });

  it('cites a known source for every option, stop and price, and the pass prices too', () => {
    const all = TRAIN_ROUTES.flatMap((r) => [...r.options, ...r.stops, ...r.tickets].map((x) => [r.slug, x.sources] as const));
    for (const [slug, sources] of all) {
      expect(sources.length, slug).toBeGreaterThan(0);
      for (const id of sources) expect(trainSource(id), `${slug}: ${id}`).toBeTruthy();
    }
    for (const id of [...INTERRAIL.sources, ...INTERRAIL.noteSources]) expect(trainSource(id)).toBeTruthy();
  });

  it('says "about" for travel times instead of a fake exact minute', () => {
    for (const r of TRAIN_ROUTES) for (const o of r.options) expect(o.time, `${r.slug} ${o.title}`).toMatch(/^about /);
  });

  it('keeps the Interrail prices consistent: youth 25% and senior 10% below the adult price', () => {
    for (const row of INTERRAIL.rows) {
      expect(row.youth).toBe(Math.round(row.adult * 0.75));
      expect(row.senior).toBe(Math.round(row.adult * 0.9));
    }
  });

  it('shows only gems that RoamGem\'s own road trips hold, never invented places', () => {
    const known = new Set(ROAD_TRIPS.flatMap((t) => t.stops.flatMap((s) => s.gems.map((g) => `${s.name}|${g.name}`))));
    for (const r of TRAIN_ROUTES) for (const s of trainRouteView(r).stops) for (const g of s.gems) expect(known).toContain(`${s.town}|${g.name}`);
    expect(gemsIn('Florence').map((g) => g.name)).toContain('Boboli Gardens');
    expect(gemsIn('Atlantis')).toEqual([]);
  });

  it('numbers the sources in order of first use, each with its address, and dates the page', () => {
    const v = trainRouteView(findTrainRoute('amsterdam-to-rome')!);
    expect(v.sources.map((s) => s.n)).toEqual(v.sources.map((_, i) => i + 1));
    expect(new Set(v.sources.map((s) => s.id)).size).toBe(v.sources.length);
    for (const s of v.sources) expect(s.url).toMatch(/^https:\/\//);
    const cited = new Set([...v.options, ...v.stops, ...v.tickets].flatMap((x) => x.refs).concat(v.pass.refs, v.pass.noteRefs));
    expect([...cited].sort((a, b) => a - b)).toEqual(v.sources.map((s) => s.n));
    expect(v.checked).toBe(TRAINS_CHECKED);
  });

  it('links the same route by car in the planner, and the drive-cost page only where one exists', () => {
    for (const r of TRAIN_ROUTES) {
      expect(r.planFrom).toMatch(/^[A-Z][a-z]+, [A-Z]/);
      expect(r.planTo).toMatch(/^[A-Z][a-z]+, [A-Z]/);
      if (r.costSlug) expect(findCostRoute(r.costSlug), r.slug).toBeTruthy();
    }
  });
});

describe('meta and sitemap for the train pages', () => {
  it('gives each page its own fitting English title, description and canonical, indexable', () => {
    for (const p of trainPagePaths()) {
      const m = pageMeta(p)!;
      expect(m, p).toBeTruthy();
      expect(m.canonical).toBe(`https://roamgem.com${p}`);
      expect(m.index).toBe(true);
      expect(m.langs).toEqual(['en']);
      expect(m.title.length).toBeLessThanOrEqual(TITLE_MAX);
      expect(m.description.length).toBeGreaterThanOrEqual(DESC_MIN);
      expect(m.description.length).toBeLessThanOrEqual(DESC_MAX);
    }
    expect(new Set(trainPagePaths().map((p) => pageMeta(p)!.title)).size).toBe(trainPagePaths().length);
    expect(pageMeta('/trains/nowhere')).toBeNull();
  });

  it('keeps an English canonical with ?lang= and lists only English as an alternate', () => {
    const m = pageMeta('/trains/amsterdam-to-vienna', 'nl')!;
    expect(m.canonical).toBe('https://roamgem.com/trains/amsterdam-to-vienna');
    const html = renderIndex('<html lang="en"><head><link rel="canonical" href="x" /></head><body></body></html>', pageMeta('/trains/amsterdam-to-vienna')!);
    expect(html).toContain('hreflang="en" href="https://roamgem.com/trains/amsterdam-to-vienna?lang=en"');
    expect(html).not.toContain('hreflang="nl"');
  });

  it('lists the overview and every train page in the sitemap, once each', () => {
    const xml = sitemapXml([]);
    for (const p of trainPagePaths()) expect(xml.split(`<loc>https://roamgem.com${p}</loc>`).length - 1, p).toBe(1);
  });
});
