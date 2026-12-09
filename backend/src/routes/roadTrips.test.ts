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
