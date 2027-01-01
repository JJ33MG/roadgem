// The page's content written by the server inside <div id="root"> (17 Dec, Jarne approved): the site is a single-page
// app, so crawlers that do not run JavaScript (Bing in part, GPTBot, PerplexityBot, ClaudeBot, link previews) and
// Google's first pass saw an empty page. Each public page now arrives with its H1, its facts, its links and JSON-LD.
// React's createRoot().render replaces everything inside #root on mount, so visitors see exactly the app; the markup
// uses the app's own classes so the first paint already looks like the page.
// Every number comes from the same functions the API answers with (costRouteView, countryView, roadTripView), every
// word from the app's own translations (ssrTextData.json), the destinations from the database; nothing is invented here.
import { tripCostLinks } from './tripCostLinks';
import { TABLES } from '../costs/tables';
import { COST_ROUTES, ROAD_TRIPS, costRouteView, findCostRoute, findRoadTrip, roadTripView } from './roadTrips';
import {
  COST_COUNTRIES, VEHICLE_SLUGS, costRouteText, countryFaq, countryName, countryText, countryView, findCostCountry, inCountry, placeName, planName,
  vehicleFromSlug,
} from './costPages';
import type { Vehicle } from '../costs/costs';
import type { Lang } from '../i18n/lang';
import { CALC_COUNTRIES, calcView, parseCalc } from './calculator';
import { PRICES, has, tr } from './ssrText';
import { TRAINS_OVERVIEW, TRAIN_ROUTES, findTrainRoute, trainRouteView } from './trainPages';

const SITE = 'https://roamgem.com';
const VEHICLES: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];
const HEAD = 'font-weight:400;letter-spacing:-0.035em';

export interface DestinationRow { destination: string; slug: string; h1: string; intro: string; metaDescription: string; faq: string; updatedAt?: Date }
export interface GemRow { name: string; description: string; address: string; category: string; whyHidden: string }
/** What the destination pages read (Prisma in the app, a fake in tests). */
export interface SsrDb {
  destination(slug: string): Promise<DestinationRow | null>;
  destinations(): Promise<Pick<DestinationRow, 'slug' | 'destination' | 'metaDescription'>[]>;
  /** The first six gems of a destination, as /api/destinations/seo/:slug sends them. */
  gems(destination: string): Promise<GemRow[]>;
  /** The community feed of this week as /community shows it first (service.feed). */
  moments(): Promise<{ caption: string; gem: string; address: string; by: string; likes: number }[]>;
  /** The explorers board of this week as /community/explorers shows it first (service.board). */
  explorers(): Promise<{ rank: number; name: string; points: number; moments: number; inTrips: number }[]>;
}

export interface SsrPage { html: string; jsonLd: Record<string, unknown>[] }

// ---------- helpers ----------

export const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LOCALE: Record<Lang, string> = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT' };
const money = (n: number, l: Lang, whole = false) =>
  new Intl.NumberFormat(LOCALE[l], { style: 'currency', currency: 'EUR', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n);
const num = (n: number, l: Lang) => new Intl.NumberFormat(LOCALE[l]).format(n);
const day = (iso: string, l: Lang) => new Intl.DateTimeFormat(LOCALE[l], { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00:00Z`));
const longDay = (iso: string, l: Lang) => new Intl.DateTimeFormat(LOCALE[l], { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00Z`));

/** Builds one page: links keep the ?lang= the page was opened with, so a crawler stays in that language. */
class Page {
  constructor(readonly l: Lang, readonly keepLang: boolean) {}
  t = (key: string, vars?: Record<string, string | number>) => tr(this.l, key, vars);
  href(path: string): string {
    if (!this.keepLang) return path;
    const [page, hash] = path.split('#');
    return `${page}${page.includes('?') ? '&' : '?'}lang=${this.l}${hash ? `#${hash}` : ''}`;
  }
  a(path: string, text: string, cls = '', extra = ''): string {
    return `<a href="${escHtml(this.href(path))}"${cls ? ` class="${cls}"` : ''}${extra}>${escHtml(text)}</a>`;
  }
}

/** The planner prefilled, as the app's planLink builds it. */
const planHref = (o: { from: string; to: string; days?: number; vehicle?: string }) =>
  `/plan?${new URLSearchParams({ from: o.from, to: o.to, ...(o.days ? { days: String(o.days) } : {}), ...(o.vehicle ? { vehicle: o.vehicle } : {}) }).toString()}`;

const crumbs = (items: [string, string][]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })),
});

/** The app's header and footer (Header.tsx, Footer.tsx) around the page, with the same classes and links. */
function shell(p: Page, main: string): string {
  const nav = [['/plan', 'nav.plan'], ['/road-trips', 'nav.roadTrips'], ['/costs', 'nav.costs'], ['/pricing', 'nav.pricing']]
    .map(([to, k]) => p.a(to, p.t(k), 'nav-link whitespace-nowrap text-[17px] no-underline')).join('');
  const foot = [['/plan', 'nav.plan'], ['/pricing', 'nav.pricing'], ['/community', 'nav.community'], ['/road-trips', 'rt.title'], ['/costs', 'cp.title'],
    ['/gift', 'gift.footer'], ['/privacy', 'footer.privacy'], ['/terms', 'footer.terms']]
    .map(([to, k]) => p.a(to, p.t(k), 'footer-link text-[17px]')).join('');
  return `<div class="flex min-h-screen flex-col bg-paper text-ink-2">`
    + `<header class="sticky top-0 z-50 border-b border-rule bg-paper"><div class="mx-auto flex max-w-[1240px] items-center justify-between gap-24 px-16 py-12 md:px-40">`
    + `<a href="${escHtml(p.href('/'))}" aria-label="RoamGem" class="font-display text-[24px] text-ink no-underline" style="font-weight:500;letter-spacing:-0.02em">RoamGem</a>`
    + `<nav aria-label="${escHtml(p.t('nav.main'))}" class="hidden items-center gap-[28px] lg:flex">${nav}</nav>`
    + `<div class="hidden items-center gap-12 lg:flex">${p.a('/login', p.t('nav.logIn'), 'nav-link text-[17px] no-underline')}${p.a('/signup', p.t('nav.signUp'), 'btn-header no-underline')}</div>`
    + `<div class="h-[48px] lg:hidden" aria-hidden="true"></div>`
    + `</div></header>`
    + `<main id="main" class="flex-1">${main}</main>`
    + `<footer class="border-t border-rule bg-paper"><div class="mx-auto flex max-w-[1240px] flex-wrap items-start justify-between gap-24 px-16 py-40 md:px-40">`
    + `<div><p class="font-display text-[22px] text-ink" style="font-weight:500">RoamGem</p></div>`
    + `<nav aria-label="${escHtml(p.t('footer.label'))}" class="flex flex-wrap gap-24">${foot}</nav>`
    + `</div></footer></div>`;
}

