import { describe, expect, it } from 'vitest';
import { pageMeta, renderIndex, sitemapXml } from './pages';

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
});
