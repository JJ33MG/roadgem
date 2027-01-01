// What Google and link previews see for each address. The site is a single-page app, so the server writes the
// right title, description and canonical into index.html per page, and answers unknown addresses with a 404
// (29 Nov review: every URL returned 200 with canonical "/", so Google saw one page).
// One address per page, the language chosen in the app; ?lang=xx opens it in that language (QA 9 Dec, S13), so
// public pages list those addresses as hreflang alternates, with the plain address as x-default.
import { ROAD_TRIPS, findRoadTrip } from './roadTrips';
import { COST_LANGS, costPageText, isCostLang, sitemapCostPaths } from './costPages';
import { TABLES } from '../costs/tables';
import { TRAINS_CHECKED, TRAINS_OVERVIEW, findTrainRoute, trainPagePaths } from './trainPages';
import { localizeRoadTrip } from './roadTripsI18n';
import { LANGS, isLang, type Lang } from '../i18n/lang';
import { fitDescription, fitTitle, fullTitle } from './fit';

export const SITE = 'https://roamgem.com';

export interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  /** false: keep out of Google (accounts, private trips). */
  index: boolean;
  /** The share image (og:image); the site's default when absent. */
  image?: string;
  /** The language asked for with ?lang=; the page's <html lang> and its canonical address carry it. */
  lang?: Lang;
  /** The languages the page is written in (its hreflang alternates); all six when absent. */
  langs?: readonly Lang[];
}

const town = (place: string) => place.split(',')[0].trim();

/** A shared trip's own preview for WhatsApp and Facebook: "Brussels to Chamonix · 4 days · 873 km" with its route map (QA 9 Dec). */
export function tripMeta(t: { id: string; from: string; to: string; days: number; km: number }): PageMeta {
  const route = `${town(t.from)} to ${town(t.to)}`;
  const km = Math.round(t.km);
  return {
    title: `${route} · ${t.days} days${km > 0 ? ` · ${km} km` : ''} | ${BRAND}`,
    description: `A ${t.days}-day road trip from ${town(t.from)} to ${town(t.to)}: the days, the nights, the costs and the gems on the way.`,
    canonical: `${SITE}/trips/${t.id}`,
    index: false,
    image: `${SITE}/api/trips/${encodeURIComponent(t.id)}/map?w=640&h=336`,
  };
}

const BRAND = 'RoamGem';
const DEFAULT_DESC = 'Plan a European road trip: the days, a bed every night, real costs and the gems along the route. Free for your first trip.';

type Route = { re: RegExp; title: (m: RegExpMatchArray) => string; description?: string; index: boolean };

const titleCase = (slug: string) => slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

