import { describe, expect, it } from 'vitest';
import { COST_ROUTES, ROAD_TRIPS, costRouteView, roadTripView } from './roadTrips';
import { pageMeta, sitemapXml } from './pages';

describe('ready-made road trips (Christmas markets, Norwegian fjords, Tuscany with kids)', () => {
  it('has the three trips, each with stops, real places and legs whose km add up', () => {
    expect(ROAD_TRIPS.map((t) => t.slug)).toEqual(['christmas-markets-cologne-strasbourg', 'norway-fjords-campervan', 'tuscany-with-kids']);
    for (const t of ROAD_TRIPS) {
      expect(t.stops.length).toBeGreaterThanOrEqual(5);
      expect(t.stops.every((s) => s.gems.length >= 1)).toBe(true);
      expect(t.legs.length).toBe(t.stops.length - 1);
      for (const l of t.legs) expect(l.countries.reduce((n, c) => n + c.km, 0)).toBe(l.km);
    }
  });

  it('shows the driving costs from the shared cost tables, per leg and in total', () => {
    const v = roadTripView(ROAD_TRIPS[2]); // Tuscany: Italy only, tolls but no vignette
    expect(v.costs.km).toBe(ROAD_TRIPS[2].legs.reduce((n, l) => n + l.km, 0));
    expect(v.costs.fuel).toBeGreaterThan(0);
    expect(v.costs.vignettes).toEqual([]);
    expect(v.costs.total).toBeCloseTo(v.costs.fuel + v.costs.tolls, 1);
    expect(v.costs.warnings.join(' ')).toMatch(/ZTL/);
  });
});

describe('the whole trip, nights included (Jarne, 5 Dec: a road trip price without stays is not the real price)', () => {
  it('adds the nights at the app\'s average price: a hotel by car, a campsite by campervan', () => {
    const xmas = roadTripView(ROAD_TRIPS[0]);
    const nights = ROAD_TRIPS[0].stops.reduce((n, s) => n + s.nights, 0);
    expect(xmas.stays).toEqual({ nights, kind: 'hotel', perNight: 110, total: nights * 110 });
    expect(xmas.wholeTrip).toBeCloseTo(xmas.costs.total + nights * 110, 2);
    const fjords = roadTripView(ROAD_TRIPS[1]); // by campervan
    expect(fjords.stays.kind).toBe('campsite');
    expect(fjords.stays.perNight).toBe(35);
  });
});

describe('cost pages per popular route from Brussels, Amsterdam and Cologne', () => {
  it('starts with the first 10 routes, each from one of the three cities (more from 10 Dec: costPages.test.ts)', () => {
    const first = COST_ROUTES.slice(0, 10);
    expect(new Set(first.map((r) => r.slug)).size).toBe(10);
    for (const r of first) expect(['Brussels', 'Amsterdam', 'Cologne']).toContain(r.from);
  });

  it('gives tolls, vignettes and fuel for each vehicle, a vignette counted once', () => {
    const r = COST_ROUTES.find((x) => x.slug === 'amsterdam-to-lake-garda')!;
    const v = costRouteView(r);
    expect(Object.keys(v.byVehicle)).toEqual(['car', 'ev', 'campervan', 'caravan']);
    expect(v.byVehicle.car.vignettes.map((x) => x.country)).toEqual(['AT']);
    expect(v.byVehicle.car.tolls).toBeGreaterThan(0); // Italian motorway
    expect(v.byVehicle.campervan.fuel).toBeGreaterThan(v.byVehicle.car.fuel);
  });
});

describe('their pages for Google', () => {
  it('knows each trip, cost page and the gift page, and 404s unknown slugs', () => {
    expect(pageMeta('/road-trips/tuscany-with-kids')!.title).toMatch(/Tuscany/);
    expect(pageMeta('/road-trips/tuscany-with-kids')!.index).toBe(true);
    expect(pageMeta('/road-trips')!.index).toBe(true);
    expect(pageMeta('/costs/amsterdam-to-lake-garda')!.title).toMatch(/Amsterdam to Lake Garda/);
    expect(pageMeta('/costs')!.index).toBe(true);
    expect(pageMeta('/road-trips/nope')).toBeNull();
    expect(pageMeta('/costs/nope')).toBeNull();
    expect(pageMeta('/gift')!.index).toBe(true);
    expect(pageMeta('/gift/RG-ABCD-EFGH')!.index).toBe(false);
  });

  it('lists them in the sitemap', () => {
    const xml = sitemapXml([]);
    expect(xml).toContain('<loc>https://roamgem.com/gift</loc>');
    expect(xml).toContain('<loc>https://roamgem.com/road-trips/norway-fjords-campervan</loc>');
    expect(xml).toContain('<loc>https://roamgem.com/costs/brussels-to-barcelona</loc>');
    expect(xml).not.toContain('/gift/RG');
  });
});
