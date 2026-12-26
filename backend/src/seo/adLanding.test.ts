// A trip opened from its ad: the first screen is in the server's page (26 Dec).
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AD_SCENES, adScene, goTarget, pageLang, parseAdAssets, scriptJson, type AdAssets, type PublicTrip } from './adLanding';
import { siteHandler, type SiteDb } from './site';

const G = AD_SCENES['story-grindelwald'].trip;
const INDEX = fs.readFileSync(path.join(__dirname, '../../../frontend/index.html'), 'utf8')
  .replace('<script type="module" src="/src/main.tsx"></script>', '')
  .replace('</head>', '<script type="module" crossorigin src="/assets/index-A1.js"></script>\n<link rel="modulepreload" crossorigin href="/assets/x.js">\n<link rel="stylesheet" crossorigin href="/assets/index-B2.css">\n</head>');
const assets: AdAssets = { css: '.ad-hero{color:red}', entry: '/assets/index-A1.js', entryCss: '/assets/index-B2.css', preload: ['/assets/Trip-C3.js'], lang: { nl: '/assets/nl-D4.js' } };
const trip: PublicTrip = {
  tripId: G, destination: 'Grindelwald', days: 3, totalDistance: 139,
  stops: [{ location: 'Zurich, Switzerland' }, { location: 'Grindelwald, Switzerland' }],
  itinerary: [{ day: 1, morning: { activity: 'Lake </script><script>alert(1)</script> walk' } }, { day: 2 }, { day: 3 }],
  hiddenGems: [{ name: 'Open gem' }], lockedGems: 11, costs: { legs: [{ total: 60 }], overnight: 110 }, planner: { vehicle: 'car' },
};

const row = (id: string) => ({ id, startLocation: 'Zurich, Switzerland', destination: 'Grindelwald, Switzerland', days: 3, totalDistance: 139 });
const db = { trip: async (id: string) => (id === 'gone' ? null : row(id)), publicTrip: async (id: string) => { if (id === 'broken') throw new Error('db'); return { ...trip, tripId: id }; } } as unknown as SiteDb;

let server: Server; let base = ''; let bare = '';
beforeAll(async () => {
  const app = express();
  app.use('/bare', siteHandler(INDEX, db, null));
  app.get(/.*/, siteHandler(INDEX, db, assets));
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  bare = `${base}/bare`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
const get = async (url: string, lang = '') => {
  const res = await fetch(url, { redirect: 'manual', headers: lang ? { 'accept-language': lang } : {} });
  return { status: res.status, html: await res.text(), headers: res.headers };
};
const data = (html: string) => JSON.parse(/<script type="application\/json" id="trip-data">([\s\S]*?)<\/script>/.exec(html)![1]);
const tags = (html: string) => (html.match(/<(title|meta|link rel="canonical")[^>]*>/g) ?? []).join('\n');

describe('the page of an ad\'s trip', () => {
  it('has the photo, the title, the numbers and the button before any script, and preloads the photo', async () => {
    const { html, status, headers } = await get(`${base}/trips/${G}?from_ad=story-grindelwald&utm_source=instagram`);
    expect(status).toBe(200);
    expect(headers.get('vary')).toMatch(/Accept-Language/);
    const first = html.slice(0, html.indexOf('<script'));
    for (const s of ['Zurich to Grindelwald, 3 days', '€280', '139 km', '<strong>12</strong>', 'See the 3 days', '/ads/story-grindelwald-780.jpg', '.ad-hero{color:red}']) expect(first).toContain(s);
    expect(html).toMatch(/<link rel="preload" as="image"[^>]*story-grindelwald-1170\.avif/);
  });
  it('starts the app\'s files from the loader, not from the head', async () => {
    const { html } = await get(`${base}/trips/${G}?from_ad=story-grindelwald`);
    expect(html).not.toMatch(/<script type="module"/);
    expect(html.replace(/<noscript>.*?<\/noscript>/g, '')).not.toMatch(/<link rel="stylesheet"/);
    expect(html).toContain('"/assets/index-A1.js"');
    expect(html).toContain('<noscript><link rel="stylesheet" href="/assets/index-B2.css" /></noscript>');
  });
  it('carries exactly what an anonymous viewer gets, and no text in it can break out', async () => {
    const { html } = await get(`${base}/trips/${G}?from_ad=story-grindelwald`);
    expect(data(html)).toEqual(trip);
    expect(html).not.toContain('<script>alert(1)');
    expect(scriptJson({ a: '</script>\u2028' })).toBe('{"a":"\\u003c/script\\u003e\\u2028"}');
  });
  it('is in the visitor\'s language: ?lang=, else the browser\'s', async () => {
    const nl = await get(`${base}/trips/${G}?from_ad=story-grindelwald`, 'nl-BE,nl;q=0.9,en;q=0.8');
    expect(nl.html).toContain('<html lang="nl">');
    expect(nl.html).toContain('Zurich naar Grindelwald, 3 dagen');
    expect(nl.html).toContain('/assets/nl-D4.js');
    expect((await get(`${base}/trips/${G}?from_ad=story-grindelwald&lang=de`, 'nl')).html).toContain('Zurich nach Grindelwald, 3 Tage');
    expect(pageLang(undefined, 'pl,cs;q=0.9')).toBe('en');
    expect(pageLang('xx', 'cs, en;q=0.4, fr;q=0.8')).toBe('fr');
    expect(pageLang(undefined, undefined)).toBe('en');
  });
  it('keeps the link preview of the trip as it is without from_ad', async () => {
    const ad = tags((await get(`${base}/trips/${G}?from_ad=story-grindelwald`)).html);
    expect(ad).toBe(tags((await get(`${bare}/trips/${G}`)).html));
    expect(ad).toContain(`/api/trips/${G}/map?w=640&amp;h=336`);
  });
  it('another trip, slug or build without the file gets the page as it was, with its trip in it', async () => {
    for (const url of [`${base}/trips/${G}`, `${base}/trips/${G}?from_ad=story-split`, `${base}/trips/${G}?from_ad=constructor`, `${bare}/trips/${G}?from_ad=story-grindelwald`]) {
      const { html } = await get(url);
      expect(html).toContain('<div id="root"></div>');
      expect(html).toContain('<link rel="stylesheet"');
      expect(data(html).lockedGems).toBe(11);
    }
    const broken = await get(`${base}/trips/broken`);
    expect(broken.status).toBe(200);
    expect(broken.html).not.toContain('trip-data');
    expect(parseAdAssets(null)).toBeNull();
    expect(parseAdAssets('{"css":1}')).toBeNull();
    expect(parseAdAssets('nope')).toBeNull();
  });
  it('/go/<slug> goes straight to the trip with every parameter kept; an unknown slug is the app\'s', async () => {
    const go = await get(`${base}/go/story-grindelwald?utm_source=ig&utm_medium=paid&fbclid=a%2Bb`);
    expect(go.status).toBe(302);
    expect(go.headers.get('location')).toBe(`/trips/${G}?utm_source=ig&utm_medium=paid&fbclid=a%2Bb&from_ad=story-grindelwald`);
    expect(goTarget('/go/nope', '/go/nope')).toBeNull();
    expect(goTarget('/go/constructor', '/go/constructor')).toBeNull();
    expect((await get(`${base}/go/nope`)).status).toBe(200);
    expect(adScene(G, ['story-grindelwald'])).toBeNull();
  });
});
