// A trip opened from its ad (26 Dec; of 265 paid visitors 22 stayed 10 seconds: a phone from Instagram showed nothing for
// 3 seconds, then a text card and an empty map). The server now sends the first screen itself: the place of the video, the
// route, the trip's own numbers and one button, painted before any JavaScript, plus the trip as GET /api/trips/:id gives
// it to an anonymous viewer (locked gems stay a number). The app replaces it with the same markup (AdHero.tsx): change
// both together, frontend/src/components/trip/AdHero.test.tsx compares them.
import type { Lang } from '../i18n/lang';
import { isLang } from '../i18n/lang';
import { tr } from './ssrText';

/** The trip of each story video and what its opening shot shows (low: its subject sits in the lower half); the same as AD_TRIPS and AD_PLACES in the app (tested). */
export const AD_SCENES: Record<string, { trip: string; place: string; low?: true }> = {
  'story-hallstatt': { trip: 'cmxig7imo002sa4agvsmeqnlz', place: 'Hallstatt' },
  'story-split': { trip: 'cmxxgbyzl0004jjh8e0vmgscx', place: 'Split' },
  'story-split-sorted': { trip: 'cmxxgbyzl0004jjh8e0vmgscx', place: 'Split' },
  'story-braies': { trip: 'cmxz19dw0003xb39s6h7btl0g', place: 'Lago di Braies', low: true },
  'story-dolomites': { trip: 'cmxz1n6hf00wyb39s6rgpbxe9', place: 'Seceda, Dolomites' },
  'story-lagos': { trip: 'cmxz19fiz0072b39sa82qn7yb', place: 'Lagos, Portugal' },
  'story-bohinj': { trip: 'cmy1gg794004b13pxick6drsm', place: 'Lake Bohinj' },
  'story-grindelwald': { trip: 'cmy1kahzb007ihjnd6259k4ei', place: 'Lake Brienz', low: true },
  'story-gordes': { trip: 'cmy1kdhe10092hjndghlzryqx', place: 'Abbaye de Sénanque, Gordes' },
};

/** Written by the frontend's build next to index.html (frontend/adLanding.plugin.ts). */
export interface AdAssets { css: string; entry: string; entryCss: string; preload: string[]; lang: Partial<Record<Lang, string>> }