const h1 = (text: string, cls: string) => `<h1 class="${cls}" style="${HEAD}">${escHtml(text)}</h1>`;
const h2 = (text: string, cls = 'font-display text-[30px] text-ink') => `<h2 class="${cls}" style="${HEAD}">${escHtml(text)}</h2>`;
const para = (text: string, cls = '') => `<p${cls ? ` class="${cls}"` : ''}>${escHtml(text)}</p>`;
const ul = (items: string[], cls = 'mt-12 grid gap-8 pl-24') => `<ul class="${cls}">${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;

type Drive = ReturnType<typeof costRouteView>['byVehicle']['car'];
/** DriveCostsTable.tsx: fuel, tolls, each vignette and the total. */
function costTable(p: Page, c: Drive): string {
  const row = (label: string, value: string, strong = false) =>
    `<tr class="border-t border-rule"><th scope="row" class="py-8 pr-16 text-left" style="font-weight:${strong ? 500 : 400}">${escHtml(label)}</th><td class="num py-8 text-right text-ink" style="font-weight:${strong ? 500 : 400}">${escHtml(value)}</td></tr>`;
  const tolls = c.tollsNotIncluded.length
    ? `${c.tolls > 0 ? `${money(c.tolls, p.l)} + ` : ''}${p.t('rt.tollsNotIncluded', { countries: c.tollsNotIncluded.map((k) => countryName(k, p.l)).join(', ') })}`
    : money(c.tolls, p.l);
  return `<table class="w-full text-[17px]"><tbody>${[
    row(p.t('rt.fuel'), money(c.fuel, p.l)),
    row(p.t('rt.tolls'), tolls),
    ...c.vignettes.map((v) => row(`${p.t('rt.vignettes')}: ${countryName(v.country, p.l)}`, money(v.price, p.l))),
    row(p.t('rt.total'), money(c.total, p.l), true),
  ].join('')}</tbody></table>`;
}

const warning = (p: Page, w: string, code?: string) => escHtml(code && has(p.l, `costWarning.${code}`) ? p.t(`costWarning.${code}`) : w);

// ---------- train trip test pages (22 Dec, English only; TrainRoutePage.tsx) ----------

const refs = (_p: Page, ns: number[]) => ns.map((n) => `<sup><a href="#src-${n}" class="text-muted no-underline">[${n}]</a></sup>`).join('');

function trainRoutePage(p: Page, slug: string): SsrPage | null {
  const r = findTrainRoute(slug);
  if (!r) return null;
  const v = trainRouteView(r);
  const x = v.text;
  const plan = planHref(v.plan);
  const fact = (label: string, value: string) => `<div class="flex items-baseline justify-between gap-12 border-b border-rule pb-8 sm:block sm:border-0 sm:pb-0"><dt class="shrink-0 text-[15px] text-muted">${escHtml(label)}</dt><dd class="text-right text-[18px] text-ink sm:text-left">${escHtml(value)}</dd></div>`;
  const html = `<div lang="en" class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + `<p class="text-[16px] text-muted">${p.a('/trains', x.all)}</p>`
    + h1(v.h1, 'mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]')
    + `<div class="mt-16 grid max-w-[68ch] gap-12 text-[19px]">${v.intro.map((t) => para(t)).join('')}</div>`
    + `<section class="mt-40">${h2(x.options)}<div class="mt-16 grid gap-16 md:grid-cols-2">${v.options.map((o) => `<article class="rounded-card border border-rule bg-paper p-24">`
      + `<h3 class="text-[21px] text-ink" style="font-weight:500">${escHtml(o.title)}${refs(p, o.refs)}</h3>`
      + `<dl class="mt-12 grid gap-8 sm:grid-cols-3 sm:gap-12">${fact(x.time, o.time)}${fact(x.changes, o.changes)}${fact(x.nights, o.nights)}</dl>`
      + para(o.summary, 'mt-12 text-[17px]') + `</article>`).join('')}</div></section>`
    + `<section class="mt-40">${h2(x.stops)}<ul class="mt-12 grid gap-16 p-0" style="list-style:none">${v.stops.map((s) => `<li class="border-t border-rule pt-12">`
      + `<p class="text-[19px] text-ink" style="font-weight:500">${escHtml(s.town)}${refs(p, s.refs)}</p>${para(s.why, 'mt-4 text-[17px]')}`
      + (s.gems.length ? `<p class="mt-8 text-[15px] text-muted">${escHtml(x.gems)}</p><ul class="mt-4 grid gap-4 pl-24 text-[17px]">${s.gems.map((g) => `<li><strong style="font-weight:500">${escHtml(g.name)}</strong>: ${escHtml(g.why)} ${p.a(`/road-trips/${g.trip}`, g.tripTitle, 'text-[15px]')}</li>`).join('')}</ul>` : '')
      + `</li>`).join('')}</ul></section>`
    + `<section class="mt-40">${h2(x.prices)}`
      + ul(v.tickets.map((t) => `<strong style="font-weight:500">${escHtml(t.label)}</strong>: ${escHtml(t.value)}${refs(p, t.refs)}`), 'mt-12 grid gap-8 pl-24 text-[17px]')
      + `<div class="mt-16 overflow-x-auto"><table class="w-full max-w-[640px] text-[17px]"><caption class="pb-8 text-left text-ink" style="font-weight:500">${escHtml(x.passTitle)}${refs(p, v.pass.refs)}</caption>`
      + `<thead><tr><th scope="col" class="py-8 pr-16 text-left" style="font-weight:400"><span class="sr-only">Pass</span></th><th scope="col" class="py-8 text-right" style="font-weight:400">${escHtml(x.adult)}</th><th scope="col" class="py-8 text-right" style="font-weight:400">${escHtml(x.youth)}</th><th scope="col" class="py-8 text-right" style="font-weight:400">${escHtml(x.senior)}</th></tr></thead>`
      + `<tbody>${v.pass.rows.map((row) => `<tr class="border-t border-rule"><th scope="row" class="py-8 pr-16 text-left" style="font-weight:400">${escHtml(row.label)}</th>${[row.adult, row.youth, row.senior].map((n) => `<td class="num py-8 text-right text-ink">${escHtml(money(n, 'en', true))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      + para(v.pass.note, 'mt-8 max-w-[66ch] text-[15px] text-muted').replace('</p>', `${refs(p, v.pass.noteRefs)}</p>`)
      + para(v.passVerdict, 'mt-16 max-w-[68ch] text-[19px]')
    + `</section>`
    + `<section class="mt-40 rounded-card border border-ink bg-paper p-24">${h2(x.ctaTitle, 'font-display text-[26px] text-ink md:text-[30px]')}${para(x.ctaBody, 'mt-12 max-w-[66ch] text-[17px]')}`
      // The answer form as the app draws it (it works once the app has started).
      + `<form class="mt-16 grid max-w-[560px] gap-12"><label class="grid gap-6 text-[16px] text-muted" style="font-weight:500">${escHtml(x.ctaEmail)}<input type="email" autocomplete="email" class="h-[48px] rounded-input border border-rule bg-paper px-12 text-[17px] text-ink" /></label>`
      + `<button type="submit" class="btn-primary min-h-[48px]">${escHtml(x.ctaButton)}</button></form>`
      + `<div class="mt-24 flex flex-wrap items-center gap-16">${p.a(plan, x.plan, 'btn-header min-h-[48px] no-underline')}${v.costSlug ? p.a(`/costs/${v.costSlug}`, x.costs, 'text-[17px]') : ''}</div></section>`
    + `<section class="mt-40">${h2(x.sources, 'font-display text-[24px] text-ink')}<ol class="mt-12 grid gap-6 pl-24 text-[15px] text-muted" style="list-style:decimal">${v.sources.map((s) => `<li id="src-${s.n}"><a href="${escHtml(s.url)}" rel="nofollow noopener" target="_blank">${escHtml(s.label)}</a></li>`).join('')}</ol>`
      + para(x.checked, 'mt-16 max-w-[66ch] text-[15px] text-muted') + `</section>`
    + `</div>`;
  return { html, jsonLd: [crumbs([[TRAINS_OVERVIEW.h1, '/trains'], [`${v.from} to ${v.to} by train`, `/trains/${v.slug}`]])] };
}

function trainsOverview(p: Page): SsrPage {
  const html = `<div lang="en" class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + h1(TRAINS_OVERVIEW.h1, 'font-display text-[40px] leading-[1.05] text-ink md:text-[56px]')
    + para(TRAINS_OVERVIEW.intro, 'mt-16 max-w-[68ch] text-[19px]')
    + `<ul class="mt-32 grid gap-16 p-0 md:grid-cols-2" style="list-style:none">${TRAIN_ROUTES.map((r) => `<li class="rounded-card border border-rule bg-paper p-24">`
      + `<h2 class="text-[21px] text-ink" style="font-weight:500">${p.a(`/trains/${r.slug}`, `${r.from} to ${r.to} by train`, 'no-underline')}</h2>${para(r.description, 'mt-8 text-[17px]')}</li>`).join('')}</ul>`
    + `</div>`;
  return { html, jsonLd: [crumbs([[TRAINS_OVERVIEW.h1, '/trains']])] };
}

// ---------- cost pages ----------

function costRoutePage(p: Page, slug: string, vehicleSlug?: string): SsrPage | null {
  const r = findCostRoute(slug);
  const vehicle = vehicleSlug ? vehicleFromSlug(vehicleSlug) : null;
  if (!r || (vehicleSlug && !vehicle)) return null;
  const v = costRouteView(r);
  const text = costRouteText(r, vehicle, p.l);
  const from = placeName(r.from, p.l);
  const to = placeName(r.to, p.l);
  const plan = planHref({ from: planName(r.from), to: planName(r.town ?? r.to), ...(vehicle ? { vehicle } : {}) });
  const order = vehicle ? [vehicle, ...VEHICLES.filter((x) => x !== vehicle)] : VEHICLES;
  const tab = (path: string, label: string, current: boolean) =>
    p.a(path, label, `inline-flex min-h-[44px] items-center rounded-full border px-16 text-[16px] no-underline ${current ? 'border-ink bg-ink text-paper' : 'border-rule text-ink'}`, current ? ' aria-current="page"' : '');
  const warnings = v.byVehicle.car.warnings;
  const countries = r.leg.countries.flatMap((x) => COST_COUNTRIES.filter((c) => c.code === x.code));
  // Other drives to the same destination, and from the same town: the cost overview links them all.
  const related = COST_ROUTES.filter((x) => x.slug !== r.slug && (x.to === r.to || x.from === r.from)).slice(0, 8);
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + `<p class="text-[16px] text-muted">${p.a('/costs', p.t('cp.all'))}</p>`
    + h1(text.h1, 'mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]')
    + `<div class="mt-16 grid max-w-[68ch] gap-12 text-[19px]">${text.intro.map((x) => para(x)).join('')}</div>`
    + p.a(plan, p.t('cp.planGems'), 'btn-primary mt-24 min-h-[48px] no-underline')
    + `<nav aria-label="${escHtml(p.t('cp.vehicles'))}" class="mt-40"><ul class="flex flex-wrap gap-8 p-0" style="list-style:none">`
    + `<li>${tab(`/costs/${r.slug}`, p.t('cp.allVehicles'), !vehicle)}</li>`
    + VEHICLES.map((x) => `<li>${tab(`/costs/${r.slug}/${VEHICLE_SLUGS[x]}`, p.t(`vehicle.${x}`), vehicle === x)}</li>`).join('')
    + `</ul></nav>`
    + `<div class="mt-24 grid gap-16 md:grid-cols-2">${order.map((x) => `<section class="rounded-card border bg-paper p-24 ${x === vehicle ? 'border-ink md:col-span-2' : 'border-rule'}">`
      + `<h2 class="text-[21px] text-ink" style="font-weight:500">${escHtml(p.t(`vehicle.${x}`))}</h2><div class="mt-8">${costTable(p, v.byVehicle[x])}</div></section>`).join('')}</div>`
    + `<p class="mt-16 flex flex-wrap gap-x-24 gap-y-8 text-[17px]">${p.a(plan, p.t('cp.planRoute'))}${p.a(`/costs/calculator#route=${r.slug}${vehicle ? `&vehicle=${vehicle}` : ''}`, p.t('cp.calc.withYours'))}${r.trip ? p.a(`/trips/${r.trip}`, p.t('cp.readyTrip')) : ''}</p>`
    + ((r.facts ?? []).length ? `<section class="mt-40">${h2(p.t('rt.tips'))}${ul(r.facts!.map((k) => escHtml(p.t(`cp.fact.${k}`))), 'mt-12 grid max-w-[68ch] gap-12 pl-24 text-[17px]')}${para(p.t('cp.checked', { date: longDay(r.checked!, p.l) }), 'mt-12 text-[15px] text-muted')}</section>` : '')
    + ((r.extraTolls ?? []).length ? ul(r.extraTolls!.map((k) => escHtml(p.t(`cp.extraToll.${k}`))), 'mt-24 grid gap-8 pl-24 text-[17px]') : '')
    + (warnings.length ? `<section class="mt-40">${h2(p.t('rt.before'))}${ul(warnings.map((w, i) => warning(p, w, v.byVehicle.car.warningCountries[i])))}</section>` : '')
    + (countries.length ? `<section class="mt-40">${h2(p.t('cp.countries'))}<ul class="mt-12 flex flex-wrap gap-x-24 gap-y-8 p-0" style="list-style:none">${countries.map((c) => `<li>${p.a(`/costs/country/${c.slug}`, countryName(c.code, p.l), 'text-[17px]')}</li>`).join('')}</ul></section>` : '')
    + (related.length ? `<section class="mt-40">${h2(p.t('cp.title'))}${ul(related.map((x) => p.a(`/costs/${x.slug}`, p.t('cp.route', { from: placeName(x.from, p.l), to: placeName(x.to, p.l) }))))}</section>` : '')
    + para(`${p.t('rt.estimate', { date: day(v.updated, p.l) })} ${r.note ?? ''}`.trim(), 'mt-32 max-w-[66ch] text-[15px] text-muted')
    + `</div>`;
  const name = p.t('cp.route', { from, to });
  return {
    html,
    jsonLd: [crumbs([[p.t('cp.title'), '/costs'], [name, `/costs/${r.slug}`], ...(vehicle ? [[p.t(`vehicle.${vehicle}`), `/costs/${r.slug}/${VEHICLE_SLUGS[vehicle]}`] as [string, string]] : [])])],
  };
}

/** CalculatorPage.tsx: the same page as a plain form that works without JavaScript (the server reads the address). */
function calculatorPage(p: Page, query: Record<string, unknown>): SsrPage {
  const v = calcView(parseCalc(query), p.l);
  const { input, result } = v;
  const route = v.routes.find((r) => r.slug === input.route);
  const field = 'h-[52px] w-full min-w-0 rounded-input border border-rule bg-paper px-12 text-[17px] text-ink';
  const label = 'flex min-w-0 flex-col gap-[6px] text-[16px] text-muted';
  const opt = (value: string, text: string, on: boolean) => `<option value="${escHtml(value)}"${on ? ' selected' : ''}>${escHtml(text)}</option>`;
  const plan = v.plan ? planHref(v.plan) : '/plan';
  const name = (r: { from: string; to: string }) => p.t('cp.route', { from: r.from, to: r.to });
  const cell = (x: string) => `<td class="num py-8 pl-8 text-right text-ink">${escHtml(x)}</td>`;
  const own = v.countries.filter((c) => c.petrol === null).map((c) => c.name).join(', ');
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + `<p class="text-[16px] text-muted">${p.a('/costs', p.t('cp.all'))}</p>`
    + h1(v.text.h1, 'mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]')
    + `<div class="mt-16 grid max-w-[68ch] gap-12 text-[19px]">${v.text.intro.map((x) => para(x)).join('')}</div>`
    + `<div class="mt-32 grid items-start gap-24 md:grid-cols-2">`
    + `<form action="/costs/calculator" method="get" class="grid gap-16 rounded-card border border-rule bg-paper p-16 md:p-24">`
      + (p.keepLang ? `<input type="hidden" name="lang" value="${p.l}" />` : '')
      + `<label class="${label}">${escHtml(p.t('cp.calc.route'))}<select name="route" class="${field}">${opt('own', p.t('cp.calc.own'), !route)}${v.routes.map((r) => opt(r.slug, name(r), r.slug === input.route)).join('')}</select></label>`
      + `<fieldset class="grid gap-8 border-0 p-0"><legend class="text-[16px] text-muted">${escHtml(p.t('cp.calc.ownKm'))}</legend>${[0, 1, 2, 3].map((i) => `<div class="mt-8 grid grid-cols-[minmax(0,1fr)_110px] gap-8">`
        + `<select name="country" aria-label="${escHtml(p.t('cp.calc.country'))}" class="${field}"><option value=""></option>${v.countries.map((c) => opt(c.code, c.name, input.rows[i]?.code === c.code)).join('')}</select>`
        + `<input name="km" type="number" min="1" max="5000" aria-label="km" placeholder="km" value="${input.rows[i]?.km ?? ''}" class="${field}" /></div>`).join('')}</fieldset>`
      + `<label class="${label}">${escHtml(p.t('cp.vehicle'))}<select name="vehicle" class="${field}">${VEHICLES.map((x) => opt(x, p.t(`vehicle.${x}`), x === input.vehicle)).join('')}</select></label>`
      + `<label class="${label}">${escHtml(p.t(input.vehicle === 'ev' ? 'cp.calc.useEv' : 'cp.calc.useFuel'))}<input name="use" type="number" min="1" max="60" step="0.1" value="${input.use ?? ''}" placeholder="${num(v.use[input.vehicle], p.l)}" class="${field}" /></label>`
      + `<label class="flex min-h-[44px] items-center gap-12 text-[17px] text-ink"><input type="checkbox" name="back" value="1"${input.back ? ' checked' : ''} class="h-[22px] w-[22px] shrink-0" />${escHtml(p.t('cp.calc.back'))}</label>`
      + `<button type="submit" class="btn-primary min-h-[48px]">${escHtml(p.t('cp.calc.submit'))}</button></form>`
    + `<section class="rounded-card border border-ink bg-paper p-16 md:p-24">${h2(p.t('cp.calc.result'), 'font-display text-[26px] text-ink')}`
      + (result
        ? para(`${route ? `${name(route)}, ` : ''}${p.t(input.back ? 'cp.calc.bothWays' : 'cp.calc.oneWay', { km: num(result.km, p.l) })} · ${p.t(`vehicle.${input.vehicle}`)}`, 'mt-8 text-[17px]')
          + `<div class="mt-12">${costTable(p, result.costs)}</div>`
          + (v.extraTolls.length ? ul(v.extraTolls.map((k) => escHtml(p.t(`cp.extraToll.${k}`))), 'mt-12 grid gap-8 pl-24 text-[16px]') : '')
        : para(p.t('cp.calc.empty'), 'mt-12 text-[17px]'))
      + p.a(plan, p.t('cp.calc.plan'), 'btn-primary mt-24 min-h-[48px] w-full no-underline')
      + para(p.t('home2.formNote'), 'mt-12 text-[15px] text-muted')
      + (route ? `<p class="mt-12 text-[16px]">${p.a(`/costs/${route.slug}`, p.t('cp.calc.routePage'))}</p>` : '')
      + para(p.t('cp.country.estimate', { date: day(v.updated, p.l) }), 'mt-12 text-[15px] text-muted')
    + `</section></div>`
    + (result?.costs.warnings.length ? `<section class="mt-40">${h2(p.t('rt.before'))}${ul(result.costs.warnings.map((w, i) => warning(p, w, result.costs.warningCountries[i])))}</section>` : '')
    + `<section class="mt-40">${h2(p.t('cp.calc.how'))}${ul([
      p.t('cp.calc.howFuel', { use: num(v.example.use, p.l), price: money(v.example.price, p.l), total: money(v.example.total, p.l) }),
      p.t('cp.calc.howTolls', { factor: num(v.tollFactor, p.l) }), p.t('cp.calc.howVignettes'), p.t('cp.calc.howNot'), p.t('cp.calc.howAverage', { countries: own }),
    ].map(escHtml), 'mt-12 grid max-w-[68ch] gap-12 pl-24 text-[17px]')}</section>`
    + `<section class="mt-40">${h2(p.t('cp.calc.prices', { count: CALC_COUNTRIES.length }))}<div class="mt-12 overflow-x-auto"><table class="w-full text-[14px] md:text-[16px]"><thead><tr class="align-bottom">`
      + `<th scope="col" class="py-8 text-left" style="font-weight:500">${escHtml(p.t('cp.calc.country'))}</th>${['petrol', 'diesel', 'toll', 'vignette'].map((k) => `<th scope="col" class="py-8 pl-8 text-right" style="font-weight:500">${escHtml(p.t(`cp.calc.col.${k}`))}</th>`).join('')}</tr></thead>`
      + `<tbody>${v.countries.map((c) => `<tr class="border-t border-rule"><th scope="row" class="py-8 text-left" style="font-weight:400">${c.slug ? p.a(`/costs/country/${c.slug}`, c.name) : escHtml(c.name)}</th>`
        + cell(c.petrol === null ? p.t('cp.calc.average') : money(c.petrol, p.l)) + cell(c.diesel === null ? p.t('cp.calc.average') : money(c.diesel, p.l))
        + cell(c.tollKnown ? (c.toll100 ? money(c.toll100, p.l) : '–') : p.t('cp.calc.notIn')) + cell(c.vignetteKnown ? (c.vignette ? money(c.vignette, p.l) : '–') : p.t('cp.calc.notIn')) + `</tr>`).join('')}</tbody></table></div></section>`
    + `</div>`;
  return {
    html,
    jsonLd: [
      crumbs([[p.t('cp.title'), '/costs'], [v.text.h1, '/costs/calculator']]),
      { '@context': 'https://schema.org', '@type': 'WebApplication', name: v.text.h1, description: v.text.description, url: `${SITE}/costs/calculator`, applicationCategory: 'TravelApplication', operatingSystem: 'Any', inLanguage: p.l, offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' } },
    ],
  };
}

function costCountryPage(p: Page, slug: string): SsrPage | null {
  const found = findCostCountry(slug);
  if (!found) return null;
  const c = countryView(found.code, p.l);
  const text = countryText(found.code, p.l);
  const name = countryName(found.code, p.l);
  const price = (label: string, value: number) => `<tr class="border-t border-rule"><th scope="row" class="py-8 pr-16 text-left" style="font-weight:400">${escHtml(label)}</th><td class="num py-8 text-right text-ink">${escHtml(money(value, p.l))}</td></tr>`;
  const box = (title: string, rows: string) => `<section class="rounded-card border border-rule bg-paper p-24"><h2 class="text-[21px] text-ink" style="font-weight:500">${escHtml(title)}</h2><table class="mt-8 w-full text-[17px]"><tbody>${rows}</tbody></table></section>`;
  const per100 = p.t('cp.country.per100km');
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + `<p class="text-[16px] text-muted">${p.a('/costs', p.t('cp.all'))}</p>`
    + h1(text.h1, 'mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]')
    + `<div class="mt-16 grid max-w-[68ch] gap-12 text-[19px]">${text.intro.map((x) => para(x)).join('')}</div>`
    + `<div class="mt-32 grid gap-16 md:grid-cols-2">`
    + (c.vignette ? box(p.t('cp.country.vignette'), price(c.vignette.label, c.vignette.price)) : '')
    + (c.tollPerKm > 0 ? box(p.t('cp.country.tolls'), price(`${p.t('vehicle.car')} · ${per100}`, c.per100.car.tolls) + price(`${p.t('vehicle.campervan')} / ${p.t('vehicle.caravan')} · ${per100}`, c.per100.campervan.tolls)) : '')
    + (c.fuel ? box(p.t('cp.country.fuel'), price(p.t('cp.country.petrol'), c.fuel.petrol) + price(p.t('cp.country.diesel'), c.fuel.diesel) + price(p.t('cp.country.kwh'), c.fuel.kwh)) : '')
    + `</div>`
    + (c.tollsNotIncluded || c.warning ? `<section class="mt-40">${h2(p.t('rt.before'))}${ul([escHtml(p.t(`costWarning.${c.code}`))])}</section>` : '')
    + `<section class="mt-40">${h2(p.t('cp.country.per100', { inCountry: inCountry(found.code, p.l) }))}${para(p.t('cp.country.per100Note'), 'mt-8 max-w-[66ch] text-[17px] text-muted')}`
    + `<div class="mt-16 grid gap-16 md:grid-cols-2">${VEHICLES.map((x) => `<section class="rounded-card border border-rule bg-paper p-24"><h3 class="text-[19px] text-ink" style="font-weight:500">${escHtml(p.t(`vehicle.${x}`))}</h3><div class="mt-8">${costTable(p, c.per100[x])}</div></section>`).join('')}</div></section>`
    + (c.routes.length ? `<section class="mt-40">${h2(p.t('cp.country.routes'))}<ul class="mt-12 grid gap-x-24 p-0 md:grid-cols-2" style="list-style:none">${c.routes.map((r) => `<li class="border-t border-rule py-12">${p.a(`/costs/${r.slug}`, p.t('cp.route', { from: placeName(r.from, p.l), to: placeName(r.to, p.l) }), 'text-[17px]')}</li>`).join('')}</ul></section>` : '')
    + p.a(planHref({ from: '', to: name }), p.t('cp.planGemsAny'), 'btn-primary mt-32 min-h-[48px] no-underline')
    + para(p.t('cp.country.estimate', { date: day(c.updated, p.l) }), 'mt-32 max-w-[66ch] text-[15px] text-muted')
    + `</div>`;
  const faq = countryFaq(found.code, p.l);
  const ld: Record<string, unknown>[] = [crumbs([[p.t('cp.title'), '/costs'], [name, `/costs/country/${slug}`]])];
  if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) });
  return { html, jsonLd: ld };
}

