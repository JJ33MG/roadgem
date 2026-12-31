// 31 Dec: the drive cost calculator (/costs/calculator) and the three routes people search for most.
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TABLES } from '../costs/tables';
import { costsForLegs } from '../costs/costs';
import router from '../routes/roadTrips';
import { CALC_COUNTRIES, calcView, parseCalc } from './calculator';
import { COST_LANGS, costRouteText } from './costPages';
import { pageMeta, sitemapXml } from './pages';
import { costRouteView, findCostRoute } from './roadTrips';
import { ssrPage, type SsrDb } from './ssrBody';
import TEXT from './ssrTextData.json';

const calc = (q: string, lang: (typeof COST_LANGS)[number] = 'en') => {
  const p = new URLSearchParams(q);
  return calcView(parseCalc(Object.fromEntries([...new Set(p.keys())].map((k) => { const v = p.getAll(k); return [k, v.length > 1 ? v : v[0]]; }))), lang);
};

describe('the calculator counts with the cost engine', () => {
  it('gives a known route the numbers of its own cost page', () => {
    for (const v of ['car', 'ev', 'campervan', 'caravan'] as const) {
      expect(calc(`route=munich-to-hallstatt&vehicle=${v}`).result!.costs).toEqual(costRouteView(findCostRoute('munich-to-hallstatt')!).byVehicle[v]);
    }
  });
  it('adds up your own km per country, with your own consumption', () => {
    const r = calc('route=own&country=DE&km=200&country=AT&km=100&vehicle=car&use=8').result!;
    expect(r.km).toBe(300);
    expect(r.costs.fuel).toBeCloseTo(200 * 0.08 * TABLES.fuel.DE.petrol + 100 * 0.08 * TABLES.fuel.AT.petrol, 2);
    expect(r.costs.vignettes).toEqual([expect.objectContaining({ country: 'AT', price: TABLES.vignettes.AT.price })]);
  });
  it('there and back doubles fuel and tolls, a vignette counts once', () => {
    const one = calc('route=cologne-to-florence').result!;
    const two = calc('route=cologne-to-florence&back=1').result!;
    expect(two.km).toBe(one.km * 2);
    expect(two.costs.fuel).toBeCloseTo(one.costs.fuel * 2, 1);
    expect(two.costs.tolls).toBeCloseTo(one.costs.tolls * 2, 1);
    expect(two.costs.vignettes).toEqual(one.costs.vignettes);
    expect(two.costs.warnings).toEqual(one.costs.warnings);
  });
  it('shows an example first; your own route without km has no result', () => {
    expect(calc('').input).toMatchObject({ route: 'cologne-to-florence', vehicle: 'car', back: false });
    expect(calc('').result).not.toBeNull();
    expect(calc('route=own').result).toBeNull();
    expect(calc('country=FR&km=300').input.route).toBeNull(); // the plain form: own km win over the route
  });
  it('leaves nonsense out', () => {
    const v = calc('route=nowhere&vehicle=tank&use=-4');
    expect(v.input).toMatchObject({ route: 'cologne-to-florence', vehicle: 'car', use: null });
    expect(calc('route=own&country=XX&km=100&country=FR&km=abc&country=DE&km=999999').result).toBeNull();
    expect(calc('route=own&country=__proto__&km=100').result).toBeNull();
    expect(calc('route=own&country=FR&km=1e999&use=NaN').result).toBeNull();
    expect(calc(`route=own&${Array.from({ length: 50 }, () => 'country=FR&km=10').join('&')}`).input.rows.length).toBeLessThanOrEqual(8);
  });
  it('offers only countries the tables know something about, and names tolls it cannot count', () => {
    for (const c of CALC_COUNTRIES) expect(Boolean(TABLES.fuel[c] || TABLES.tollPerKm[c] || TABLES.tollsNotIncluded[c] || TABLES.vignetteNotIncluded[c]), c).toBe(true);
    expect(CALC_COUNTRIES).not.toContain('default');
    expect(calc('route=own&country=NO&km=400').result!.costs.tollsNotIncluded).toEqual(['NO']);
    expect(calc('route=own&country=RO&km=400').result!.costs.tollsNotIncluded).toEqual(['RO']);
  });
  it('plans the chosen route with its vehicle; your own km open the empty planner', () => {
    expect(calc('route=zurich-to-grindelwald&vehicle=ev').plan).toEqual({ from: 'Zurich, Switzerland', to: 'Grindelwald, Switzerland', vehicle: 'ev' });
    expect(calc('route=own&country=FR&km=300').plan).toBeNull();
  });
});

