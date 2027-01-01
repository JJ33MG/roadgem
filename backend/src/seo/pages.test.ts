import { describe, expect, it } from 'vitest';
import { pageMeta, renderIndex, sitemapXml, tripMeta } from './pages';

const HTML = `<html><head><title>RoamGem: plan a road trip with the gems on the way</title>
<meta name="description" content="old" />
<meta property="og:url" content="https://roamgem.com/" />
<meta property="og:title" content="old" />
<meta property="og:description" content="old" />
<meta name="twitter:title" content="old" />
<meta name="twitter:description" content="old" />
<link rel="canonical" href="https://roamgem.com/" />
</head><body><div id="root"></div></body></html>`;

describe('a page for every address (29 Nov review: every URL was one page for Google)', () => {
  it('gives each known page its own title, description and canonical', () => {
    const m = pageMeta('/pricing')!;
    expect(m.canonical).toBe('https://roamgem.com/pricing');
    expect(m.title).toMatch(/Pricing/);
    expect(m.index).toBe(true);
    expect(pageMeta('/destinations/lake-garda')!.canonical).toBe('https://roamgem.com/destinations/lake-garda');
  });

  it('keeps private and account pages out of Google, trips too', () => {
    expect(pageMeta('/dashboard')!.index).toBe(false);
    expect(pageMeta('/trips/abc123')!.index).toBe(false);
    expect(pageMeta('/login')!.index).toBe(false);
  });

  it('answers unknown addresses with nothing, so the server can send a 404', () => {
    expect(pageMeta('/wp-admin')).toBeNull();
    expect(pageMeta('/pricing/extra')).toBeNull();
  });

  it('drops a trailing slash and query from the canonical', () => {
    expect(pageMeta('/plan/')!.canonical).toBe('https://roamgem.com/plan');
  });

  it('writes the page meta into the html and adds noindex where needed', () => {
    const out = renderIndex(HTML, pageMeta('/pricing')!);
    expect(out).toContain('<link rel="canonical" href="https://roamgem.com/pricing" />');
    expect(out).toContain('<meta property="og:url" content="https://roamgem.com/pricing" />');
    expect(out).not.toContain('content="old"');
    expect(out).not.toContain('noindex');
    const hidden = renderIndex(HTML, pageMeta('/dashboard')!);
    expect(hidden).toContain('<meta name="robots" content="noindex" />');
  });

  it('escapes text so a destination name cannot break the html', () => {
    expect(renderIndex(HTML, { title: "Cash $& $' $`", description: 'd', canonical: 'https://roamgem.com/x', index: true })).toContain("<title>Cash $&amp; $' $`</title>");
    const out = renderIndex(HTML, { title: 'A "b" <c>', description: 'd & e', canonical: 'https://roamgem.com/x', index: true });
    expect(out).toContain('<title>A &quot;b&quot; &lt;c&gt;</title>');
    expect(out).toContain('content="d &amp; e"');
  });

  it('lists the public pages and every destination in the sitemap on roamgem.com', () => {
    const xml = sitemapXml([{ slug: 'lake-garda', updatedAt: new Date('2026-11-20T00:00:00Z') }]);
    expect(xml).toContain('<loc>https://roamgem.com/</loc>');
    expect(xml).toContain('<loc>https://roamgem.com/pricing</loc>');
    expect(xml).toContain('<loc>https://roamgem.com/destinations/lake-garda</loc>');
    expect(xml).toContain('<lastmod>2026-11-20</lastmod>');
    expect(xml).not.toContain('roadgem');
    expect(xml).not.toContain('/dashboard');
  });

  it('leaves the destinations page out while there are no destinations', () => {
    expect(sitemapXml([])).not.toContain('/destinations<');
    expect(sitemapXml([{ slug: 'lake-garda', updatedAt: new Date('2026-11-20T00:00:00Z') }])).toContain('/destinations</loc>');
  });

  it('gives a shared trip its own preview: route, days, km and the route map', () => {
    const m = tripMeta({ id: 'abc', from: 'Brussels, Belgium', to: 'Chamonix, France', days: 4, km: 873.4 });
    expect(m.title).toBe('Brussels to Chamonix · 4 days · 873 km | RoamGem');
    expect(m.index).toBe(false);
    expect(m.image).toBe('https://roamgem.com/api/trips/abc/map?w=640&h=336');
    const html = renderIndex('<head><title>x</title><meta property="og:image" content="https://roamgem.com/og-image.jpg" /><meta name="twitter:image" content="https://roamgem.com/og-image.jpg" /></head>', m);
    expect(html).toContain('<meta property="og:image" content="https://roamgem.com/api/trips/abc/map?w=640&amp;h=336" />');
    expect(html).toContain('<meta name="twitter:image" content="https://roamgem.com/api/trips/abc/map?w=640&amp;h=336" />');
  });
});