function costsOverview(p: Page): SsrPage {
  const routes = COST_ROUTES.map((r) => ({ r, car: costRouteView(r).byVehicle.car.total }));
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + h1(p.t('cp.title'), 'font-display text-[40px] leading-[1.05] text-ink md:text-[56px]')
    + para(p.t('cp.lead'), 'mt-12 max-w-[56ch] text-[19px]')
    + p.a('/costs/calculator', p.t('cp.calc.open'), 'btn-primary mt-24 min-h-[48px] no-underline')
    + ul(routes.map(({ r, car }) => `${p.a(`/costs/${r.slug}`, p.t('cp.route', { from: placeName(r.from, p.l), to: placeName(r.to, p.l) }))}: ${escHtml(p.t('cp.byCar', { price: money(car, p.l, true) }))}`), 'mt-32 grid gap-8 pl-24')
    + `<section class="mt-40">${h2(p.t('cp.countriesTitle'))}${ul(COST_COUNTRIES.map((c) => p.a(`/costs/country/${c.slug}`, countryName(c.code, p.l))))}</section>`
    + p.a('/plan', p.t('cp.planGemsAny'), 'btn-primary mt-32 min-h-[48px] no-underline')
    + `</div>`;
  return { html, jsonLd: [crumbs([[p.t('cp.title'), '/costs']])] };
}

