// The first screen of a trip opened from its ad (26 Dec): the app's version, the server's version (backend
// src/seo/adLanding.ts) and the critical styles must stay one and the same.
import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GeneratedTrip } from '@/types';
import i18n, { LANGUAGES } from '@/i18n';
import { AD_PLACES, AD_TRIPS } from '@/lib/adTrip';
import { resetFunnelForTest } from '@/lib/funnel';
import { AdHero } from './AdHero';

type Server = {
  AD_SCENES: Record<string, { trip: string; place: string }>;
  adHeroHtml: (slug: string, trip: unknown, lang: string) => string;
  injectAdLanding: (html: string, o: unknown) => string;
};
const root = path.resolve(__dirname, '../../../..');
// Not a literal: the backend is no part of the app's own type check.
const server = (): Promise<Server> => import(/* @vite-ignore */ path.join(root, 'backend/src/seo/adLanding.ts'));

const make = (o: Partial<GeneratedTrip> = {}) => ({
  tripId: 't1', destination: 'Grindelwald, Switzerland', days: 3, totalDistance: 1139.4,
  stops: [{ location: 'Zurich, Switzerland' }, { location: 'Lucerne' }, { location: 'Grindelwald, Switzerland' }],
  itinerary: [{ day: 1, morning: { activity: 'Drive <south> & "up"' } }, { day: 2 }, { day: 3 }],
  hiddenGems: [{ name: 'a' }, { name: 'b' }], lockedGems: 11,
  costs: { updated: 'x', overnight: 110.5, legs: [{ total: 20.4 }, { total: 1038.2 }] },
  planner: { vehicle: 'ev', gemsEnabled: true, stayTypes: ['hotel', 'holiday_home'], kmPerDay: 200, overnights: ['Lucerne', 'Grindelwald, Switzerland', 'Grindelwald, Switzerland'] }, startDate: '2099-06-08T00:00:00.000Z',
  ...o,
}) as unknown as GeneratedTrip;

const app = (slug: string, trip: GeneratedTrip | null) => render(<MemoryRouter><AdHero slug={slug} trip={trip} /></MemoryRouter>);
/** Same tree, attribute order ignored; the server's tap handler is its stand-in for onClick. */
const shape = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  const walk = (n: Node): unknown => (n instanceof Element
    ? [n.tagName.toLowerCase(), Object.fromEntries([...n.attributes].filter((a) => a.name !== 'onclick' && a.name !== 'onsubmit').map((a) => [a.name.toLowerCase(), a.value]).sort()), [...n.childNodes].map(walk)]
    : n.textContent);
  return [...box.childNodes].map(walk);
};