/** What the first screen reads from the trip an anonymous viewer gets. */
export interface PublicTrip {
  tripId?: string;
  destination?: string;
  days: number;
  totalDistance?: number;
  stops?: { location?: string; overnightOnRoad?: boolean }[];
  itinerary?: ({ day: number } & Partial<Record<'morning' | 'afternoon' | 'evening', { activity?: string } | unknown>>)[];
  hiddenGems?: unknown[];
  lockedGems?: number;
  costs?: { legs: { total: number }[]; overnight: number } | null;
  startDate?: string | null;
  planner?: { vehicle?: string; rental?: string; gemsEnabled?: boolean; stayTypes?: string[]; kmPerDay?: number; overnights?: string[] } | null;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const own = <T>(o: Record<string, T>, k: string): T | undefined => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

/** The ad whose photo opens this trip page: a known slug on its own trip. */
export function adScene(tripId: string, fromAd: unknown): string | null {
  const slug = typeof fromAd === 'string' ? fromAd.trim().toLowerCase() : '';
  return own(AD_SCENES, slug)?.trip === tripId ? slug : null;
}

/** /go/<slug> answered by the server (one page load less than the app's own redirect): the trip with from_ad and every
 *  other parameter kept, or null for a slug we do not know (the app then opens the planner). */
export function goTarget(path: string, url: string): string | null {
  const slug = /^\/go\/([a-z0-9-]+)\/?$/i.exec(path)?.[1]?.toLowerCase() ?? '';
  const scene = own(AD_SCENES, slug);
  if (!scene) return null;
  const at = url.indexOf('?');
  const q = new URLSearchParams(at < 0 ? '' : url.slice(at + 1));
  q.set('from_ad', slug);
  return `/trips/${scene.trip}?${q}`;
}

/** The language the app will start in: ?lang=, else the browser's first language that is one of our six, else English. */
export function pageLang(queryLang: unknown, acceptLanguage: string | undefined): Lang {
  if (isLang(queryLang)) return queryLang;
  const wanted = (acceptLanguage ?? '').split(',').map((part, i) => {
    const [tag, ...params] = part.trim().split(';');
    const q = Number(params.map((p) => /^\s*q=([\d.]+)/.exec(p)?.[1]).find(Boolean) ?? 1);
    return { code: tag.slice(0, 2).toLowerCase(), q: Number.isFinite(q) ? q : 0, i };
  });
  return wanted.filter((w) => w.q > 0).sort((a, b) => b.q - a.q || a.i - b.i).map((w) => w.code).find(isLang) ?? 'en';
}

/** JSON inside a <script>: nothing in it can end the script or start a comment. */
export const scriptJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

const tripData = (trip: PublicTrip) => `<script type="application/json" id="trip-data">${scriptJson(trip)}</script>`;

const LOCALE: Record<Lang, string> = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT' };
const num = (n: number, l: Lang) => new Intl.NumberFormat(LOCALE[l]).format(n);
const euros = (n: number, l: Lang) => new Intl.NumberFormat(LOCALE[l], { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.round(n));
const town = (s?: string) => (s ?? '').split(',')[0].trim();
const lastStop = (t: PublicTrip) => (t.stops && t.stops.length > 1 ? t.stops[t.stops.length - 1]?.location : undefined);

/** The stops between start and end with the nights at each, as viaOf in frontend/src/lib/adTrip.ts. */
function viaOf(t: PublicTrip): { place: string; nights: number }[] {
  const same = (s?: string) => town(s).toLowerCase();
  const nights = t.planner?.overnights ?? [];
  return (t.stops ?? []).slice(1, -1)
    .filter((s) => s.location?.trim() && !s.location.includes('|') && s.overnightOnRoad !== true)
    .slice(0, 8)
    .map((s) => ({ place: s.location!.trim().slice(0, 80), nights: nights.filter((n) => same(n) === same(s.location)).length }));
}

/** "Plan your own version", as ownVersionLink in frontend/src/lib/adTrip.ts. */
function ownVersion(t: PublicTrip): string {
  const q = new URLSearchParams();
  const from = t.stops?.[0]?.location?.trim();
  const to = lastStop(t)?.trim() || t.destination?.trim();
  if (from) q.set('from', from.slice(0, 120));
  if (to) q.set('to', to.slice(0, 120));
  const via = viaOf(t);
  if (via.length) {
    q.set('via', via.map((v) => v.place).join('|'));
    q.set('nights', via.map((v) => v.nights).join(','));
  }
  if (Number.isInteger(t.days) && t.days >= 1 && t.days <= 30) q.set('days', String(t.days));
  const rental = t.planner?.rental;
  const vehicle = t.planner?.vehicle ?? '';
  q.set('vehicle', rental === 'car' || rental === 'campervan' ? `rental_${rental}` : ['car', 'ev', 'campervan', 'caravan'].includes(vehicle) ? vehicle : 'car');
  if (t.planner?.stayTypes?.length) q.set('stay', t.planner.stayTypes.join(','));
  if (t.planner?.kmPerDay) q.set('km', String(t.planner.kmPerDay));
  if (t.startDate) q.set('start', String(t.startDate).slice(0, 10));
  return `/plan?${q}`;
}

/** The first screen, tag for tag as AdHero.tsx draws it. */
export function adHeroHtml(slug: string, trip: PublicTrip, l: Lang): string {
  const place = AD_SCENES[slug].place;
  const src = (name: string) => `/ads/${slug}-${name}`;
  const phone = (ext: string) => `${src(`780.${ext}`)} 780w, ${src(`1170.${ext}`)} 1170w`;
  const title = tr(l, 'adTrip.heroTitle', { from: town(trip.stops?.[0]?.location), to: town(lastStop(trip)) || town(trip.destination), days: trip.days });
  const to = town(lastStop(trip)) || town(trip.destination);
  const route = new URLSearchParams(ownVersion(trip).split('?')[1]);
  const gems = (trip.planner?.gemsEnabled ?? true) ? (trip.hiddenGems ?? []).length + (trip.lockedGems ?? 0) : 0;
  const total = trip.costs ? Math.round((trip.costs.legs.reduce((n, leg) => n + leg.total, 0) + trip.costs.overnight * Math.max(0, trip.days - 1)) * 100) / 100 : 0;
  const stat = (value: string, label: string) => `<li><strong>${esc(value)}</strong><span>${esc(label)}</span></li>`;
  return `<section class="ad-hero${title.length > 31 ? ' is-long' : ''}${AD_SCENES[slug].low ? ' is-low' : ''}" aria-labelledby="ad-hero-title">`
    + '<div class="ad-hero-photo"><picture>'
    + `<source media="(min-width: 700px)" type="image/avif" srcset="${src('wide.avif')}"><source media="(min-width: 700px)" type="image/webp" srcset="${src('wide.webp')}">`
    + `<source type="image/avif" srcset="${phone('avif')}" sizes="100vw"><source type="image/webp" srcset="${phone('webp')}" sizes="100vw">`
    + `<img src="${src('780.jpg')}" alt="${esc(place)}" width="780" height="830" decoding="sync" fetchpriority="high"></picture>`
    + '<p class="ad-hero-tag"><svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><path d="M4 2.5v11l9-5.5z" fill="currentColor"></path></svg>'
    + `<span>${esc(`${tr(l, 'adTrip.label')}: ${place}`)}</span></p></div>`
    + `<div class="ad-hero-text"><h1 id="ad-hero-title" class="ad-hero-title">${esc(title)}</h1><ul class="ad-hero-stats">`
    + (trip.costs ? stat(euros(total, l), tr(l, 'adTrip.cost')) : '')
    + ((trip.totalDistance ?? 0) > 0 ? stat(`${num(Math.round(trip.totalDistance!), l)} km`, tr(l, 'adTrip.km')) : '')
    + (gems > 0 ? stat(num(gems, l), tr(l, 'adTrip.gems')) : '')
    + '</ul>'
    // Sent before the app has started: the planner opens filled in, with the visit's own source kept in the address.
    + `<form id="ad-plan" class="ad-hero-form" action="/plan" method="get" onsubmit="var f=this;new URLSearchParams(location.search).forEach(function(v,k){if(/^(utm_[a-z]+|rg_internal)$/.test(k)){var i=document.createElement('input');i.type='hidden';i.name=k;i.value=v;f.appendChild(i)}})">`
    + `<label class="ad-hero-from"><span>${esc(tr(l, 'adTrip.start'))}</span><input name="from" value="${esc(route.get('from') ?? '')}" maxlength="120" required="" autocomplete="off" enterkeyhint="go"></label>`
    + ['to', 'via', 'nights', 'days', 'vehicle', 'stay', 'km', 'start'].filter((k) => route.has(k)).map((k) => `<input type="hidden" name="${k}" value="${esc(route.get(k)!)}">`).join('')
    + `<button type="submit" class="ad-hero-cta">${esc(tr(l, 'adTrip.planTo', { to }))}</button></form>`
    // A tap before the app has started: the same scroll, no history entry; the app counts it once it is there.
    + `<p class="ad-hero-links"><a href="#trip-days" onclick="window.__adTap=1;document.getElementById('trip-days').scrollIntoView();return false">${esc(tr(l, 'adTrip.seeDays', { days: trip.days }))}</a><a href="#keep-trip">${esc(tr(l, 'adTrip.email'))}</a></p>`
    + '</div></section>';
}

const GLOBE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg>';
const MENU = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M4 6h16M4 18h16"></path></svg>';

/** The app's header (Header.tsx), its buttons still without a function; then the first screen and the days as text. */
function body(slug: string, trip: PublicTrip, l: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => esc(tr(l, k, v));
  const lang = `<div class="lang"><span class="lang-button" aria-hidden="true">${GLOBE}<span>${l.toUpperCase()}</span></span></div>`;
  const nav = [['/plan', 'nav.plan'], ['/road-trips', 'nav.roadTrips'], ['/costs', 'nav.costs'], ['/pricing', 'nav.pricing']]
    .map(([to, k]) => `<a href="${to}" class="nav-link whitespace-nowrap text-[17px] no-underline">${t(k)}</a>`).join('');
  const days = trip.itinerary ?? [];
  const dayText = days.map((d) => {
    const parts = (['morning', 'afternoon', 'evening'] as const)
      .map((s) => (d[s] as { activity?: unknown } | undefined)?.activity)
      .filter((a): a is string => typeof a === 'string' && a.trim() !== '');
    return `<div class="trip-card" id="ad-day-${Number(d.day)}"><h2 class="trip-day-title text-ink">${t('trip.day', { n: Number(d.day) })}</h2><ul class="ad-day-list">${parts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>`;
  }).join('');
  return '<div id="ad-first" class="flex min-h-screen flex-col bg-paper text-ink-2">'
    + '<header class="site-header sticky top-0 z-50 border-b border-rule bg-paper"><div class="mx-auto flex max-w-[1240px] items-center justify-between gap-24 px-16 py-12 md:px-40">'
    + '<a href="/" aria-label="RoamGem" class="font-display text-[24px] text-ink no-underline" style="font-weight:500;letter-spacing:-0.02em">RoamGem</a>'
    + `<nav aria-label="${t('nav.main')}" class="hidden items-center gap-[28px] lg:flex">${nav}</nav>`
    + `<div class="hidden items-center gap-12 lg:flex">${lang}<a href="/login" class="nav-link text-[17px] no-underline">${t('nav.logIn')}</a><a href="/signup" class="btn-header no-underline">${t('nav.signUp')}</a></div>`
    + `<div class="flex items-center gap-8 lg:hidden">${lang}<span class="flex h-[48px] w-[48px] items-center justify-center rounded-btn border border-rule text-ink lg:hidden" aria-hidden="true">${MENU}</span></div>`
    + '</div></header><main id="main" class="flex-1"><div class="trip-page is-ad">'
    + adHeroHtml(slug, trip, l)
    + '<div class="trip-layout"><div class="trip-map-col"><div class="trip-map-frame"></div></div><div class="trip-plan-col"><div class="trip-plan">'
    + `<nav id="trip-days" aria-label="${t('trip.daysNav')}" class="trip-tabs">${days.map((d, i) => `<a class="trip-tab no-underline"${i === 0 ? ' aria-current="step"' : ''} href="#ad-day-${Number(d.day)}">${t('trip.day', { n: Number(d.day) })}</a>`).join('')}</nav>`
    + `${dayText}</div></div></div></div></main></div>`;
}

/** Starts the app once the photo is there (or after 1.2 s): on a slow phone line the photo then has the line to itself. */
const loader = (a: AdAssets, l: Lang) => {
  const mods = [a.entry, ...a.preload, ...(own(a.lang as Record<string, string>, l) ? [a.lang[l]!] : [])];
  return '<script>(function(){var d=document,g=0,h=d.head,i=d.querySelector(".ad-hero-photo img");'
    + 'function el(t,p){var e=d.createElement(t);for(var k in p)e[k]=p[k];return e}'
    + `function app(){if(g>1)return;g=2;h.appendChild(el("script",{type:"module",src:${scriptJson(a.entry)}}))}`
    + `function go(){if(g)return;g=1;${scriptJson(mods)}.forEach(function(u){var m=el("link",{rel:"modulepreload",href:u});m.crossOrigin="";h.appendChild(m)});`
    + `var c=el("link",{rel:"stylesheet",href:${scriptJson(a.entryCss)}});c.onload=c.onerror=app;h.appendChild(c)}`
    + 'if(!i||i.complete)go();else{i.addEventListener("load",go);i.addEventListener("error",go);setTimeout(go,1200)}})()</script>';
};

const fileTag = (tag: 'link' | 'script', file: string) => new RegExp(`\\s*<${tag}\\b[^>]*"${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>${tag === 'script' ? '\\s*</script>' : ''}`, 'g');

/** index.html with the ad's first screen painted in; the app's own files start after the photo. */
export function injectAdLanding(html: string, o: { slug: string; trip: PublicTrip; lang: Lang; assets: AdAssets }): string {
  const { slug, trip, lang, assets } = o;
  const photo = (name: string) => `/ads/${slug}-${name}.avif`;
  const head = `<link rel="preload" as="image" type="image/avif" media="(max-width: 699px)" imagesrcset="${photo('780')} 780w, ${photo('1170')} 1170w" imagesizes="100vw" fetchpriority="high" />`
    + `<link rel="preload" as="image" type="image/avif" media="(min-width: 700px)" href="${photo('wide')}" fetchpriority="high" />`
    + `<style id="ad-css">${assets.css.replace(/<\/style/gi, '')}</style>`
    + `<noscript><link rel="stylesheet" href="${assets.entryCss}" /></noscript>`;
  return html
    .replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
    .replace(fileTag('script', assets.entry), '')
    .replace(fileTag('link', assets.entryCss), '')
    .replace(/<html lang="[^"]*">/, () => `<html lang="${lang}">`)
    .replace('</head>', () => `${head}\n</head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${body(slug, trip, lang)}</div>${loader(assets, lang)}${tripData(trip)}`);
}

/** Any other trip page looks as it did; it only saves the round trips: the trip in the page, its code asked for at once. */
export function injectTripData(html: string, trip: PublicTrip, assets: AdAssets | null, lang: Lang): string {
  const mods = assets ? [...assets.preload, ...(own(assets.lang as Record<string, string>, lang) ? [assets.lang[lang]!] : [])] : [];
  return html
    .replace('</head>', () => `${mods.map((f) => `<link rel="modulepreload" crossorigin href="${f}">`).join('')}</head>`)
    .replace('<div id="root"></div>', () => `<div id="root"></div>${tripData(trip)}`);
}

/** Reads the build's ad-landing.json; null when it is missing or not ours (the page then works as before). */
export function parseAdAssets(json: string | null): AdAssets | null {
  try {
    const a = JSON.parse(json ?? 'null') as AdAssets | null;
    return a && typeof a.css === 'string' && typeof a.entry === 'string' && typeof a.entryCss === 'string' && Array.isArray(a.preload) && !!a.lang ? a : null;
  } catch {
    return null;
  }
}