// ---------- road trips ----------

function roadTripPage(p: Page, slug: string): SsrPage | null {
  const found = findRoadTrip(slug);
  if (!found) return null;
  const t = roadTripView(found, p.l);
  const first = t.stops[0];
  const last = t.stops[t.stops.length - 1];
  const links = tripCostLinks(found, p.l);
  const linkList = (title: string, items: string[]) => (items.length ? `<section class="mt-40">${h2(title, 'font-display text-[24px] text-ink')}<ul class="mt-12 flex flex-wrap gap-x-24 gap-y-12 p-0" style="list-style:none">${items.map((x) => `<li>${x}</li>`).join('')}</ul></section>` : '');
  const plan = planHref({ from: `${first.place ?? first.name}, ${countryName(first.country, 'en')}`, to: `${last.place ?? last.name}, ${countryName(last.country, 'en')}`, days: t.days, vehicle: t.vehicle });
  const nightsRow = `<table class="mt-12 w-full text-[17px]"><tbody>`
    + `<tr class="border-t border-rule"><th scope="row" class="py-8 pr-16 text-left" style="font-weight:400">${escHtml(p.t('rt.nightsCost', { count: t.stays.nights, kind: p.t(`rt.stayKind.${t.stays.kind}`), price: money(t.stays.perNight, p.l, true) }))}</th><td class="num py-8 text-right text-ink">${escHtml(money(t.stays.total, p.l))}</td></tr>`
    + `<tr class="border-t border-rule"><th scope="row" class="py-8 pr-16 text-left" style="font-weight:500">${escHtml(p.t('rt.wholeTrip'))}</th><td class="num py-8 text-right text-ink" style="font-weight:500">${escHtml(money(t.wholeTrip, p.l))}</td></tr>`
    + `</tbody></table>`;
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + `<p class="text-[16px] text-muted">${p.a('/road-trips', p.t('rt.all'))}</p>`
    + h1(t.title, 'mt-12 font-display text-[36px] leading-[1.05] text-ink md:text-[52px]')
    + para(t.tagline, 'mt-12 max-w-[60ch] text-[20px] text-ink')
    + para(t.intro, 'mt-16 max-w-[66ch]')
    + `<dl class="mt-24 flex flex-wrap gap-x-32 gap-y-8 text-[17px]">`
    + `<div><dt class="text-muted">${escHtml(p.t('rt.season'))}</dt><dd style="margin-left:0" class="text-ink">${escHtml(t.season)}</dd></div>`
    + `<div><dt class="text-muted">${escHtml(p.t('rt.vehicle'))}</dt><dd style="margin-left:0" class="text-ink">${escHtml(p.t(`vehicle.${t.vehicle}`))}</dd></div>`
    + `<div><dt class="text-muted">${escHtml(p.t('rt.days', { count: t.days }))}</dt><dd style="margin-left:0" class="text-ink">${escHtml(p.t('rt.kmHours', { km: num(t.costs.km, p.l), hours: num(t.costs.hours, p.l) }))}</dd></div>`
    + `</dl>`
    + p.a(plan, p.t('rt.plan'), 'btn-primary mt-24 min-h-[48px] no-underline')
    + `<div class="mt-40 grid gap-24 md:grid-cols-[minmax(0,1fr)_340px]">`
    + `<section>${h2(p.t('rt.stops'))}<ol class="mt-16 grid gap-16 p-0" style="list-style:none">${t.stops.map((s, i) => `<li class="border-t border-rule pt-16">`
      + `<h3 class="text-[21px] text-ink" style="font-weight:500">${i + 1}. ${escHtml(s.name)} <span class="text-[16px] text-muted">· ${escHtml(countryName(s.country, p.l))}${s.nights ? ` · ${escHtml(p.t('rt.nights', { count: s.nights }))}` : ''}</span></h3>`
      + ul(s.gems.map((g) => `<strong class="text-ink" style="font-weight:500">${escHtml(g.name)}</strong>: ${escHtml(g.why)}`), 'mt-8 grid gap-8 pl-24')
      + `</li>`).join('')}</ol>`
      + linkList(p.t('rt.driveTo', { town: links.town }), links.toStart.map((r) => p.a(`/costs/${r.slug}`, p.t('cp.route', { from: r.from, to: r.to }), 'text-[17px] underline underline-offset-4')))
      + linkList(p.t('cp.countries'), links.countries.map((c) => p.a(`/costs/country/${c.slug}`, c.name, 'text-[17px] underline underline-offset-4')))
      + `</section>`
    + `<aside class="grid content-start gap-16">`
    + `<div class="rounded-card border border-rule bg-paper p-24">${h2(p.t('rt.costs'), 'font-display text-[24px] text-ink')}<div class="mt-8">${costTable(p, t.costs)}</div>${nightsRow}`
    + para(p.t('rt.estimate', { date: day(t.costs.updated, p.l) }), 'mt-12 text-[15px] text-muted')
    + (t.notCovered ? `<p class="mt-8 text-[15px] text-muted"><strong style="font-weight:500">${escHtml(p.t('rt.notCovered'))}:</strong> ${escHtml(t.notCovered)}</p>` : '')
    + `</div>`
    + (t.costs.warnings.length ? `<div class="rounded-card border border-rule bg-paper p-24">${h2(p.t('rt.before'), 'font-display text-[24px] text-ink')}${ul(t.costs.warnings.map((w, i) => warning(p, w, t.costs.warningCountries[i])), 'mt-8 grid gap-8 pl-24')}</div>` : '')
    + `<div class="rounded-card border border-rule bg-paper p-24">${h2(p.t('rt.tips'), 'font-display text-[24px] text-ink')}${ul(t.tips.map(escHtml), 'mt-8 grid gap-8 pl-24')}</div>`
    + p.a(plan, p.t('rt.plan'), 'btn-primary min-h-[48px] no-underline')
    + `</aside></div></div>`;
  const trip = {
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: t.title,
    description: t.tagline,
    url: `${SITE}/road-trips/${t.slug}`,
    itinerary: {
      '@type': 'ItemList',
      itemListElement: t.stops.map((s, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Place', name: s.name, address: { '@type': 'PostalAddress', addressCountry: s.country } } })),
    },
  };
  return { html, jsonLd: [crumbs([[p.t('rt.title'), '/road-trips'], [t.title, `/road-trips/${t.slug}`]]), trip] };
}

function roadTripsOverview(p: Page): SsrPage {
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + h1(p.t('rt.title'), 'font-display text-[40px] leading-[1.05] text-ink md:text-[56px]')
    + para(p.t('rt.lead'), 'mt-12 max-w-[56ch] text-[19px]')
    + `<ul class="mt-32 grid gap-16 p-0" style="list-style:none">${ROAD_TRIPS.map((x) => {
      const v = roadTripView(x, p.l);
      return `<li class="border-t border-rule pt-16"><h2 class="text-[21px] text-ink" style="font-weight:500">${p.a(`/road-trips/${v.slug}`, v.title)}</h2>`
        + para(v.tagline, 'mt-8')
        + para(`${p.t('rt.days', { count: v.days })} · ${num(v.costs.km, p.l)} km · ${p.t(`vehicle.${v.vehicle}`)} · ${p.t('rt.wholeFrom', { price: money(v.wholeTrip, p.l, true) })}`, 'mt-8 text-muted')
        + `</li>`;
    }).join('')}</ul>`
    + `<section class="mt-56 max-w-[66ch]">${h2(p.t('rt.includes'), 'font-display text-[26px] text-ink')}${ul(['inFuel', 'inTolls', 'inVignettes', 'inNights'].map((k) => escHtml(p.t(`rt.${k}`))), 'mt-12 grid gap-8 pl-24')}`
      + para(p.t('rt.notIn'), 'mt-16')
      + `<p class="mt-12 text-[15px] text-muted">${escHtml(p.t('rt.includesNote', { date: day(TABLES.updated, p.l) }))} ${p.a('/costs', p.t('cp.title'), 'underline underline-offset-4')}</p></section>`
    + p.a('/plan', p.t('nav.plan'), 'btn-primary mt-32 min-h-[48px] no-underline')
    + `</div>`;
  return { html, jsonLd: [crumbs([[p.t('rt.title'), '/road-trips']])] };
}

// ---------- destinations (English only: the texts live in the database) ----------

async function destinationPage(p: Page, slug: string, db: SsrDb): Promise<SsrPage | null> {
  const d = await db.destination(slug);
  if (!d) return null;
  const gems = await db.gems(d.destination);
  let faq: { question: string; answer: string }[] = [];
  try { const f = JSON.parse(d.faq || '[]'); if (Array.isArray(f)) faq = f.filter((x) => x && typeof x.question === 'string' && typeof x.answer === 'string'); } catch { /* no faq */ }
  const town = d.destination.split(',')[0];
  const plan = planHref({ from: '', to: d.destination });
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + `<p class="text-[16px] text-muted">${p.a('/destinations', 'Destinations')}</p>`
    + h1(d.h1, 'mt-12 font-display text-[36px] leading-[1.05] text-ink md:text-[52px]')
    + para(d.intro, 'mt-16 max-w-[66ch] text-[19px]')
    + p.a(plan, `Plan a trip to ${town}`, 'btn-primary mt-24 min-h-[48px] no-underline')
    + (gems.length ? `<section class="mt-40">${h2(`Hidden gems in ${town}`)}${ul(gems.map((g) => `<strong class="text-ink" style="font-weight:500">${escHtml(g.name)}</strong> (${escHtml(g.category)}): ${escHtml(g.description)} ${escHtml(g.whyHidden)}${g.address ? ` <span class="text-muted">${escHtml(g.address)}</span>` : ''}`))}</section>` : '')
    + (faq.length ? `<section class="mt-40">${h2('Frequently asked questions')}<dl class="mt-16">${faq.map((f) => `<div class="border-t border-rule py-20"><dt class="text-[19px] text-ink" style="font-weight:500">${escHtml(f.question)}</dt><dd class="mt-[6px] max-w-[60ch]" style="margin-left:0">${escHtml(f.answer)}</dd></div>`).join('')}</dl></section>` : '')
    + `</div>`;
  const ld: Record<string, unknown>[] = [
    crumbs([['Destinations', '/destinations'], [town, `/destinations/${d.slug}`]]),
    { '@context': 'https://schema.org', '@type': 'TouristDestination', name: d.destination, description: d.metaDescription, url: `${SITE}/destinations/${d.slug}`,
      ...(gems.length ? { includesAttraction: gems.map((g) => ({ '@type': 'TouristAttraction', name: g.name, description: g.description, ...(g.address ? { address: g.address } : {}) })) } : {}) },
  ];
  if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) });
  return { html, jsonLd: ld };
}

