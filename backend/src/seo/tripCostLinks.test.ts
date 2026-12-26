// 26 Dec (proposals mkt-roadgem~7dabc77c, ~b1bbebdc): a road trip links only to cost pages that exist and fit it, and
// what the overview says about the estimate is what the cost engine counts.
import { describe, expect, it } from 'vitest';
import { TABLES } from '../costs/tables';
import { costsForLegs } from '../costs/costs';
import { costPagePaths } from './costPages';
import { ROAD_TRIPS, findCostRoute, roadTripView } from './roadTrips';
import { tripCostLinks } from './tripCostLinks';
import TEXT from './ssrTextData.json';

const LANGS = ['en', 'nl', 'fr', 'de', 'es', 'it'] as const;

describe('cost pages linked from a ready-made road trip', () => {
  it('every link is an existing page: a drive ending in the first town, or a country on the way', () => {
    const paths = new Set(costPagePaths());
    for (const t of ROAD_TRIPS) for (const l of LANGS) {
      const k = tripCostLinks(t, l);
      for (const r of k.toStart) {
        expect(paths.has(`/costs/${r.slug}`), r.slug).toBe(true);
        const route = findCostRoute(r.slug)!;
        expect(route.town ?? route.to).toBe(t.stops[0].name);
      }
      expect(k.countries.length).toBeGreaterThan(0);
      for (const c of k.countries) expect(paths.has(`/costs/country/${c.slug}`), c.slug).toBe(true);
    }
  });
  it('Tuscany has drives to Florence, the fjords to Bergen, the Christmas markets none to Cologne', () => {
    const by = (slug: string) => tripCostLinks(ROAD_TRIPS.find((t) => t.slug === slug)!, 'de');
    expect(by('tuscany-with-kids').town).toBe('Florenz');
    expect(by('tuscany-with-kids').toStart.map((r) => r.slug)).toContain('cologne-to-florence');
    expect(by('norway-fjords-campervan').toStart.map((r) => r.slug)).toContain('hamburg-to-norwegian-fjords');
    expect(by('christmas-markets-cologne-strasbourg').toStart).toEqual([]);
    expect(by('christmas-markets-cologne-strasbourg').countries.map((c) => c.slug)).toEqual(expect.arrayContaining(['germany', 'france']));
  });
});

describe('"What the cost estimate includes" is what the engine counts', () => {
  it('a campervan pays more toll, a vignette counts once, the nights are in the whole trip', () => {
    const legs = [{ km: 200, hours: 3, countries: [{ code: 'AT', km: 100 }, { code: 'IT', km: 100 }] }, { km: 100, hours: 1, countries: [{ code: 'AT', km: 100 }] }];
    const car = costsForLegs({ vehicle: 'car', legs, stayTypes: ['hotel'] });
    const van = costsForLegs({ vehicle: 'campervan', legs, stayTypes: ['campsite'] });
    expect(van.legs[0].tolls).toBeGreaterThan(car.legs[0].tolls);
    expect(car.legs.flatMap((x) => x.vignettes)).toHaveLength(1);
    const v = roadTripView(ROAD_TRIPS[0]);
    expect(v.wholeTrip).toBeCloseTo(v.costs.total + v.stays.nights * TABLES.overnight.hotel, 2);
  });
  it('zone stickers are named as not included, and no text claims official checks or real prices', () => {
    const word = { en: 'low-emission', nl: 'milieuzones', fr: 'faibles émissions', de: 'Umweltzonen', es: 'bajas emisiones', it: 'basse emissioni' };
    for (const l of LANGS) {
      const rt = (TEXT as unknown as Record<string, { rt: Record<string, string> }>)[l].rt;
      expect(rt.notIn, l).toContain(word[l]);
      expect(rt.includesNote, l).toContain('{{date}}');
      for (const k of ['includes', 'inFuel', 'inTolls', 'inVignettes', 'inNights', 'notIn', 'includesNote', 'driveTo']) expect(rt[k], `${l}.${k}`).toBeTruthy();
      expect(Object.values(rt).filter((x) => typeof x === 'string').join(' '), l).not.toMatch(/official source|officiële bron|source officielle|offizielle Quelle/i);
    }
  });
});
