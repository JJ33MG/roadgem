// What Google and link previews see for each address. The site is a single-page app, so the server writes the
// right title, description and canonical into index.html per page, and answers unknown addresses with a 404
// (29 Nov review: every URL returned 200 with canonical "/", so Google saw one page).

export const SITE = 'https://roamgem.com';

export interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  /** false: keep out of Google (accounts, private trips). */
  index: boolean;
}

const BRAND = 'RoamGem';
const DEFAULT_DESC = 'Plan a European road trip: the days, a bed every night, real costs and the gems along the route. Free for your first trip.';

type Route = { re: RegExp; title: (m: RegExpMatchArray) => string; description?: string; index: boolean };

const titleCase = (slug: string) => slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

const ROUTES: Route[] = [
  { re: /^\/$/, title: () => `${BRAND}: plan a road trip with the gems on the way`, index: true },
  { re: /^\/plan$/, title: () => `Plan your road trip | ${BRAND}`, description: 'Pick your start, your stops and your vehicle; RoamGem plans the days, the nights, the costs and the gems on the way.', index: true },
  { re: /^\/pricing$/, title: () => `Pricing: free, Trip pass or Plus | ${BRAND}`, description: 'Your first trip is free. A Trip pass unlocks one trip; Plus unlocks every trip, hidden gems and more.', index: true },
  { re: /^\/destinations$/, title: () => `Road trip destinations in Europe | ${BRAND}`, description: 'Road trip ideas across Europe, with the checked gems, the nights and the costs for each route.', index: true },
  { re: /^\/destinations\/([a-z0-9-]+)$/, title: (m) => `${titleCase(m[1])} road trip | ${BRAND}`, description: undefined, index: true },
  { re: /^\/community$/, title: () => `Moments from the road | ${BRAND} community`, description: 'Photos from travellers at the gems along Europe\'s roads. Add a gem you like to your own trip.', index: true },
  { re: /^\/community\/explorers$/, title: () => `Top explorers | ${BRAND} community`, description: 'The travellers who share the most moments at the gems of Europe.', index: true },
  { re: /^\/privacy$/, title: () => `Privacy | ${BRAND}`, index: true },
  { re: /^\/terms$/, title: () => `Terms | ${BRAND}`, index: true },
  { re: /^\/trips\/[A-Za-z0-9_-]+$/, title: () => `A road trip planned with ${BRAND}`, index: false },
  { re: /^\/(login|signup|dashboard)$/, title: () => BRAND, index: false },
  { re: /^\/community\/(post|suggest|moderate)$/, title: () => `${BRAND} community`, index: false },
];

/** Meta for a path, or null when no page lives there (send a 404). */
export function pageMeta(rawPath: string): PageMeta | null {
  const path = rawPath.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  for (const r of ROUTES) {
    const m = path.match(r.re);
    if (m) {
      const title = r.title(m);
      const description = r.description ?? (r.re.source.includes('destinations\\/') ? `Plan a ${titleCase(m[1] ?? '')} road trip: the days, the nights, the costs and the gems on the way.` : DEFAULT_DESC);
      return { title, description, canonical: `${SITE}${path === '/' ? '/' : path}`, index: r.index };
    }
  }
  return null;
}

export const NOT_FOUND: PageMeta = { title: `Page not found | ${BRAND}`, description: DEFAULT_DESC, canonical: `${SITE}/`, index: false };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** index.html with this page's title, description, canonical and share tags. */
export function renderIndex(html: string, m: PageMeta): string {
  const t = esc(m.title);
  const d = esc(m.description);
  const c = esc(m.canonical);
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${d}" />`)
    .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${c}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${t}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${d}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${t}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${d}" />`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${c}" />`);
  if (!m.index) out = out.replace('</head>', '<meta name="robots" content="noindex" />\n</head>');
  return out;
}

const PUBLIC = ['/', '/plan', '/pricing', '/destinations', '/community', '/community/explorers', '/privacy', '/terms'];

export function sitemapXml(destinations: { slug: string; updatedAt: Date }[], now = new Date()): string {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const urls = [
    ...PUBLIC.map((p) => ({ loc: `${SITE}${p}`, lastmod: day(now), priority: p === '/' ? '1.0' : '0.8' })),
    ...destinations.map((d) => ({ loc: `${SITE}/destinations/${d.slug}`, lastmod: day(new Date(d.updatedAt)), priority: '0.7' })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.priority}</priority></url>`).join('\n')}
</urlset>`;
}
