import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import router from './roadTrips';
import { ROAD_TRIP_TEXT } from '../seo/roadTripsI18n';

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

const get = (path: string, lang?: string) => fetch(`${base}${path}`, { headers: lang ? { 'x-lang': lang } : {} });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (r: Response): Promise<any> => r.json();

describe('the road-trip pages answer in the traveller\'s language (QA 9 Dec, S13)', () => {
  it('sends a trip in the x-lang language, English without one', async () => {
    const fr = await json(await get('/road-trips/norway-fjords-campervan', 'fr'));
    expect(fr.title).toBe(ROAD_TRIP_TEXT['norway-fjords-campervan']!.fr!.title);
    expect(fr.stops[0].place).toBe('Bergen');
    const res = await get('/road-trips/norway-fjords-campervan');
    expect(res.headers.get('vary')).toMatch(/x-lang/i);
    expect((await json(res)).title).toMatch(/^Norway's fjords/);
  });

  it('lists the trips in that language', async () => {
    const nl = await json(await get('/road-trips', 'nl'));
    expect(nl.trips.map((t: { title: string }) => t.title)).toContain(ROAD_TRIP_TEXT['tuscany-with-kids']!.nl!.title);
  });
});

describe('the cost pages\' data (10 Dec: NL, DE and EN, per vehicle, per country)', () => {
  it('sends a route for one vehicle with its text in the x-lang language and the planner\'s place names', async () => {
    const res = await get('/road-costs/utrecht-to-lake-garda?vehicle=campervan', 'nl');
    expect(res.headers.get('cache-control')).toMatch(/public/);
    expect(res.headers.get('vary')).toMatch(/x-lang/i);
    const nl = await json(res);
    expect(nl.vehicle).toBe('campervan');
    expect(nl.text.h1).toBe('Wat kost de rit van Utrecht naar het Gardameer met de camper?');
    expect(nl.toName).toBe('Gardameer');
    expect(nl.plan).toEqual({ from: 'Utrecht, Netherlands', to: 'Lake Garda, Italy' });
    expect(nl.countries.map((c: { slug: string }) => c.slug)).toEqual(['netherlands', 'germany', 'austria', 'italy']);
    expect(nl.extraTolls).toEqual(['brenner']);
    expect(nl.byVehicle.campervan.total).toBeGreaterThan(nl.byVehicle.car.total);
  });

  it('plans a region from its town, and writes the page in French, Spanish and Italian too (12 Dec)', async () => {
    const fr = await json(await get('/road-costs/munich-to-tuscany', 'fr'));
    expect(fr.plan.to).toBe('Florence, Italy');
    expect(fr.vehicle).toBeNull();
    expect(fr.text.h1).toBe('Combien coûte le trajet de Munich en Toscane\u00a0?');
    expect([fr.fromName, fr.toName, fr.townName]).toEqual(['Munich', 'Toscane', 'Florence']);
    const it = await json(await get('/road-costs/munich-to-tuscany?vehicle=campervan', 'it'));
    expect(it.text.h1).toBe('Quanto costa il viaggio da Monaco di Baviera in Toscana in camper?');
    expect(it.townName).toBe('Firenze');
    const es = await json(await get('/road-costs/country/netherlands', 'es'));
    expect(es.inName).toBe('en los Países Bajos');
    expect(es.text.h1).toMatch(/^Zonas de bajas emisiones/);
    const list = await json(await get('/road-costs', 'it'));
    expect(list.routes.find((r: { slug: string }) => r.slug === 'antwerp-to-lake-garda').fromName).toBe('Anversa');
    expect(list.routes.find((r: { slug: string }) => r.slug === 'munich-to-lake-garda').toName).toBe('Lago di Garda');
  });

  it('404s an unknown vehicle or country', async () => {
    expect((await get('/road-costs/utrecht-to-lake-garda?vehicle=bike')).status).toBe(404);
    expect((await get('/road-costs/country/atlantis')).status).toBe(404);
  });

  it('sends a country page with the tables\' facts and the routes through it', async () => {
    const de = await json(await get('/road-costs/country/austria', 'de'));
    expect(de.name).toBe('Österreich');
    expect(de.vignette).toEqual({ label: '10-Tages-Vignette Österreich 2027', price: 13 });
    expect(de.text.h1).toMatch(/Österreich/);
    expect(de.routes.length).toBeGreaterThan(10);
  });

  it('lists the routes with their names in the language, and the countries', async () => {
    const de = await json(await get('/road-costs', 'de'));
    expect(de.routes.find((r: { slug: string }) => r.slug === 'cologne-to-lake-garda')).toMatchObject({ fromName: 'Köln', toName: 'Gardasee' });
    expect(de.countries.find((c: { slug: string }) => c.slug === 'austria').name).toBe('Österreich');
  });
});

describe('the open data answers stay out of the search results themselves (28 Dec)', () => {
  it('sends X-Robots-Tag: noindex with every answer', async () => {
    for (const p of ['/road-trips', '/road-trips/tuscany-with-kids', '/road-costs', '/road-costs/munich-to-tuscany', '/road-costs/country/austria', '/train-routes']) {
      expect((await get(p)).headers.get('x-robots-tag'), p).toBe('noindex');
    }
  });
});
