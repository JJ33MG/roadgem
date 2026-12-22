// Live check 22 Dec: Amsterdam → Lake Como, car, 3 days, 350 km a day gave day 1 Amsterdam → Freiburg 687 km and
// day 3 Lugano → Como about 35 km, while the prompt says never more than 420 km.
import { describe, expect, it, vi } from 'vitest';
import { dayKms, longDays, maxDayKm, planNights, pointAtKm, rebalanceTrip } from './dayDistance';
import { kmBetween, type LatLng, type RoadLine } from './routeGems';

const stop = (location: string, latitude: number, longitude: number) => ({ location, latitude, longitude, reason: '', description: '', activities: [] });
const AMS = stop('Amsterdam', 52.3676, 4.9041);
const FRE = stop('Freiburg im Breisgau', 47.999, 7.8421);
const LUG = stop('Lugano', 46.0037, 8.9511);
const COM = stop('Como', 45.8081, 9.0852);
const LEG_KM = [687, 330, 35];

/** A fixture road: straight lines between the plan's stops, with the road kilometres of the live check. */
function fixtureRoad(stops: { latitude: number; longitude: number }[], legKm: number[]): RoadLine {
  const pts = stops.map((s) => ({ lat: s.latitude, lng: s.longitude }));
  const points: LatLng[] = [];
  pts.forEach((p, i) => {
    if (i === 0) return points.push(p);
    for (let k = 1; k <= 20; k++) points.push({ lat: pts[i - 1].lat + ((p.lat - pts[i - 1].lat) * k) / 20, lng: pts[i - 1].lng + ((p.lng - pts[i - 1].lng) * k) / 20 });
  });
  return { points, encoded: 'fixture', legs: legKm.map((km) => ({ km, hours: km / 90, countries: [] })) };
}