const ROUTES: Route[] = [
  { re: /^\/$/, title: () => `${BRAND}: plan a road trip with the gems on the way`, index: true },
  { re: /^\/plan$/, title: () => `Plan your Europe road trip with real costs | ${BRAND}`, description: 'Pick your start, your stops and your vehicle; RoamGem plans the days, the nights, the costs and the gems on the way.', index: true },
  // Ad short links (24 Dec): the app redirects /go/<slug> to the video's trip; an app page, never indexed.
  { re: /^\/go\/[a-z0-9-]+$/, title: () => `Your road trip | ${BRAND}`, index: false },
  { re: /^\/pricing$/, title: () => `Pricing: free, Trip pass or Plus | ${BRAND}`, description: 'Your first trip is free. A Trip pass unlocks one trip; Plus unlocks every trip, hidden gems and more.', index: true },
  { re: /^\/destinations$/, title: () => `Road trip destinations in Europe | ${BRAND}`, description: 'Road trip ideas across Europe, with the checked gems, the nights and the costs for each route.', index: true },
  { re: /^\/destinations\/([a-z0-9-]+)$/, title: (m) => `${titleCase(m[1])} road trip | ${BRAND}`, description: undefined, index: true },
  { re: /^\/community$/, title: () => `Moments from the road | ${BRAND} community`, description: 'Photos from travellers at the gems along Europe\'s roads. Add a gem you like to your own trip.', index: true },
  { re: /^\/community\/explorers$/, title: () => `Top explorers | ${BRAND} community`, description: 'The travellers who share the most moments at the gems along Europe\'s roads, in the RoamGem community.', index: true },
  { re: /^\/road-trips$/, title: () => `Ready-made road trips in Europe | ${BRAND}`, description: 'Road trips planned day by day, with the gems at every stop and the driving costs. Open for everyone; plan one as your own trip.', index: true },
  { re: /^\/costs$/, title: () => `What does the drive cost? Tolls, vignettes and fuel | ${BRAND}`, description: 'Tolls, vignettes and fuel for popular road trips from the Netherlands, Belgium and Germany, by car, electric car, campervan and caravan.', index: true },
  { re: /^\/gift$/, title: () => `Give a road trip: a RoamGem gift voucher | ${BRAND}`, description: 'Give a year of RoamGem Plus or a Trip pass: pay once, print the voucher, and the receiver plans their road trip with every gem.', index: true },
  { re: /^\/gift\/[A-Za-z0-9-]+$/, title: () => `A RoamGem gift voucher`, index: false },
  { re: /^\/privacy$/, title: () => `Privacy policy | ${BRAND}`, description: 'What RoamGem keeps about you when you plan a road trip, who processes it, how long we keep it and your rights. We never sell it.', index: true },
  { re: /^\/terms$/, title: () => `Terms of use | ${BRAND}`, description: 'The terms for using RoamGem: AI-planned trips, cost estimates, partner links, Plus and the Trip pass, community photos and liability.', index: true },
  { re: /^\/trips\/[A-Za-z0-9_-]+$/, title: () => `A road trip planned with ${BRAND}`, index: false },
  { re: /^\/(login|signup|dashboard)$/, title: () => BRAND, index: false },
  { re: /^\/community\/(post|suggest|moderate)$/, title: () => `${BRAND} community`, index: false },
];

/** The /costs overview in the languages its pages are written in (English is in ROUTES). */
const COSTS_META: Record<Exclude<Lang, 'en'>, { title: string; description: string }> = {
  nl: {
    title: 'Wat kost de rit? Tol, vignetten en brandstof',
    description: 'Tol, vignetten en brandstof voor populaire roadtrips vanuit Nederland, België en Duitsland, met de auto, elektrisch, met de camper en met de caravan.',
  },
  de: {
    title: 'Was kostet die Fahrt? Maut, Vignetten und Sprit',
    description: 'Maut, Vignetten und Sprit für beliebte Roadtrips aus Deutschland, den Niederlanden und Belgien, mit Auto, Elektroauto, Wohnmobil und Wohnwagen.',
  },
  fr: {
    title: 'Combien coûte le trajet\u00a0? Péages, vignettes et carburant',
    description: "Péages, vignettes et carburant pour des road trips populaires depuis les Pays-Bas, la Belgique et l'Allemagne, en voiture, électrique, camping-car ou caravane.",
  },
  es: {
    title: '¿Cuánto cuesta el trayecto? Peajes, viñetas y combustible',
    description: 'Peajes, viñetas y combustible para road trips populares desde los Países Bajos, Bélgica y Alemania, en coche, eléctrico, autocaravana o caravana.',
  },
  it: {
    title: 'Quanto costa il viaggio? Pedaggi, vignette e carburante',
    description: 'Pedaggi, vignette e carburante per road trip popolari da Paesi Bassi, Belgio e Germania, in auto, in auto elettrica, in camper e con la roulotte.',
  },
};

/** The main pages' title and description per language (26 Dec, check mkt-roadgem~eb14ccf1: the hreflang links were right,
 * but the German or French address of /plan and /pricing still had an English title). English is in ROUTES. */
