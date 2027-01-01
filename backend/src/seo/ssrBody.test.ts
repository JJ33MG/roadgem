import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import roadTripsRouter from '../routes/roadTrips';
import { siteHandler, type SiteDb } from './site';
import { ssrPage } from './ssrBody';
import { pageMeta, sitemapXml } from './pages';
import { COST_LANGS, costPagePaths, sitemapCostPaths } from './costPages';
import { ROAD_TRIPS } from './roadTrips';
import { trainPagePaths } from './trainPages';
import { DESC_MAX, DESC_MIN, TITLE_MAX } from './fit';
import { LANGS } from '../i18n/lang';

// The app's own index.html, as Vite writes it (the root is empty until React mounts).
const INDEX = fs.readFileSync(path.join(__dirname, '../../../frontend/index.html'), 'utf8');

const LAKE = {
  destination: 'Lake Garda, Italy', slug: 'lake-garda', h1: 'Lake Garda road trip: towns, beaches and mountain roads',
  intro: 'Lake Garda is the largest lake in Italy, with lemon-house villages on the west shore and the castle of Sirmione in the south.',
  metaDescription: 'Plan a Lake Garda road trip: lakeside towns, mountain roads and the gems on the way, with the nights and the costs.',
  faq: JSON.stringify([{ question: 'Can I drive into the old towns?', answer: 'Most old centres are limited traffic zones (ZTL); park outside and walk in.' }]),
};
const db: SiteDb = {
  trip: async () => null,
  destination: async (slug) => (slug === LAKE.slug ? LAKE : null),
  destinations: async () => [LAKE],
  gems: async () => [{ name: 'Cascata del Varone', description: 'A waterfall in a narrow gorge north of Riva.', address: 'Via Cascata, Tenno', category: 'nature', whyHidden: 'Off the lake road.' }],
  moments: async () => [
    { caption: 'Morning light over the lake <b>', gem: 'Punta San Vigilio', address: 'Garda, Italy', by: 'RoamGem team', likes: 3 },
    { caption: 'The lemon terraces were open, and nobody else was there before ten.', gem: 'Limonaia del Castel', address: 'Limone sul Garda, Italy', by: 'Anna', likes: 2 },
    { caption: 'Ten minutes from the lake road and a different world: cold spray and green walls.', gem: 'Cascata del Varone', address: 'Tenno, Italy', by: 'Marco', likes: 1 },
  ],
  explorers: async () => [{ rank: 1, name: 'Anna', points: 120, moments: 4, inTrips: 2 }],
};