/** The road kilometre of any point near the fixture road (as a router would measure it). */
const original = [AMS, FRE, LUG, COM].map((s) => ({ lat: s.latitude, lng: s.longitude }));
function roadKm(p: LatLng): number {
  let best = { off: Infinity, km: 0 };
  let start = 0;
  original.forEach((a, i) => {
    if (i === original.length - 1) return;
    const b = original[i + 1];
    const f = Math.max(0, Math.min(1, ((p.lat - a.lat) * (b.lat - a.lat) + (p.lng - a.lng) * (b.lng - a.lng)) / ((b.lat - a.lat) ** 2 + (b.lng - a.lng) ** 2)));
    const q = { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
    const off = kmBetween(p, q);
    if (off < best.off) best = { off, km: start + f * LEG_KM[i] };
    start += LEG_KM[i];
  });
  return best.km;
}
const reroute = vi.fn(async (stops: { latitude: number; longitude: number }[]) => {
  const at = stops.map((s) => roadKm({ lat: s.latitude, lng: s.longitude }));
  return fixtureRoad(stops, at.slice(1).map((km, i) => Math.round(km - at[i])));
});
const townNear = vi.fn(async (p: LatLng) => ({ name: `Town ${p.lat.toFixed(2)}`, lat: p.lat, lng: p.lng }));

describe('dayKms and longDays', () => {
  it('reads the kilometres of each day from the legs and the nights', () => {
    expect(dayKms(LEG_KM, [1, 2, 3])).toEqual([687, 330, 35]);
    expect(dayKms(LEG_KM, [1, 1, 3])).toEqual([687, 0, 365]);
    expect(maxDayKm(350)).toBe(420);
    expect(longDays(LEG_KM, [1, 2, 3], 350)).toEqual([{ day: 1, km: 687 }]);
  });
});

describe('planNights: moving nights along the road', () => {
  it('splits the live-check trip into three days of about 350 km, keeping Freiburg where it fits', () => {
    const plan = planNights({ legKm: LEG_KM, nights: [1, 2, 3], kmPerDay: 350 });
    expect(plan?.changed).toBe(true);
    expect(plan?.nights).toEqual([{ atKm: 351 }, { stop: 1 }, { stop: 3 }]);
  });
  it('changes nothing when every day is within the limit', () => {
    expect(planNights({ legKm: [300, 300], nights: [1, 2], kmPerDay: 350 })?.changed).toBe(false);
  });
  it('cannot help when the whole road is longer than the days allow (then the day is flagged)', () => {
    expect(planNights({ legKm: [1200], nights: [1, 1], kmPerDay: 350 })?.changed).toBe(false);
  });
  it('keeps the days at the destination as they are when the drive days can carry it', () => {
    const plan = planNights({ legKm: LEG_KM, nights: [1, 2, 3, 3, 3], kmPerDay: 350 });
    expect(plan?.nights.slice(2)).toEqual([{ stop: 3 }, { stop: 3 }, { stop: 3 }]);
  });
});

describe('pointAtKm', () => {
  it('finds the point of the road at a kilometre', () => {
    const road = fixtureRoad([AMS, FRE, LUG, COM], LEG_KM);
    const p = pointAtKm(road.points, original, LEG_KM, 343.5);
    expect(Math.abs(roadKm(p) - 343.5)).toBeLessThan(5);
  });
});

describe('rebalanceTrip: the live-check trip, Amsterdam → Lake Como in 3 days at 350 km a day', () => {
  it('moves the first night to a town on the road: no day over 420 km, no 35 km day', async () => {
    const out = await rebalanceTrip({ stops: [AMS, FRE, LUG, COM], overnights: ['Freiburg im Breisgau', 'Lugano', 'Como'], road: fixtureRoad([AMS, FRE, LUG, COM], LEG_KM), kmPerDay: 350, townNear, reroute });
    expect(out.moved).toBe(true);
    expect(out.longDays).toEqual([]);
    expect(out.overnights[1]).toBe('Freiburg im Breisgau');
    expect(out.overnights[2]).toBe('Como');
    expect(out.stops.map((s) => s.location)).toEqual(['Amsterdam', out.overnights[0], 'Freiburg im Breisgau', 'Lugano', 'Como']);
    const kms = out.road.legs.map((l) => l.km);
    const days = [kms[0], kms[1], kms[2] + kms[3]];
    for (const km of days) {
      expect(km).toBeLessThanOrEqual(420);
      expect(km).toBeGreaterThan(250);
    }
  });

  it('flags the long day when no town is found there, and keeps the plan', async () => {
    const out = await rebalanceTrip({ stops: [AMS, FRE, LUG, COM], overnights: ['Freiburg im Breisgau', 'Lugano', 'Como'], road: fixtureRoad([AMS, FRE, LUG, COM], LEG_KM), kmPerDay: 350, townNear: async () => null, reroute });
    expect(out.moved).toBe(false);
    expect(out.overnights).toEqual(['Freiburg im Breisgau', 'Lugano', 'Como']);
    expect(out.longDays).toEqual([{ day: 1, km: 687 }]);
  });

  it('flags without moving when the road cannot be split within the limit', async () => {
    const out = await rebalanceTrip({ stops: [AMS, COM], overnights: ['Como', 'Como'], road: fixtureRoad([AMS, COM], [1052]), kmPerDay: 350, townNear, reroute });
    expect(out.moved).toBe(false);
    expect(out.longDays).toEqual([{ day: 1, km: 1052 }]);
  });

  it('leaves a trip within the limit alone, without asking for towns or a new road', async () => {
    townNear.mockClear();
    reroute.mockClear();
    const out = await rebalanceTrip({ stops: [AMS, FRE], overnights: ['Freiburg im Breisgau', 'Freiburg im Breisgau', 'Freiburg im Breisgau'], road: fixtureRoad([AMS, FRE], [687]), kmPerDay: 350, townNear, reroute });
    // 687 km in 3 days: two days of about 343 km.
    expect(out.moved).toBe(true);
    townNear.mockClear();
    reroute.mockClear();
    const fine = await rebalanceTrip({ stops: [FRE, LUG, COM], overnights: ['Lugano', 'Como'], road: fixtureRoad([FRE, LUG, COM], [330, 35]), kmPerDay: 350, townNear, reroute });
    expect(fine.moved).toBe(false);
    expect(fine.longDays).toEqual([]);
    expect(townNear).not.toHaveBeenCalled();
    expect(reroute).not.toHaveBeenCalled();
  });
});