const MAIN_META: Record<Exclude<Lang, 'en'>, Record<string, { title: string; description: string }>> = {
  nl: {
    "/": { title: "RoamGem: plan een roadtrip met de gems onderweg", description: "Plan een roadtrip door Europa: de dagen, elke nacht een bed, de kosten en de gems langs de route. Gratis voor je eerste trip." },
    "/plan": { title: "Plan je roadtrip door Europa met echte kosten", description: "Kies je vertrekpunt, je stops en je voertuig; RoamGem plant de dagen, de nachten, de kosten en de gems onderweg." },
    "/pricing": { title: "Prijzen: gratis, Trip pass of Plus", description: "Je eerste trip is gratis. Een Trip pass opent één trip; Plus opent elke trip, de verborgen gems en meer." },
    "/road-trips": { title: "Kant-en-klare roadtrips in Europa", description: "Roadtrips dag per dag gepland, met de gems bij elke stop en de rijkosten. Open voor iedereen; plan er een als je eigen trip." },
  },
  fr: {
    "/": { title: "RoamGem\u00a0: planifie un road trip avec les pépites en chemin", description: "Planifie un road trip en Europe\u00a0: les jours, un lit chaque nuit, les coûts et les pépites sur la route. Gratuit pour ton premier voyage." },
    "/plan": { title: "Planifie ton road trip en Europe avec les vrais coûts", description: "Choisis ton départ, tes étapes et ton véhicule\u00a0; RoamGem planifie les jours, les nuits, les coûts et les pépites en chemin." },
    "/pricing": { title: "Tarifs\u00a0: gratuit, Trip pass ou Plus", description: "Ton premier voyage est gratuit. Un Trip pass débloque un voyage\u00a0; Plus débloque tous les voyages, les pépites cachées et plus encore." },
    "/road-trips": { title: "Road trips tout prêts en Europe", description: "Des road trips planifiés jour par jour, avec les pépites à chaque étape et les frais de route. Ouverts à tous\u00a0; planifiez-en un comme le vôtre." },
  },
  de: {
    "/": { title: "RoamGem: plane einen Roadtrip mit den Gems unterwegs", description: "Plane einen Roadtrip durch Europa: die Tage, jede Nacht ein Bett, die Kosten und die Gems an der Route. Kostenlos für deine erste Reise." },
    "/plan": { title: "Plane deinen Europa-Roadtrip mit echten Kosten", description: "Wähle Start, Stopps und Fahrzeug; RoamGem plant die Tage, die Nächte, die Kosten und die Gems unterwegs." },
    "/pricing": { title: "Preise: kostenlos, Trip pass oder Plus", description: "Deine erste Reise ist kostenlos. Ein Trip pass öffnet eine Reise; Plus öffnet jede Reise, die versteckten Gems und mehr." },
    "/road-trips": { title: "Fertige Roadtrips in Europa", description: "Roadtrips, Tag für Tag geplant, mit den Gems an jedem Halt und den Fahrtkosten. Offen für alle; plane einen als deinen eigenen Trip." },
  },
  es: {
    "/": { title: "RoamGem: planea un road trip con las joyas del camino", description: "Planea un road trip por Europa: los días, una cama cada noche, los costes y las joyas de la ruta. Gratis para tu primer viaje." },
    "/plan": { title: "Planea tu road trip por Europa con costes reales", description: "Elige tu salida, tus paradas y tu vehículo; RoamGem planea los días, las noches, los costes y las joyas del camino." },
    "/pricing": { title: "Precios: gratis, Trip pass o Plus", description: "Tu primer viaje es gratis. Un Trip pass abre un viaje; Plus abre todos los viajes, las joyas ocultas y más." },
    "/road-trips": { title: "Road trips ya planificados en Europa", description: "Road trips planificados día a día, con las joyas de cada parada y los gastos de conducción. Abiertos para todos; planifica uno como tuyo." },
  },
  it: {
    "/": { title: "RoamGem: pianifica un road trip con le gemme lungo la strada", description: "Pianifica un road trip in Europa: i giorni, un letto ogni notte, i costi e le gemme lungo il percorso. Gratis per il tuo primo viaggio." },
    "/plan": { title: "Pianifica il tuo road trip in Europa con i costi reali", description: "Scegli la partenza, le tappe e il veicolo; RoamGem pianifica i giorni, le notti, i costi e le gemme lungo la strada." },
    "/pricing": { title: "Prezzi: gratis, Trip pass o Plus", description: "Il tuo primo viaggio è gratis. Un Trip pass apre un viaggio; Plus apre tutti i viaggi, le gemme nascoste e altro." },
    "/road-trips": { title: "Road trip già pronti in Europa", description: "Road trip pianificati giorno per giorno, con le gemme a ogni tappa e i costi di guida. Aperti a tutti; pianificane uno come tuo viaggio." },
  },
};