describe('the first screen of an ad\'s trip', () => {
  let beacon: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    resetFunnelForTest();
    beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
  });
  afterEach(() => { void i18n.changeLanguage('en'); delete (window as { __adTap?: number }).__adTap; });

  it('knows a trip, a place and photos for every ad, the same in the app and on the server', async () => {
    const { AD_SCENES } = await server();
    expect(Object.fromEntries(Object.entries(AD_SCENES).map(([k, v]) => [k, v.trip]))).toEqual(AD_TRIPS);
    expect(Object.fromEntries(Object.entries(AD_SCENES).map(([k, v]) => [k, v.place]))).toEqual(AD_PLACES);
    for (const slug of Object.keys(AD_TRIPS)) for (const f of ['780.avif', '780.webp', '780.jpg', '1170.avif', '1170.webp', 'wide.avif', 'wide.webp']) {
      const size = fs.statSync(path.join(root, 'frontend/public/ads', `${slug}-${f}`)).size;
      expect(size, `${slug}-${f}`).toBeGreaterThan(5_000);
      expect(size, `${slug}-${f}`).toBeLessThanOrEqual(120 * 1024);
    }
  });

  it('is drawn tag for tag the same by the server, in every language and for every ad', async () => {
    const { adHeroHtml } = await server();
    const trips = [
      make(),
      make({ costs: undefined, totalDistance: 0, hiddenGems: [], lockedGems: 0, planner: undefined } as never),
      make({ days: 2, stops: [{ location: "Innsbruck, Austria" }, { location: "Cortina d'Ampezzo & co, Italy" }] as never, planner: { rental: 'campervan', gemsEnabled: false } as never }),
      make({ stops: [], days: 40 } as never),
      make({ stops: ['A & "b"', 'C, D', 'Pipe | town', 'E'].map((location) => ({ location })).concat([{ location: 'Road town', overnightOnRoad: true } as never, { location: 'F' }]) as never, planner: { overnights: ['C', 'C, D', 'F'] } as never }),
    ];
    for (const { code } of LANGUAGES) {
      await i18n.changeLanguage(code);
      for (const slug of Object.keys(AD_TRIPS)) for (const trip of trips) {
        const { container, unmount } = app(slug, trip);
        expect(shape(adHeroHtml(slug, trip, code)), `${code} ${slug}`).toEqual(shape(container.innerHTML));
        unmount();
      }
    }
  });

  it('shows the route, only the trip\'s own numbers, one main button and two smaller links', () => {
    app('story-grindelwald', make());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Zurich to Grindelwald, 3 days');
    expect(screen.getByRole('list')).toHaveTextContent('€1,280drive and nights, estimate1,139 kmof driving13gems along the way');
    expect(screen.getByRole('link', { name: 'See the 3 days' })).toHaveAttribute('href', '#trip-days');
    expect(screen.getByRole('button', { name: 'Plan my trip to Grindelwald' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Starting from' })).toHaveValue('Zurich, Switzerland');
    expect(screen.getByRole('link', { name: 'Email it to me' })).toHaveAttribute('href', '#keep-trip');
    expect(screen.getByRole('img', { name: 'Lake Brienz' })).toHaveAttribute('src', '/ads/story-grindelwald-780.jpg');
  });

  it('one tap plans the visitor\'s own trip: their start, the ad\'s end, days and vehicle, begun at once (28 Dec)', () => {
    function Where() { const l = useLocation(); return <output>{JSON.stringify([l.pathname, l.search, l.state])}</output>; }
    render(<MemoryRouter><AdHero slug="story-grindelwald" trip={make()} /><Where /></MemoryRouter>);
    fireEvent.change(screen.getByRole('textbox', { name: 'Starting from' }), { target: { value: ' Ghent, Belgium ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Plan my trip to Grindelwald' }));
    const [path, search, state] = JSON.parse(screen.getByRole('status').textContent!);
    expect([path, Object.fromEntries(new URLSearchParams(search)), state]).toEqual(['/plan', { from: 'Ghent, Belgium', to: 'Grindelwald, Switzerland', via: 'Lucerne', nights: '1', days: '3', vehicle: 'ev', stay: 'hotel,holiday_home', km: '200', start: '2099-06-08' }, { autoStart: true }]);
    expect(beacon).toHaveBeenCalledTimes(1);
  });

  it('the days link scrolls to the days without a history entry and is counted once', () => {
    const days = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'trip-days' }));
    days.scrollIntoView = vi.fn();
    const before = window.history.length;
    app('story-split', make());
    const button = screen.getByRole('link', { name: 'See the 3 days' });
    expect(fireEvent.click(button)).toBe(false);
    fireEvent.click(button);
    expect(days.scrollIntoView).toHaveBeenCalledTimes(2);
    expect(window.history.length).toBe(before);
    expect(beacon).toHaveBeenCalledTimes(1);
    days.remove();
  });

  it('counts a tap made before the app had started', () => {
    (window as { __adTap?: number }).__adTap = 1;
    app('story-split', make());
    expect(beacon).toHaveBeenCalledTimes(1);
  });

  it('every class of the server\'s page is in the list the critical styles are picked from', async () => {
    const { injectAdLanding } = await server();
    const html = injectAdLanding('<html lang="en"><head></head><body><div id="root"></div></body></html>', { slug: 'story-braies', trip: make({ stops: [{ location: 'Innsbruck am schönen Inn' }, { location: 'Cortina d\'Ampezzo' }] as never }), lang: 'en', assets: { css: '', entry: '/a.js', entryCss: '/a.css', preload: [], lang: {} } });
    const list = fs.readFileSync(path.join(root, 'frontend/adLanding.plugin.ts'), 'utf8').split('FIRST_SCREEN_CLASSES = [')[1].split('];')[0];
    const known = new Set([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]));
    const used = new Set([...html.matchAll(/ class="([^"]+)"/g)].flatMap((m) => m[1].split(' ')));
    expect([...used].filter((c) => !known.has(c))).toEqual([]);
  });
});