async function destinationsOverview(p: Page, db: SsrDb): Promise<SsrPage> {
  const list = await db.destinations();
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + h1('European road trip destinations', 'font-display text-[40px] leading-[1.05] text-ink md:text-[56px]')
    + para('Road trip ideas across Europe, with the checked gems, the nights and the costs for each route.', 'mt-12 max-w-[56ch] text-[19px]')
    + ul(list.map((d) => `${p.a(`/destinations/${d.slug}`, d.destination)}: ${escHtml(d.metaDescription)}`), 'mt-32 grid gap-12 pl-24')
    + `<section class="mt-40">${h2(p.t('rt.title'))}${para(p.t('rt.lead'), 'mt-8')}${ul(ROAD_TRIPS.map((x) => p.a(`/road-trips/${x.slug}`, roadTripView(x, p.l).title)))}</section>`
    + `<section class="mt-40">${h2("Don't see your destination?")}${para('Generate a full AI itinerary for any European city in about 30 seconds.', 'mt-8')}${p.a('/plan', p.t('nav.plan'), 'btn-primary mt-20 inline-flex items-center gap-8')}</section>`
    + `</div>`;
  return { html, jsonLd: [crumbs([['Destinations', '/destinations']])] };
}

// ---------- the other public pages ----------

function homePage(p: Page): SsrPage {
  const trips = ROAD_TRIPS.slice(0, 6).map((x) => roadTripView(x, p.l));
  const html = `<div class="hm hm-still"><div class="hm-story"><div class="hm-track hm-wrap">`
    + `<section class="hm-hero"><div>`
    + para(p.t('home2.eyebrow'), 'mb-16 text-[17px] font-medium text-accent')
    + `<h1 id="home-title">${escHtml(`${p.t('home2.title')} ${p.t('home2.titleAccent')}`)}</h1>`
    + para(p.t('home2.lead'), 'hm-lead mt-20')
    + p.a('/plan', p.t('home2.cta'), 'btn-primary mt-24 min-h-[48px] no-underline')
    + para(p.t('home2.formNote'), 'mt-12 text-[16px] text-muted')
    + `</div></section>`
    + `<section>${h2(p.t('home2.costsTitle'), '')}${para(p.t('home2.costsLead'), 'mt-12')}${p.a('/costs', p.t('home2.costsLink'), 'hm-link mt-16 inline-block')}</section>`
    + `<section>${h2(`${p.t('home2.checksTitle')} ${p.t('home2.checksTitleAccent')}`, '')}${ul([1, 2, 3].map((n) => `<strong>${escHtml(p.t(`home2.check${n}Title`))}</strong>: ${escHtml(p.t(`home2.check${n}Body`))}`))}</section>`
    + `<section>${h2(p.t('home2.vehiclesTitle'), '')}${ul(VEHICLES.filter((v) => has(p.l, `home2.vehicle_${v}`)).map((v) => `<strong>${escHtml(p.t(`vehicle.${v}`))}</strong>: ${escHtml(p.t(`home2.vehicle_${v}`))}`))}</section>`
    + `<section>${h2(p.t('home2.tripsTitle'), '')}${ul(trips.map((x) => `${p.a(`/road-trips/${x.slug}`, x.title)}: ${escHtml(`${p.t('rt.days', { count: x.days })} · ${num(x.costs.km, p.l)} km · ${p.t(`vehicle.${x.vehicle}`).toLowerCase()}`)}`))}${p.a('/road-trips', p.t('home2.tripsAll'), 'hm-link')}</section>`
    + `<section>${h2(p.t('home2.pricingTitle'), '')}${ul([
      `<strong>${escHtml(p.t('pricing.free'))}</strong>: ${escHtml(p.t('home2.priceFree'))}`,
      `<strong>Trip pass</strong> (${escHtml(money(PRICES.tripPass, p.l))}): ${escHtml(p.t('home2.pricePass'))}`,
      `<strong>Plus</strong> (${escHtml(money(PRICES.plusMonthly, p.l, true))} ${escHtml(p.t('pricing.aMonth'))}): ${escHtml(p.t('home2.pricePlus'))}`,
    ])}${p.a('/pricing', p.t('home2.pricingLink'), 'hm-link')}</section>`
    + `</div></div></div>`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'RoamGem', url: `${SITE}/`, inLanguage: p.l },
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'RoamGem', url: `${SITE}/`, logo: `${SITE}/icons/icon-512.png` },
  ];
  return { html, jsonLd: ld };
}

