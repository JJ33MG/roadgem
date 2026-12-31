// 31 Dec: Split → Dubrovnik showed €14.10 in tolls, the average over all 235 km; only the A1 to Karamatići is tolled (€7.30).
// The toll-free road is already asked for every trip that pays tolls: where both drive the same road, nothing is paid.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RoadLeg } from '../utils/routeGems';
import { ordinaryRoads } from '../utils/roadNumbers';
import { costsForLegs } from './costs';
import { withTolls } from './tollKm';

type R = { route: string; legs: RoadLeg[]; free: string; freeLegs: RoadLeg[] };
const R = JSON.parse(readFileSync(join(__dirname, 'fixtures/tollRoutes.json'), 'utf8')) as Record<string, R>;
const legsOf = (k: string, ordinary?: [number, number][][]) => withTolls({ encoded: R[k].route, legs: R[k].legs, ordinary }, { encoded: R[k].free, legs: R[k].freeLegs });
const tolls = (legs: RoadLeg[]) => costsForLegs({ vehicle: 'car', legs, stayTypes: ['hotel'] }).legs.reduce((n, l) => n + l.tolls, 0);

describe('withTolls: toll only where the toll-free road is another road', () => {
  it('real routed trips come close to the real toll', () => {
    // [route, real toll] with the sources in tables.ts (tollPerTollKm).
    for (const [k, real, off] of [['split-dubrovnik', 7.3, 1.5], ['strasbourg-colmar', 0, 0], ['zagreb-plitvice', 2.8, 1.5]] as const) {
      expect(Math.abs(tolls(legsOf(k)) - real), k).toBeLessThanOrEqual(off);
      expect(Math.abs(tolls(R[k].legs) - real), `${k}: the average was further off`).toBeGreaterThan(off);
    }
    // Verona → Bologna €9.50, Bologna → Florence €8.90: motorway all the way.
    const [a, b] = costsForLegs({ vehicle: 'car', legs: legsOf('bologna-florence'), stayTypes: [] }).legs;
    expect(Math.abs(a.tolls - 9.5)).toBeLessThan(1.6);
    expect(Math.abs(b.tolls - 8.9)).toBeLessThan(0.7);
  });
  it('kilometres on ordinary roads never count, also when the toll-free road goes elsewhere', () => {
    const all = legsOf('split-dubrovnik')[0].countries[0].toll!;
    expect(legsOf('split-dubrovnik', [[[0, 40]]])[0].countries[0].toll!).toBeLessThan(all);
    expect(legsOf('split-dubrovnik', [[[0, 235]]])[0].countries[0].toll).toBe(0);
  });
  it('changes nothing without a toll-free road, and only in countries with tolls per km', () => {
    const legs = R['split-dubrovnik'].legs;
    expect(withTolls({ encoded: R['split-dubrovnik'].route, legs }, null)).toEqual(legs);
    expect(withTolls({ encoded: R['split-dubrovnik'].route, legs }, { encoded: '', legs: [] })).toEqual(legs);
    const de = legs.map((l) => ({ ...l, countries: [{ code: 'DE', km: l.km }] }));
    expect(withTolls({ encoded: R['split-dubrovnik'].route, legs: de }, { encoded: R['split-dubrovnik'].free, legs: R['split-dubrovnik'].freeLegs })).toEqual(de);
  });
  it('the campervan rate and the toll-free switch keep working', () => {
    const legs = legsOf('split-dubrovnik');
    const cost = (vehicle: 'car' | 'campervan', tollFree = false) => costsForLegs({ vehicle, legs, stayTypes: [], tollFree }).legs[0].tolls;
    expect(cost('campervan')).toBeCloseTo(cost('car') * 1.5, 1);
    expect(cost('car', true)).toBe(0);
  });
});

describe('ordinaryRoads: the kilometres on roads that are never a toll motorway', () => {
  it('by their road number; a motorway, a bare E-number and a step without a number stay possible', () => {
    expect(ordinaryRoads([
      { distanceKm: 1, instruction: 'Head north on Riva' },
      { distanceKm: 20, instruction: 'Merge onto <b>A1/E71</b>' },
      { distanceKm: 10, instruction: 'Continue onto E65' },
      { distanceKm: 30, instruction: 'Turn left onto D8/E65' },
      { distanceKm: 5, instruction: 'Continue onto D8' },
      { distanceKm: 4, instruction: 'Take the exit onto SS1 toward A12' },
    ])).toEqual([[31, 70]]);
  });
});
