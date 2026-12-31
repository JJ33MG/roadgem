// The daily distance limit, checked on the real road (live check 22 Dec: Amsterdam → Lake Como, 3 days at 350 km a
// day, gave day 1 Amsterdam → Freiburg 687 km and day 3 Lugano → Como 35 km; the prompt says "never more than 420 km"
// but nothing checked the routed kilometres). After routing, a day longer than the limit is fixed by moving the
// nights along the road when a better split exists: to a stop of the plan near the right kilometre, or to a town
// found on the road there. A day that cannot be fixed is flagged (`longDays`).
import { nightIndexes } from './dayGems';
import { searchNearby, type GPlace } from './google';
import { kmBetween, type LatLng, type RoadLine } from './routeGems';

/** The longest a day may drive: 20% over the traveller's daily distance (as the planner prompt says). */
export const maxDayKm = (kmPerDay: number) => Math.round(kmPerDay * 1.2);

/** Kilometres per stop from the start, from the road's legs. */
const cumulative = (legKm: number[]) => legKm.reduce<number[]>((acc, km) => [...acc, acc[acc.length - 1] + km], [0]);

/** Kilometres driven on each day: from last night's stop (the start on day 1) to tonight's. */
export function dayKms(legKm: number[], nights: number[]): number[] {
  const cum = cumulative(legKm);
  return nights.map((n, i) => {
    const from = i === 0 ? 0 : nights[i - 1];
    return n > from ? Math.round(cum[n] - cum[from]) : 0;
  });
}

export type LongDay = { day: number; km: number };

/** The days that drive more than the limit. */
export function longDays(legKm: number[], nights: number[], kmPerDay: number): LongDay[] {
  const max = maxDayKm(kmPerDay);
  return dayKms(legKm, nights).map((km, i) => ({ day: i + 1, km })).filter((d) => d.km > max);
}

/** Where a night goes: a stop of the plan, or a new town at this kilometre of the road. */
export type NightPlan = { stop: number } | { atKm: number };

/**
 * New nights so that no day drives more than the limit, when the road allows it: the smallest run of days around a
 * long day is split evenly (a night moves along the road), each new night on a stop of the plan when one lies near
 * the right kilometre. Null when the nights cannot be read in road order; `changed` false when nothing needs to move
 * or no split keeps every day under the limit. A `fixed` night (one the traveller chose, viaStops.ts) never moves.
 */
export function planNights(o: { legKm: number[]; nights: number[]; kmPerDay: number; fixed?: boolean[] }): { nights: NightPlan[]; changed: boolean } | null {
  const { legKm, nights, kmPerDay } = o;
  const cum = cumulative(legKm);
  const D = nights.length;
  if (!D || nights.some((n, i) => n < 0 || n >= cum.length || (i > 0 && n < nights[i - 1]))) return null;
  const max = maxDayKm(kmPerDay);
  const pos = [0, ...nights.map((n) => cum[n])];
  const moved = new Set<number>();
  const km = (d: number) => pos[d] - pos[d - 1];
  for (let guard = 0; guard < D; guard++) {
    const d = Array.from({ length: D }, (_, i) => i + 1).find((x) => km(x) > max);
    if (!d) break;
    let best: { a: number; b: number; rest: number } | null = null;
    for (let L = 2; L <= D && !best; L++) {
      for (let a = Math.max(1, d - L + 1); a <= Math.min(d, D - L + 1); a++) {
        const b = a + L - 1;
        if ((pos[b] - pos[a - 1]) / L > max) continue;
        if (o.fixed?.slice(a - 1, b - 1).some(Boolean)) continue;
        // Among runs of the same length, the one that takes the fewest rest days away.
        const rest = Array.from({ length: L }, (_, i) => a + i).filter((x) => km(x) < 15).length;
        if (!best || rest < best.rest) best = { a, b, rest };
      }
    }
    if (!best) return { nights: nights.map((stop) => ({ stop })), changed: false };
    const { a, b } = best;
    const span = pos[b] - pos[a - 1];
    for (let k = 1; k < b - a + 1; k++) {
      pos[a - 1 + k] = pos[a - 1] + (span * k) / (b - a + 1);
      moved.add(a - 1 + k);
    }
  }
  if (!moved.size) return { nights: nights.map((stop) => ({ stop })), changed: false };
  // Each moved night: on a stop of the plan within reach of its kilometre (when the days stay under the limit), or a new town.
  const reach = Math.max(30, kmPerDay * 0.15);
  const out: NightPlan[] = [];
  for (let d = 1; d <= D; d++) {
    if (!moved.has(d)) {
      out.push({ stop: nights[d - 1] });
      continue;
    }
    const target = pos[d];
    const near = cum
      .map((c, j) => ({ j, off: Math.abs(c - target) }))
      .filter(({ j, off }) => off <= reach && cum[j] > pos[d - 1] && cum[j] < pos[d + 1] && cum[j] - pos[d - 1] <= max && pos[d + 1] - cum[j] <= max)
      .sort((x, y) => x.off - y.off)[0];
    if (near) {
      pos[d] = cum[near.j];
      out.push({ stop: near.j });
    } else {
      out.push({ atKm: Math.round(target) });
    }
  }
  return { nights: out, changed: true };
}

const nearestIndex = (line: LatLng[], p: LatLng) => line.reduce((best, q, i) => (kmBetween(q, p) < kmBetween(line[best], p) ? i : best), 0);