function planPage(p: Page): SsrPage {
  // The planner's own fields as a plain form: it works without JavaScript (the app reads from, to, days and vehicle).
  const field = 'mt-8 block min-h-[48px] w-full rounded-btn border border-rule bg-paper px-12 text-ink';
  const opt = (value: string, label: string) => `<option value="${escHtml(value)}">${escHtml(label)}</option>`;
  const groups: [string, string[]][] = [
    ['who', ['family', 'friends', 'couple', 'solo', 'pets']], ['pace', ['relaxed', 'active', 'budget_tight', 'budget_comfort', 'budget_luxury']],
    ['interests', ['old_towns', 'nature', 'food', 'castles', 'beaches', 'viewpoints', 'kids']], ['access', ['step_free', 'short_walks', 'quiet']],
    ['car', ['ev_charging', 'no_tolls', 'no_motorways']],
  ];
  const html = `<section class="mx-auto max-w-[760px] px-16 py-40 md:py-[64px]">`
    + h1(p.t('planner.title'), 'font-display text-[34px] leading-[1.05] text-ink md:text-[50px]')
    + para(p.t('planner.pageLead'), 'mt-12 max-w-[44ch] text-[19px]')
    + `<form action="/plan" method="get" class="mt-32 grid gap-16">`
    + `<label class="block text-ink">${escHtml(p.t('planner.from'))}<input name="from" class="${field}" /></label>`
    + `<label class="block text-ink">${escHtml(p.t('planner.to'))}<input name="to" placeholder="${escHtml(p.t('planner.toPlaceholder'))}" class="${field}" /></label>`
    + `<label class="block text-ink">${escHtml(p.t('planner.days'))}<input name="days" type="number" min="1" max="30" class="${field}" /></label>`
    + `<label class="block text-ink">${escHtml(p.t('planner.travellingBy'))}<select name="vehicle" class="${field}">${VEHICLES.map((v) => opt(v, p.t(`vehicle.${v}`))).join('')}${opt('rental_car', p.t('vehicle.rental_car'))}${opt('rental_campervan', p.t('vehicle.rental_campervan'))}</select></label>`
    + `<label class="block text-ink">${escHtml(p.t('planner.sleepIn'))}<select name="stay" class="${field}">${['campsite', 'hotel', 'holiday_home'].map((s) => opt(s, p.t(`stay.${s}`))).join('')}</select></label>`
    + `<fieldset><legend class="text-[20px] text-ink">${escHtml(p.t('planner.allFilters'))}</legend>${groups.map(([g, keys]) => `<p class="mt-12 text-ink" style="font-weight:500">${escHtml(p.t(`filterGroup.${g}`))}</p><ul class="mt-8 flex flex-wrap gap-8 p-0" style="list-style:none">${keys.map((k) => `<li><label><input type="checkbox" name="filter" value="${k}" /> ${escHtml(p.t(`filter.${k}`))}</label></li>`).join('')}</ul>`).join('')}</fieldset>`
    + `<button type="submit" class="btn-primary min-h-[48px]">${escHtml(p.t('planner.planMyTrip'))}</button>`
    + `</form>`
    + `<p class="mt-24 text-[16px] text-muted">${p.a('/pricing', p.t('nav.pricing'))} · ${p.a('/road-trips', p.t('rt.title'))} · ${p.a('/costs', p.t('cp.title'))}</p>`
    + `</section>`;
  return { html, jsonLd: [crumbs([[p.t('nav.plan'), '/plan']])] };
}