let server: Server;
let base = '';
beforeAll(async () => {
  const app = express();
  app.use('/api', roadTripsRouter);
  app.get(/^\/(?!api\/).*/, siteHandler(INDEX, db));
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const page = async (p: string) => { const res = await fetch(`${base}${p}`); return { status: res.status, html: await res.text(), cache: res.headers.get('cache-control') }; };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = async (p: string, lang?: string): Promise<any> => (await fetch(`${base}/api${p}`, { headers: lang ? { 'x-lang': lang } : {} })).json();

/** What a crawler without JavaScript reads (the Brain's audit counts the same way). */
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const body = (html: string) => decode((/<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? '').replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
const words = (html: string) => body(html).split(' ').filter((w) => /\w/.test(w)).length;
const h1s = (html: string) => [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')).trim());
const jsonLd = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const hrefs = (html: string) => [...(/<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? '').matchAll(/href="([^"]+)"/g)].map((m) => decode(m[1]));
// Spaces as the page text has them after collapsing (Intl writes no-break spaces).
const money = (n: number, locale = 'en-GB', digits = 2) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n).replace(/\s/g, ' ');
const types = (html: string) => jsonLd(html).map((x) => x['@type']);

describe('server-written content for crawlers that do not run JavaScript (17 Dec)', () => {
  it('a cost page: its H1, the numbers of the API, the planner prefilled, JSON-LD, and 150+ words', async () => {
    const { status, html } = await page('/costs/utrecht-to-lake-garda');
    const data = await api('/road-costs/utrecht-to-lake-garda');
    expect(status).toBe(200);
    expect(h1s(html)).toEqual([data.text.h1]);
    expect(words(html)).toBeGreaterThan(150);
    for (const v of ['car', 'ev', 'campervan', 'caravan']) expect(body(html)).toContain(money(data.byVehicle[v].total));
    expect(body(html)).toContain(data.text.intro[0]);
    expect(hrefs(html)).toContain(`/plan?${new URLSearchParams({ from: data.plan.from, to: data.plan.to })}`);
    expect(hrefs(html)).toContain('/pricing');
    expect(hrefs(html)).toContain('/costs/country/austria');
    expect(types(html)).toContain('BreadcrumbList');
    expect(body(html)).toMatch(/estimate/i);
  });

  it('the cost overview names the countries the routes start in, Britain too (19 Dec)', async () => {
    const { html } = await page('/costs?lang=nl');
    expect(body(html)).toContain('Verenigd Koninkrijk');
  });

  it('a cost page per vehicle in Dutch: the Dutch text and euro format, links that stay in Dutch', async () => {
    const { html } = await page('/costs/utrecht-to-lake-garda/campervan?lang=nl');
    const data = await api('/road-costs/utrecht-to-lake-garda?vehicle=campervan', 'nl');
    expect(html).toContain('<html lang="nl">');
    expect(h1s(html)).toEqual([data.text.h1]);
    expect(body(html)).toContain(money(data.byVehicle.campervan.total, 'nl-NL'));
    expect(body(html)).toContain('Tol');
    expect(hrefs(html)).toContain('/costs/utrecht-to-lake-garda/caravan?lang=nl');
    expect(hrefs(html).some((h) => h.startsWith('/plan?') && h.includes('vehicle=campervan') && h.endsWith('&lang=nl'))).toBe(true);
    // 19 Dec (SEO proposal): a text link to the planner right under the costs.
    expect(body(html)).toContain('Plan deze route in de RoamGem-planner');
    expect(words(html)).toBeGreaterThan(150);
  });

  it('a country page: vignette, tolls, fuel and the zone rule from the tables, in French', async () => {
    const { html } = await page('/costs/country/austria?lang=fr');
    const data = await api('/road-costs/country/austria', 'fr');
    expect(h1s(html)).toEqual([data.text.h1]);
    expect(body(html)).toContain(money(data.vignette.price, 'fr-FR'));
    expect(body(html)).toContain(money(data.fuel.diesel, 'fr-FR'));
    expect(body(html)).toContain(money(data.per100.car.total, 'fr-FR'));
    expect(words(html)).toBeGreaterThan(150);
    expect(types(html)).toEqual(['BreadcrumbList', 'FAQPage']);
    expect(hrefs(html).some((h) => h.startsWith('/plan?'))).toBe(true);
  });

  // 20 Dec: "Do you need a vignette in X?" is RoamGem's best question on YouTube; the country pages answer it for
  // search and AI answers, only with what the page itself shows.
  it('a country page answers the vignette and toll questions as an FAQ, only where the tables have them', async () => {
    const faq = (html: string) => jsonLd(html).find((x) => x['@type'] === 'FAQPage') as
      { mainEntity: { name: string; acceptedAnswer: { text: string } }[] } | undefined;
    const sk = faq((await page('/costs/country/slovakia')).html);
    expect(sk?.mainEntity.map((q) => q.name)).toEqual(['Do you need a vignette in Slovakia?']);
    expect(sk?.mainEntity[0].acceptedAnswer.text).toMatch(/^Yes\. Slovak 10-day vignette: €10\.80/);
    const fr = faq((await page('/costs/country/france?lang=nl')).html);
    expect(fr?.mainEntity.map((q) => q.name)).toEqual(['Betaal je tol in Frankrijk?']);
    expect(fr?.mainEntity[0].acceptedAnswer.text).toMatch(/^Ja\. Tol op de snelweg/);
    expect(faq((await page('/costs/country/germany')).html)).toBeUndefined();
  });

  it('a ready-made road trip: stops, gems, nights included in the whole-trip price, TouristTrip', async () => {
    const { html } = await page('/road-trips/norway-fjords-campervan');
    const data = await api('/road-trips/norway-fjords-campervan');
    expect(h1s(html)).toEqual([data.title]);
    expect(body(html)).toContain(money(data.wholeTrip));
    expect(body(html)).toContain(money(data.stays.total));
    for (const s of data.stops) expect(body(html)).toContain(s.gems[0].name);
    expect(types(html)).toEqual(['BreadcrumbList', 'TouristTrip']);
    expect(words(html)).toBeGreaterThan(150);
  });

  it('a destination from the database: H1, intro, gems and its FAQ; an unknown one is a 404', async () => {
    const { status, html } = await page('/destinations/lake-garda');
    expect(status).toBe(200);
    expect(h1s(html)).toEqual([LAKE.h1]);
    expect(body(html)).toContain('Cascata del Varone');
    expect(types(html)).toEqual(['BreadcrumbList', 'TouristDestination', 'FAQPage']);
    expect(hrefs(html)).toContain(`/plan?${new URLSearchParams({ from: '', to: LAKE.destination })}`);
    const missing = await page('/destinations/atlantis');
    expect(missing.status).toBe(404);
    expect(h1s(missing.html)).toEqual([]);
  });

  it('the home page, the planner and pricing: one H1, real words, a link to the planner or pricing', async () => {
    const home = await page('/');
    expect(h1s(home.html)).toHaveLength(1);
    expect(words(home.html)).toBeGreaterThan(150);
    expect(hrefs(home.html)).toContain('/plan');
    expect(types(home.html)).toEqual(['WebSite', 'Organization']);
    const plan = await page('/plan');
    expect(h1s(plan.html)).toEqual(['Plan a trip: days, beds and real costs']);
    expect(plan.html).toContain('<form action="/plan" method="get"');
    expect(words(plan.html)).toBeGreaterThan(100);
    const pricing = await page('/pricing');
    expect(body(pricing.html)).toContain('€4.99');
    expect(types(pricing.html)).toEqual(['BreadcrumbList', 'FAQPage']);
    expect(words(pricing.html)).toBeGreaterThan(150);
  });

  it('every other public page gets content too, and escapes what travellers wrote', async () => {
    for (const p of ['/costs', '/road-trips', '/destinations', '/gift', '/community', '/community/explorers', '/privacy', '/terms']) {
      const { status, html } = await page(p);
      expect(status, p).toBe(200);
      expect(h1s(html), p).toHaveLength(1);
      expect(words(html), p).toBeGreaterThan(100);
      expect(jsonLd(html).length, p).toBeGreaterThan(0);
    }
    const { html } = await page('/community');
    expect(html).toContain('Morning light over the lake &lt;b&gt;');
  });

  it('404s stay 404 and private pages get no content', async () => {
    for (const p of ['/costs/nowhere-to-anywhere', '/costs/utrecht-to-lake-garda/bicycle', '/costs/country/atlantis', '/road-trips/nope', '/wp-admin']) {
      const { status, html } = await page(p);
      expect(status, p).toBe(404);
      expect(html, p).toContain('<div id="root"></div>');
    }
    const dash = await page('/dashboard');
    expect(dash.html).toContain('<div id="root"></div>');
    expect(dash.html).toContain('noindex');
  });

  it('a train page (22 Dec): its H1, every option and price of the API with its source, the planner by car, 300+ words', async () => {
    const { status, html, cache } = await page('/trains/amsterdam-to-rome');
    const data = await api('/train-routes/amsterdam-to-rome');
    expect(status).toBe(200);
    expect(h1s(html)).toEqual([data.h1]);
    expect(words(html)).toBeGreaterThan(300);
    for (const o of data.options) expect(body(html)).toContain(o.time);
    for (const t of data.tickets) expect(body(html)).toContain(t.value);
    expect(body(html)).toContain(money(283, 'en-GB', 0));
    for (const s of data.sources) expect(hrefs(html)).toContain(s.url);
    expect(body(html)).toContain('Boboli Gardens');
    expect(hrefs(html)).toContain(`/plan?${new URLSearchParams({ from: 'Amsterdam, Netherlands', to: 'Rome, Italy' })}`);
    expect(body(html)).toContain(data.text.ctaTitle);
    expect(body(html)).toContain('22 December 2026');
    expect(types(html)).toContain('BreadcrumbList');
    expect(cache).toBeNull();
    expect((await page('/trains/nowhere')).status).toBe(404);
    expect((await fetch(`${base}/api/train-routes/nowhere`)).status).toBe(404);
  });

  it('the train overview links every train page', async () => {
    const { status, html } = await page('/trains');
    expect(status).toBe(200);
    for (const p of trainPagePaths().slice(1)) expect(hrefs(html)).toContain(p);
    const list = await api('/train-routes');
    expect(list.routes.map((r: { slug: string }) => `/trains/${r.slug}`)).toEqual(trainPagePaths().slice(1));
  });

  it('JSON-LD cannot be closed by a text in it', async () => {
    const out = await ssrPage('/destinations/lake-garda', undefined, { ...db, destination: async () => ({ ...LAKE, metaDescription: '</script><script>alert(1)</script>' }) });
    expect(JSON.stringify(out!.jsonLd).replace(/</g, '\\u003c')).not.toContain('</script>');
    const { html } = await page('/destinations/lake-garda');
    expect(html.match(/<script type="application\/ld\+json">/g)).toHaveLength(3);
  });

  it('renders a cost page from memory in well under 50 ms', async () => {
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) await ssrPage('/costs/utrecht-to-lake-garda/campervan', 'de', db);
    expect((performance.now() - t0) / 20).toBeLessThan(50);
  });
});

describe('titles and descriptions that fit Google (17 Dec: 20 of 25 titles were cut off)', () => {
  const paths = [
    '/', '/plan', '/pricing', '/destinations', '/road-trips', '/costs', '/gift', '/community', '/community/explorers', '/privacy', '/terms',
    '/destinations/lake-garda', ...ROAD_TRIPS.map((t) => `/road-trips/${t.slug}`), ...costPagePaths(), ...trainPagePaths(),
  ];

  it('keeps every title at most 65 characters and every description 70-160, in every language', () => {
    const bad: string[] = [];
    for (const lang of [undefined, ...COST_LANGS]) {
      for (const p of paths) {
        const m = pageMeta(p, lang);
        if (!m) { bad.push(`${p} missing`); continue; }
        if (m.title.length > TITLE_MAX) bad.push(`${p} ${lang} title ${m.title.length}: ${m.title}`);
        if (m.description.length < DESC_MIN || m.description.length > DESC_MAX) bad.push(`${p} ${lang} description ${m.description.length}: ${m.description}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('gives no two pages the same title or description in a language', () => {
    for (const lang of [undefined, ...COST_LANGS]) {
      // A page not written in this language keeps its English meta, so only the language's own pages are compared.
      const metas = paths.map((p) => pageMeta(p, lang)!).filter((m) => !lang || lang === 'en' || m.langs?.includes(lang));
      const dup = (k: 'title' | 'description') => metas.map((m) => m[k]).filter((x, i, a) => a.indexOf(x) !== i);
      expect(dup('title'), `${lang} titles`).toEqual([]);
      expect(dup('description'), `${lang} descriptions`).toEqual([]);
    }
  });

  it('lists the same pages in the sitemap as before, plus the train pages (22 Dec)', () => {
    expect(sitemapXml([{ slug: 'lake-garda', updatedAt: new Date('2026-12-01') }]).match(/<loc>/g)!.length).toBe(11 + 1 + ROAD_TRIPS.length + sitemapCostPaths().length * 6 + trainPagePaths().length);
    expect(LANGS).toHaveLength(6);
  });
});

describe('the server copies the app\'s own words', () => {
  it('ssrTextData.json matches the frontend translations (run node scripts/sync-ssr-text.js when this fails)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { build } = require('../../scripts/sync-ssr-text.js');
    const now = JSON.parse(fs.readFileSync(path.join(__dirname, 'ssrTextData.json'), 'utf8'));
    expect(now).toEqual(build(path.join(__dirname, '../../../frontend/src')));
  });
});
