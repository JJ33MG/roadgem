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
    const out = renderIndex(HTML, { title: 'A "b" <c>', description: 'd & e', canonical: 'https://roamgem.com/x', index: true });
    expect(out).toContain('<title>A &quot;b&quot; &lt;c&gt;</title>');
    expect(out).toContain('content="d &amp; e"');
  });

  it('lists the public pages and every destination in the sitemap on roamgem.com', () => {
    const xml = sitemapXml([{ slug: 'lake-garda', updatedAt: new Date('2026-11-20T00:00:00Z') }], new Date('2026-11-29T00:00:00Z'));
    expect(xml).toContain('<loc>https://roamgem.com/</loc>');
    expect(xml).toContain('<loc>https://roamgem.com/pricing</loc>');
    expect(xml).toContain('<loc>https://roamgem.com/destinations/lake-garda</loc>');
    expect(xml).toContain('<lastmod>2026-11-20</lastmod>');
    expect(xml).not.toContain('roadgem');
    expect(xml).not.toContain('/dashboard');
  });

  it('leaves the destinations page out while there are no destinations', () => {
    expect(sitemapXml([], new Date('2026-12-09T00:00:00Z'))).not.toContain('/destinations<');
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