function pricingPage(p: Page): SsrPage {
  const FREE = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `pricing.free${n}`);
  const PASS = ['pricing.pass1', 'pricing.everyGem', 'pricing.filters', 'pricing.cheapest', 'pricing.pdf', 'pricing.pass6'];
  const PLUS = ['pricing.plus1', 'pricing.everyGem', 'pricing.filters', 'pricing.cheapest', 'pricing.pdf', 'pricing.plus6', 'pricing.plus7', 'pricing.plus8', 'pricing.plus9'];
  const FAQ = [1, 2, 3, 4, 5, 6].map((n) => ({ q: p.t(`pricing.q${n}`), a: p.t(`pricing.a${n}`) }));
  const list = (keys: string[]) => `<ul class="mt-16 grid gap-8 p-0" style="list-style:none">${keys.map((k) => `<li class="border-t border-rule pt-8">${escHtml(p.t(k))}${keys === PASS && k === 'pricing.cheapest' ? `<span class="mt-[4px] block text-[15px] text-muted">${escHtml(p.t('pricing.tollExample', { amount: money(95, p.l, true), hours: 2 }))}</span>` : ''}</li>`).join('')}</ul>`;
  const plan = (title: string, price: string, keys: string[], cta: string) => `<section class="rounded-card border border-rule bg-paper p-24"><h2 class="text-[20px] text-ink" style="font-weight:500">${escHtml(title)}</h2>`
    + `<p class="mt-8 text-ink"><span class="num font-display text-[56px]" style="${HEAD}">${escHtml(price)}</span></p>${list(keys)}${cta}</section>`;
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:px-40 md:py-[64px]">`
    + h1(p.t('pricing.title'), 'font-display text-[44px] leading-[1.04] text-ink md:text-[64px]')
    + para(p.t('pricing.lead'), 'mt-16 max-w-[44ch] text-[20px]')
    + `<div class="mt-40 grid gap-24 md:grid-cols-3">`
    + plan(p.t('pricing.free'), money(0, p.l, true), FREE, p.a('/plan', p.t('nav.plan'), 'btn-header mt-24 w-full no-underline'))
    + plan('Trip pass', `${money(PRICES.tripPass, p.l)} ${p.t('pricing.once')}`, PASS, p.a('/plan', p.t('pricing.passCta'), 'btn-header mt-24 w-full no-underline') + para(p.t('pricing.passNote'), 'mt-8 text-[15px] text-muted'))
    + plan('Plus', `${money(PRICES.plusMonthly, p.l, true)} ${p.t('pricing.aMonth')} · ${money(PRICES.plusYearly, p.l, true)} ${p.t('pricing.aYear')}`, PLUS, '')
    + `</div>`
    + `<p class="mt-24 text-[17px]">${p.t('pricing.contact', { email: 'hello@roamgem.com' }).replace('<m>', '<a href="mailto:hello@roamgem.com">').replace('</m>', '</a>')}</p>`
    + `<section class="mt-80">${h2(p.t('pricing.questions'), 'font-display text-[32px] text-ink md:text-[40px]')}<dl class="mt-16">${FAQ.map((f) => `<div class="border-t border-rule py-20"><dt class="text-[19px] text-ink" style="font-weight:500">${escHtml(f.q)}</dt><dd class="mt-[6px] max-w-[60ch]" style="margin-left:0">${escHtml(f.a)}</dd></div>`).join('')}</dl></section>`
    + `</div>`;
  return {
    html,
    jsonLd: [
      crumbs([[p.t('nav.pricing'), '/pricing']]),
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    ],
  };
}

function giftPage(p: Page): SsrPage {
  const html = `<div class="mx-auto max-w-[760px] px-16 py-40 md:py-[64px]">`
    + h1(p.t('gift.title'), 'font-display text-[40px] leading-[1.05] text-ink md:text-[56px]')
    + para(p.t('gift.lead'), 'mt-12 max-w-[56ch] text-[19px]')
    + `<section class="mt-32">${h2(p.t('gift.choose'), 'text-[20px] text-ink')}${ul([
      `<strong>${escHtml(p.t('gift.plusYear'))}</strong> (${escHtml(money(PRICES.giftPlusYear, p.l, true))}): ${escHtml(p.t('gift.plusYearDesc'))}`,
      `<strong>${escHtml(p.t('gift.tripPass'))}</strong> (${escHtml(money(PRICES.giftTripPass, p.l))}): ${escHtml(p.t('gift.tripPassDesc'))}`,
    ])}</section>`
    + `<section class="mt-40">${h2(p.t('gift.howTitle'))}<ol class="mt-12 grid gap-8 pl-24">${['gift.how1', 'gift.how2', 'gift.how3'].map((k) => `<li>${escHtml(p.t(k))}</li>`).join('')}</ol></section>`
    + `<p class="mt-32">${p.a('/pricing', p.t('nav.pricing'))} · ${p.a('/plan', p.t('nav.plan'))}</p>`
    + `</div>`;
  return { html, jsonLd: [crumbs([[p.t('gift.footer'), '/gift']])] };
}