describe('the calculator page', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    const app = express();
    app.use('/api', router);
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));
  const ssr = async (q: Record<string, unknown> = {}, lang?: 'nl' | 'en') => (await ssrPage('/costs/calculator', lang, {} as SsrDb, q))!;

  it('answers the search in its title and description, in every language, and stands in the sitemap', () => {
    const en = pageMeta('/costs/calculator')!;
    expect(en.title).toMatch(/trip cost calculator/i);
    expect(en.title).toMatch(/gas/i);
    expect(en.title).toMatch(/Europe/);
    expect(en.index).toBe(true);
    expect(new Set(COST_LANGS.map((l) => pageMeta('/costs/calculator', l)!.title)).size).toBe(6);
    expect(sitemapXml([])).toContain('<loc>https://roamgem.com/costs/calculator</loc>');
    expect(pageMeta('/costs/calculator/car')).toBeNull();
  });
  it('the server writes the form, a worked result and the prices per country, without JavaScript', async () => {
    const { html, jsonLd } = await ssr();
    expect(html).toContain('<form action="/costs/calculator" method="get"');
    expect(html).toContain('Cologne to Florence');
    const total = calc('').result!.costs.total;
    expect(html).toContain(new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' }).format(total));
    for (const c of ['france', 'austria', 'switzerland']) expect(html).toContain(`href="/costs/country/${c}"`);
    expect(html).toMatch(/href="\/plan\?from=Cologne/);
    expect(html.replace(/<[^>]+>/g, ' ').split(/\s+/).length).toBeGreaterThan(300);
    expect(jsonLd.map((x) => x['@type'])).toEqual(['BreadcrumbList', 'WebApplication']);
  });
  it('the plain form works: what you send comes back with its result, escaped, in the page\'s language', async () => {
    const { html } = await ssr({ country: ['FR', '"><script>'], km: ['500', '1'], use: '7', lang: 'nl' }, 'nl');
    expect(html).not.toContain('<script>');
    expect(html).toContain('name="lang" value="nl"');
    expect(html).toContain('500 km');
    expect(html).toContain('value="7"');
  });
  it('the API gives the same result, kept out of the search results', async () => {
    const res = await fetch(`${base}/road-costs/calculator?route=cologne-to-florence&vehicle=car`, { headers: { 'x-lang': 'de' } });
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    const d = (await res.json()) as ReturnType<typeof calcView>;
    expect(d.result!.costs.total).toBe(calc('').result!.costs.total);
    expect(d.routes.find((r) => r.slug === 'cologne-to-florence')).toMatchObject({ from: 'Köln', to: 'Florenz' });
    expect(d.text.h1).toMatch(/Rechner|rechner/);
  });
  it('is linked from /costs and from every route page', async () => {
    expect((await ssrPage('/costs', undefined, {} as SsrDb))!.html).toContain('href="/costs/calculator"');
    expect((await ssrPage('/costs/split-to-dubrovnik', undefined, {} as SsrDb))!.html).toContain('href="/costs/calculator#route=split-to-dubrovnik"');
  });
});

describe('the three searched routes (31 Dec)', () => {
  it('Split to Dubrovnik: Croatia only, the toll of the A1 stretch and not an average over all km', async () => {
    const r = findCostRoute('split-to-dubrovnik')!;
    expect(r.leg.countries.map((c) => c.code)).toEqual(['HR']);
    const v = costRouteView(r).byVehicle;
    expect(v.car.tolls).toBe(7.3);
    expect(v.campervan.tolls).toBeCloseTo(7.3 * TABLES.tollFactor.campervan, 2);
    const html = (await ssrPage('/costs/split-to-dubrovnik', undefined, {} as SsrDb))!.html;
    for (const s of ['Pelješac', 'Neum', 'Karamatići', '1 March 2027', '31 December 2026']) expect(html).toContain(s);
  });
  it('Munich to Neuschwanstein: only fuel, and where to park', async () => {
    const r = findCostRoute('munich-to-neuschwanstein')!;
    const c = costRouteView(r).byVehicle.car;
    expect([c.tolls, c.vignettes, c.tollsNotIncluded]).toEqual([0, [], []]);
    expect(costRouteText(r, null, 'de').h1).toBe('Was kostet die Fahrt von München nach Neuschwanstein?');
    const html = (await ssrPage('/costs/munich-to-neuschwanstein/car', undefined, {} as SsrDb))!.html;
    for (const s of ['no vignette', 'Hohenschwangau', 'A96', 'B17', 'P2']) expect(html).toContain(s);
    expect(html).toContain(`from=Munich%2C+Germany&amp;to=Hohenschwangau%2C+Germany`);
  });
  it('Zurich to Grindelwald: the Swiss vignette with its year, and the ready trip', async () => {
    const r = findCostRoute('zurich-to-grindelwald')!;
    expect(costRouteView(r).byVehicle.car.vignettes).toEqual([expect.objectContaining({ country: 'CH', price: 43 })]);
    expect(costRouteText(r, null, 'it').h1).toBe('Quanto costa il viaggio da Zurigo a Grindelwald?');
    const html = (await ssrPage('/costs/zurich-to-grindelwald', undefined, {} as SsrDb))!.html;
    for (const s of ['CHF 40', '1 December 2026', '31 January 2028', 'href="/trips/cmy1kahzb007ihjnd6259k4ei"']) expect(html).toContain(s);
  });
  it('every fact exists in every language', () => {
    for (const slug of ['split-to-dubrovnik', 'munich-to-neuschwanstein', 'zurich-to-grindelwald']) {
      const facts = findCostRoute(slug)!.facts!;
      expect(facts.length).toBeGreaterThan(1);
      for (const l of COST_LANGS) for (const f of facts) expect((TEXT as unknown as Record<string, { cp: { fact: Record<string, string> } }>)[l].cp.fact[f], `${l}.${f}`).toBeTruthy();
    }
  });
});

describe('vignette prices of 2027', () => {
  it('Austria 13.00 (the ÖAMTC table of 2027), Switzerland CHF 40, each label with its year', () => {
    expect(TABLES.vignettes.AT).toEqual({ label: 'Austrian 10-day vignette 2027', price: 13 });
    expect(TABLES.vignettes.CH).toEqual({ label: 'Swiss yearly vignette 2027', price: 43 });
  });
  it('a stretch with a known toll uses it, without tolls it stays free', () => {
    const legs = [{ km: 230, hours: 3, countries: [{ code: 'HR', km: 230, toll: 7.3 }] }];
    expect(costsForLegs({ vehicle: 'car', legs, stayTypes: [] }).legs[0].tolls).toBe(7.3);
    expect(costsForLegs({ vehicle: 'car', legs, stayTypes: [], tollFree: true }).legs[0].tolls).toBe(0);
  });
});