/** The point of the road at `km` from the start (the road's line between the two stops of that leg, by distance). */
export function pointAtKm(line: LatLng[], stops: LatLng[], legKm: number[], km: number): LatLng {
  const cum = cumulative(legKm);
  const leg = Math.max(0, Math.min(legKm.length - 1, cum.findIndex((c, i) => i > 0 && km <= c) - 1));
  const f = legKm[leg] > 0 ? Math.max(0, Math.min(1, (km - cum[leg]) / legKm[leg])) : 0;
  const [i, j] = line.length > 1 ? [nearestIndex(line, stops[leg]), nearestIndex(line, stops[leg + 1])] : [0, 0];
  const part = i < j ? line.slice(i, j + 1) : [stops[leg], stops[leg + 1]];
  const steps = part.slice(1).map((p, k) => kmBetween(part[k], p));
  const goal = steps.reduce((n, s) => n + s, 0) * f;
  let walked = 0;
  for (let k = 0; k < steps.length; k++) {
    if (walked + steps[k] >= goal) {
      const t = steps[k] ? (goal - walked) / steps[k] : 0;
      return { lat: part[k].lat + (part[k + 1].lat - part[k].lat) * t, lng: part[k].lng + (part[k + 1].lng - part[k].lng) * t };
    }
    walked += steps[k];
  }
  return part[part.length - 1];
}

export type Town = { name: string; lat: number; lng: number };

/** The town at a point of the road (Google: the most popular locality within 15 km, else the town of a place to stay). */
export async function googleTownNear(p: LatLng): Promise<Town | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return null;
  const pick = (list: GPlace[], name: (g: GPlace) => string) => {
    const g = list.filter((x) => name(x)).sort((x, y) => kmBetween(p, x) - kmBetween(p, y))[0];
    return g ? { name: name(g), lat: g.lat, lng: g.lng } : null;
  };
  const towns = await searchNearby(p, 15_000, ['locality'], key).catch(() => [] as GPlace[]);
  const town = pick(towns.slice(0, 5), (g) => g.name.trim());
  if (town) return town;
  // A hotel's short address ends in its town ("Kaiserstraße 1, Karlsruhe").
  const stays = await searchNearby(p, 15_000, ['lodging'], key).catch(() => [] as GPlace[]);
  return pick(stays, (g) => (g.address.split(',').pop() ?? '').replace(/\d{4,}/g, '').trim());
}

type PlanStop = { location: string; latitude: number; longitude: number; [k: string]: unknown };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(',')[0].trim();

/**
 * Checks the routed days against the limit and moves nights where a better split exists. New towns join the plan as
 * stops (text left empty: the day texts are written afterwards for the new nights). The road is asked again for the
 * new stops; the new plan is kept only when its longest day is shorter. `longDays` lists what is still over.
 */
export async function rebalanceTrip<S extends PlanStop>(o: {
  stops: S[];
  overnights: string[];
  road: RoadLine;
  kmPerDay: number;
  townNear: (p: LatLng) => Promise<Town | null>;
  reroute: (stops: S[]) => Promise<RoadLine>;
  /** Per night: chosen by the traveller, so it stays. */
  fixed?: boolean[];
}): Promise<{ stops: S[]; overnights: string[]; road: RoadLine; longDays: LongDay[]; moved: boolean }> {
  const D = o.overnights.length;
  const legKm = o.road.legs.map((l) => l.km);
  const keep = (longs: LongDay[]) => ({ stops: o.stops, overnights: o.overnights, road: o.road, longDays: longs, moved: false });
  if (!D || legKm.length !== o.stops.length - 1) return keep([]);
  const nights = nightIndexes(o.stops, o.overnights, D);
  const before = longDays(legKm, nights, o.kmPerDay);
  if (!before.length) return keep([]);
  const plan = planNights({ legKm, nights, kmPerDay: o.kmPerDay, fixed: o.fixed });
  if (!plan?.changed) return keep(before);
  const at = o.stops.map((s) => ({ lat: Number(s.latitude), lng: Number(s.longitude) }));
  const cum = cumulative(legKm);
  // The new towns, in road order.
  const added: { km: number; stop: S }[] = [];
  for (const n of plan.nights) {
    if (!('atKm' in n)) continue;
    const town = await o.townNear(pointAtKm(o.road.points, at, legKm, n.atKm)).catch(() => null);
    if (!town || o.stops.some((s) => fold(s.location) === fold(town.name)) || added.some((x) => fold(x.stop.location) === fold(town.name))) return keep(before);
    const stop = { location: town.name, latitude: town.lat, longitude: town.lng, reason: '', description: '', activities: [], bestTimeOfDay: '', estimatedDuration: '1 night', localSpecialties: [], transit: null, overnightOnRoad: true } as unknown as S;
    added.push({ km: n.atKm, stop });
  }
  const stops: S[] = [];
  const index = new Map<number, number>();
  o.stops.forEach((s, i) => {
    // A new town goes between the two stops of the leg its kilometre lies on.
    if (i > 0) for (const x of added) if (x.km > cum[i - 1] && x.km < cum[i]) stops.push(x.stop);
    index.set(i, stops.length);
    stops.push(s);
  });
  let a = 0;
  const overnights = plan.nights.map((n) => ('stop' in n ? stops[index.get(n.stop)!].location : added[a++].stop.location));
  const road = await o.reroute(stops).catch(() => null);
  if (!road || road.legs.length !== stops.length - 1) return keep(before);
  const after = longDays(road.legs.map((l) => l.km), nightIndexes(stops, overnights, D), o.kmPerDay);
  const longestBefore = Math.max(...dayKms(legKm, nights));
  const longestAfter = Math.max(...dayKms(road.legs.map((l) => l.km), nightIndexes(stops, overnights, D)));
  if (longestAfter >= longestBefore) return keep(before);
  return { stops, overnights, road, longDays: after, moved: true };
}