async function communityPage(p: Page, db: SsrDb): Promise<SsrPage> {
  const moments = await db.moments();
  const html = `<div class="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">`
    + h1(p.t('cm.title'), 'font-display text-[44px] leading-[1.04] text-ink md:text-[60px]')
    + para(p.t('cm.lead'), 'mt-12 max-w-[46ch] text-[19px]')
    + `<p class="mt-24">${p.a('/community/explorers', p.t('cm.topExplorers'), 'btn-header no-underline')} ${p.a('/login?next=/community/post', p.t('cm.post'), 'btn-primary no-underline')}</p>`
    + `<section class="mt-32">${h2(p.t('cm.week'), 'text-[21px] text-ink')}`
    + (moments.length
      ? ul(moments.map((m) => `<strong class="text-ink" style="font-weight:500">${escHtml(m.gem)}</strong>${m.address ? ` <span class="text-muted">${escHtml(m.address)}</span>` : ''}${m.caption ? `: ${escHtml(m.caption)}` : ''} <span class="text-muted">· ${escHtml(m.by)}</span>`), 'mt-12 grid gap-12 pl-24')
      : para(p.t('cm.empty.week'), 'mt-12 text-[19px]'))
    + `</section>`
    + `<p class="mt-32">${p.a('/plan', p.t('nav.plan'))} · ${p.a('/road-trips', p.t('rt.title'))}</p>`
    + `</div>`;
  return { html, jsonLd: [crumbs([[p.t('cm.title'), '/community']])] };
}

async function explorersPage(p: Page, db: SsrDb): Promise<SsrPage> {
  const rows = await db.explorers();
  const html = `<section class="mx-auto max-w-[760px] px-16 py-40 md:py-[64px]">`
    + `<p class="text-[16px]">${p.a('/community', p.t('ex.back'))}</p>`
    + h1(p.t('cm.topExplorers'), 'mt-12 font-display text-[44px] leading-[1.04] text-ink md:text-[56px]')
    // The board's own choices (period tabs, the country filter), then this week's board.
    + `<div class="mt-24 flex flex-wrap items-center justify-between gap-12"><ul class="cm-tabs p-0" style="list-style:none">${[p.t('cm.week'), p.t('ex.month'), p.t('ex.all')].map((x) => `<li class="cm-tab">${escHtml(x)}</li>`).join('')}</ul>`
    + `<p class="text-ink">${escHtml(p.t('ex.where'))}: ${escHtml(p.t('ex.allEurope'))}</p></div>`
    + h2(`${p.t('cm.week')}`, 'mt-24 text-[21px] text-ink')
    + (rows.length
      ? `<ol class="cm-board mt-24">${rows.map((r) => `<li class="cm-row"><span class="cm-row-n">${r.rank}</span> <span class="min-w-0"><span class="block text-ink" style="font-weight:500">${escHtml(r.name)}</span> <span class="block text-[14px] text-muted">${escHtml(p.t('ex.row', { count: r.moments, trips: r.inTrips }))}</span></span> <span class="cm-row-pts">${escHtml(num(r.points, p.l))}</span></li>`).join('')}</ol>`
      : para(p.t('ex.nobody', { period: p.t('ex.wordWeek') }), 'mt-24 text-[19px]'))
    + para(p.t('ex.points'), 'mt-24 text-[15px] text-muted')
    + para(p.t('ex.prize'), 'mt-8 text-[15px] text-ink')
    + `<p class="mt-24">${p.a('/plan', p.t('nav.plan'))} · ${p.a('/pricing', p.t('nav.pricing'))}</p>`
    + `</section>`;
  return { html, jsonLd: [crumbs([[p.t('cm.title'), '/community'], [p.t('cm.topExplorers'), '/community/explorers']])] };
}

function legalPage(p: Page, which: 'privacy' | 'terms'): SsrPage {
  // The policy's sections as the app shows them; the sentences with the company details stay in the app.
  const keys = which === 'privacy'
    ? ['collectTitle', ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `collect${n}`), 'collectUse', 'whoTitle', ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `who${n}`), 'keepTitle', 'keep', 'rightsTitle', 'rights', 'cookiesTitle', 'cookies', 'ageTitle', 'age']
    : ['whatTitle', 'what', 'aiTitle', 'ai', 'accountTitle', 'account', 'estimatesTitle', 'estimates', 'partnersTitle', 'partners', 'plusTitle', ...[1, 2, 3, 4, 5, 6].map((n) => `plus${n}`), 'communityTitle', 'community', 'liabilityTitle', 'liability', 'changesTitle', 'changes'];
  const body = keys.filter((k) => has(p.l, `${which}.${k}`)).map((k) => {
    const s = p.t(`${which}.${k}`);
    if (/\{\{/.test(s)) return '';
    return k.endsWith('Title') ? h2(s, 'mt-32 font-display text-[26px] text-ink') : para(s, 'mt-12');
  }).join('');
  const html = `<div class="mx-auto max-w-[760px] px-16 py-40 md:py-[64px]">${h1(p.t(`${which}.title`), 'font-display text-[40px] leading-[1.05] text-ink md:text-[56px]')}${body}`
    + `<p class="mt-32">${p.a('/plan', p.t('nav.plan'))} · ${p.a('/pricing', p.t('nav.pricing'))}</p></div>`;
  return { html, jsonLd: [crumbs([[p.t(`footer.${which}`), `/${which}`]])] };
}

// ---------- entry ----------

/** The server-written content of a public page, or null where the app alone shows the page (accounts, trips, 404s). */
export async function ssrPage(rawPath: string, lang: Lang | undefined, db: SsrDb, query: Record<string, unknown> = {}): Promise<SsrPage | null> {
  const path = rawPath.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const p = new Page(lang ?? 'en', Boolean(lang));
  let m: RegExpMatchArray | null;
  if ((m = path.match(/^\/costs\/country\/([a-z0-9-]+)$/))) return costCountryPage(p, m[1]);
  if (path === '/costs/calculator') return calculatorPage(p, query);
  if ((m = path.match(/^\/costs\/([a-z0-9-]+)(?:\/([a-z-]+))?$/))) return costRoutePage(p, m[1], m[2]);
  if ((m = path.match(/^\/road-trips\/([a-z0-9-]+)$/))) return roadTripPage(p, m[1]);
  if ((m = path.match(/^\/trains\/([a-z0-9-]+)$/))) return trainRoutePage(p, m[1]);
  if (path === '/trains') return trainsOverview(p);
  if ((m = path.match(/^\/destinations\/([a-z0-9-]+)$/))) return destinationPage(p, m[1], db);
  switch (path) {
    case '/': return homePage(p);
    case '/plan': return planPage(p);
    case '/pricing': return pricingPage(p);
    case '/costs': return costsOverview(p);
    case '/road-trips': return roadTripsOverview(p);
    case '/destinations': return destinationsOverview(p, db);
    case '/gift': return giftPage(p);
    case '/community': return communityPage(p, db);
    case '/community/explorers': return explorersPage(p, db);
    case '/privacy': return legalPage(p, 'privacy');
    case '/terms': return legalPage(p, 'terms');
    default: return null;
  }
}

/** The page's content and JSON-LD written into index.html (inside #root; JSON-LD in the head). `<` in JSON-LD is
 * escaped so no text can close the script. */
export function injectSsr(html: string, page: SsrPage, shellLang: Lang | undefined): string {
  const p = new Page(shellLang ?? 'en', Boolean(shellLang));
  const ld = page.jsonLd.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n');
  return html
    .replace('</head>', () => `${ld}\n</head>`)
    .replace(/<div id="root"><\/div>/, () => `<div id="root">${shell(p, page.html)}</div>`);
}