/** Meta for a path, or null when no page lives there (send a 404). With a ?lang= language, the canonical is that
 * language's address; road trips, cost pages and the main pages are then in that language, other meta stays English. */
export function pageMeta(rawPath: string, rawLang?: unknown): PageMeta | null {
  const meta = pageMetaFor(rawPath, isLang(rawLang) ? rawLang : undefined);
  if (!meta || !isLang(rawLang)) return meta;
  // A page not written in that language (one with fewer `langs`) points Google to its English address.
  if (meta.langs && !meta.langs.includes(rawLang)) return { ...meta, lang: rawLang };
  // English lives at the plain address (1 Jan: /x and /x?lang=en were the same page twice, each calling itself the original).
  return { ...meta, lang: rawLang, canonical: rawLang === 'en' ? meta.canonical : `${meta.canonical}?lang=${rawLang}` };
}

function pageMetaFor(rawPath: string, lang?: Lang): PageMeta | null {
  const path = rawPath.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  // Trip and cost pages exist only for the slugs we wrote; anything else is a 404.
  const trip = path.match(/^\/road-trips\/([a-z0-9-]+)$/);
  if (trip) {
    const found = findRoadTrip(trip[1]);
    const t = found && localizeRoadTrip(found, lang ?? 'en');
    // A long translated title keeps its part before the colon (17 Dec: at most 65 characters).
    return t ? { title: fullTitle(fitTitle([t.title, t.title.split(':')[0]])), description: fitDescription([t.tagline, `${t.tagline} ${t.intro}`]), canonical: `${SITE}${path}`, index: true } : null;
  }
  // Cost pages (10 Dec): each route, each route per vehicle, each country; written in English, Dutch and German,
  // and since 12 Dec in French, Spanish and Italian too.
  if (/^\/costs\/.+/.test(path)) {
    const text = costPageText(path, isCostLang(lang) ? lang : 'en');
    return text ? { title: fullTitle(text.title), description: text.description, canonical: `${SITE}${path}`, index: true, langs: COST_LANGS } : null;
  }
  // Train trip test pages (22 Dec): English only, so ?lang= keeps the English canonical.
  if (path === '/trains') return { title: fullTitle(fitTitle([TRAINS_OVERVIEW.title])), description: fitDescription([TRAINS_OVERVIEW.description]), canonical: `${SITE}/trains`, index: true, langs: ['en'] };
  const train = path.match(/^\/trains\/([a-z0-9-]+)$/);
  if (train) {
    const r = findTrainRoute(train[1]);
    return r ? { title: fullTitle(fitTitle([r.title])), description: fitDescription([r.description]), canonical: `${SITE}${path}`, index: true, langs: ['en'] } : null;
  }
  const main = lang && lang !== 'en' ? MAIN_META[lang][path] : undefined;
  if (main) return { title: path === '/' ? main.title : fullTitle(main.title), description: main.description, canonical: `${SITE}${path}`, index: true };
  const costs = lang && lang !== 'en' ? COSTS_META[lang] : undefined;
  if (path === '/costs' && costs) return { title: fullTitle(costs.title), description: costs.description, canonical: `${SITE}/costs`, index: true };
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

/** The page in each language (?lang=xx) and the plain address as x-default, where the app picks the language. */
function hreflangLinks(canonical: string, langs: readonly Lang[] = LANGS): string {
  const base = esc(canonical.split('?')[0]);
  return [
    `<link rel="alternate" hreflang="x-default" href="${base}" />`,
    ...langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${base}${l === 'en' ? '' : `?lang=${l}`}" />`),
  ].join('\n');
}

/** index.html with this page's title, description, canonical, share tags and language alternates. */
export function renderIndex(html: string, m: PageMeta): string {
  const t = esc(m.title);
  const d = esc(m.description);
  const c = esc(m.canonical);
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${t}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, () => `<meta name="description" content="${d}" />`)
    .replace(/<meta property="og:url" content="[^"]*" \/>/, () => `<meta property="og:url" content="${c}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, () => `<meta property="og:title" content="${t}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, () => `<meta property="og:description" content="${d}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*" \/>/, () => `<meta name="twitter:title" content="${t}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*" \/>/, () => `<meta name="twitter:description" content="${d}" />`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/, () => `<link rel="canonical" href="${c}" />`);
  if (m.image) {
    const img = esc(m.image);
    out = out
      .replace(/<meta property="og:image" content="[^"]*" \/>/, () => `<meta property="og:image" content="${img}" />`)
      .replace(/<meta name="twitter:image" content="[^"]*" \/>/, () => `<meta name="twitter:image" content="${img}" />`);
  }
  if (!m.index) out = out.replace('</head>', '<meta name="robots" content="noindex" />\n</head>');
  else out = out.replace('</head>', () => `${hreflangLinks(m.canonical, m.langs)}\n</head>`);
  if (m.lang) out = out.replace(/<html lang="[^"]*">/, () => `<html lang="${m.lang}">`);
  return out;
}

const PUBLIC = ['/', '/plan', '/pricing', '/destinations', '/road-trips', '/costs', '/gift', '/community', '/community/explorers', '/privacy', '/terms'];

/** A lastmod only where we know the day a page changed (26 Dec: the main pages and road trips said "today" every day,
 * and search engines ignore dates that are not true). */
export function sitemapXml(destinations: { slug: string; updatedAt: Date }[]): string {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  type Entry = { loc: string; lastmod?: string; priority: string; alternates?: string };
  const urls: Entry[] = [
    // The destinations overview only once it lists something (QA 9 Dec: an empty page in the sitemap).
    ...PUBLIC.filter((p) => p !== '/destinations' || destinations.length > 0).map((p) => ({ loc: `${SITE}${p}`, ...(p === '/costs' ? { lastmod: TABLES.updated } : {}), priority: p === '/' ? '1.0' : '0.8' })),
    ...destinations.map((d) => ({ loc: `${SITE}/destinations/${d.slug}`, lastmod: day(new Date(d.updatedAt)), priority: '0.7' })),
    ...ROAD_TRIPS.map((t) => ({ loc: `${SITE}/road-trips/${t.slug}`, priority: '0.8' })),
    // Cost pages: the plain (English) address and the five other languages', each listing all as alternates; dated with
    // the price tables. Only the route, country and calculator pages (1 Jan: 4,386 addresses, 4 in 5 of them the same
    // route per vehicle, and a search for the site showed one page); the vehicle pages are linked from their route.
    ...sitemapCostPaths().flatMap((p) => {
      const at = (l: string) => `${SITE}${p}${l === 'en' ? '' : `?lang=${l}`}`;
      const link = (hreflang: string, href: string) => `\n    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${esc(href)}" />`;
      const alternates = link('x-default', at('en')) + COST_LANGS.map((l) => link(l, at(l))).join('');
      return COST_LANGS.map((l) => ({ loc: at(l), lastmod: TABLES.updated, priority: '0.6', alternates }));
    }),
    // Train trip test pages (22 Dec): English only, dated with the day their sources were checked.
    ...trainPagePaths().map((p) => ({ loc: `${SITE}${p}`, lastmod: TRAINS_CHECKED, priority: '0.6', alternates: `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${p}" />\n    <xhtml:link rel="alternate" hreflang="en" href="${SITE}${p}" />` })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.priority}</priority>${u.alternates ?? ''}</url>`).join('\n')}
</urlset>`;
}