describe('one page in six languages for Google (QA 9 Dec, S13: no hreflang)', () => {
  const HTML_LANG = HTML.replace('<html>', '<html lang="en">');

  it('lists every language of a public page, with ?lang=, and the plain address as x-default', () => {
    const out = renderIndex(HTML_LANG, pageMeta('/road-trips/norway-fjords-campervan')!);
    const base = 'https://roamgem.com/road-trips/norway-fjords-campervan';
    expect(out).toContain(`<link rel="alternate" hreflang="x-default" href="${base}" />`);
    for (const l of ['en', 'nl', 'fr', 'de', 'es', 'it']) expect(out).toContain(`<link rel="alternate" hreflang="${l}" href="${base}${l === 'en' ? '' : `?lang=${l}`}" />`);
    expect(out.match(/rel="alternate" hreflang=/g)).toHaveLength(7);
    expect(renderIndex(HTML_LANG, pageMeta('/')!)).toContain('<link rel="alternate" hreflang="de" href="https://roamgem.com/?lang=de" />');
  });

  it('gives no language alternates to pages kept out of Google', () => {
    expect(renderIndex(HTML_LANG, pageMeta('/dashboard')!)).not.toContain('hreflang');
    expect(renderIndex(HTML_LANG, tripMeta({ id: 'abc', from: 'A', to: 'B', days: 2, km: 10 }))).not.toContain('hreflang');
  });

  it('keeps the meta English without ?lang=', () => {
    const m = pageMeta('/road-trips/norway-fjords-campervan')!;
    expect(m.title).toMatch(/^Norway's fjords by campervan/);
    expect(m.canonical).toBe('https://roamgem.com/road-trips/norway-fjords-campervan');
    expect(renderIndex(HTML_LANG, m)).toContain('<html lang="en">');
  });

  it('writes a road trip\'s own title and tagline in the ?lang= language, its canonical that language\'s address', () => {
    const m = pageMeta('/road-trips/norway-fjords-campervan', 'de')!;
    expect(m.title).toMatch(/Fjord/);
    expect(m.title).not.toMatch(/campervan:/);
    expect(m.title).toMatch(/\| RoamGem$/);
    expect(m.description).not.toBe(pageMeta('/road-trips/norway-fjords-campervan')!.description);
    expect(m.canonical).toBe('https://roamgem.com/road-trips/norway-fjords-campervan?lang=de');
    const out = renderIndex(HTML_LANG, m);
    expect(out).toContain('<html lang="de">');
    expect(out).toContain('<link rel="alternate" hreflang="x-default" href="https://roamgem.com/road-trips/norway-fjords-campervan" />');
  });

  it('writes the main pages\' title and description in each language, at the length Google shows (26 Dec)', () => {
    for (const p of ['/', '/plan', '/pricing', '/road-trips']) {
      const seen = new Set<string>();
      for (const l of ['en', 'nl', 'fr', 'de', 'es', 'it']) {
        const m = pageMeta(p, l)!;
        expect(m.title.length, `${p} ${l}`).toBeLessThanOrEqual(65);
        expect(m.title, `${p} ${l}`).toContain('RoamGem');
        expect(m.description.length, `${p} ${l}`).toBeGreaterThanOrEqual(70);
        expect(m.description.length, `${p} ${l}`).toBeLessThanOrEqual(160);
        expect(m.canonical).toBe(`https://roamgem.com${p}${l === 'en' ? '' : `?lang=${l}`}`);
        expect(m.index).toBe(true);
        seen.add(m.title); seen.add(m.description);
      }
      expect(seen.size, p).toBe(12);
    }
  });

  it('gives a lastmod only where the day is known, never "today" for every page (26 Dec)', () => {
    const xml = sitemapXml([]);
    expect(xml).not.toContain(`<lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>`);
    expect(xml).toMatch(/<loc>https:\/\/roamgem\.com\/plan<\/loc><priority>/);
    expect(xml).toMatch(/<loc>https:\/\/roamgem\.com\/costs<\/loc><lastmod>\d{4}-\d\d-\d\d<\/lastmod>/);
  });

  it('keeps other pages\' meta English with ?lang=, and ignores a language we do not speak', () => {
    const m = pageMeta('/pricing', 'fr')!;
    expect(m.title).toBe('Tarifs\u00a0: gratuit, Trip pass ou Plus | RoamGem');
    expect(pageMeta('/gift', 'fr')!.title).toMatch(/^Give a road trip/);
    expect(m.canonical).toBe('https://roamgem.com/pricing?lang=fr');
    expect(pageMeta('/pricing', 'xx')!.canonical).toBe('https://roamgem.com/pricing');
    expect(pageMeta('/road-trips/norway-fjords-campervan', 'en')!.title).toMatch(/^Norway's fjords/);
  });
});

describe('ad short links (24 Dec)', () => {
  it('serves /go/<slug> as an app page that is not indexed, never a 404', () => {
    const m = pageMeta('/go/story-dolomites');
    expect(m).not.toBeNull();
    expect(m!.index).toBe(false);
    expect(pageMeta('/go/Bad Slug!')).toBeNull();
  });
});
