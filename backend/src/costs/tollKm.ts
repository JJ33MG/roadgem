// Tolls per leg from the road itself (31 Dec: Split → Dubrovnik showed €14 while only the A1 to Karamatići is tolled,
// €7.30; Strasbourg → Colmar €5 on a free motorway). A flat average over all kilometres of a country is right on a
// motorway trip and wrong on every other one. For every trip that pays tolls the road without tolls is already asked
// (the "skip the tolls" switch), so no new call: where both roads are the same, nothing is paid; the kilometres where
// they differ, less those on ordinary numbered roads, count at the price per tolled kilometre.
import { decodePolyline, kmBetween, type LatLng, type RoadLeg } from '../utils/routeGems';
import { TABLES } from './tables';

type Road = { encoded: string; legs: RoadLeg[]; ordinary?: [number, number][][] };

/** Closer than this the two roads are the same one: Google draws a shared road with the same points, and an old main
 * road beside its motorway lies further off. */
const SAME_KM = 0.1;
const STEP_KM = 0.25;
const CELL_KM = 2;

/** Pieces of the road of about 250 m: where each lies (km from the start) and whether the other road drives it too. */
function pieces(line: LatLng[], other: LatLng[]): { at: number; km: number; shared: boolean }[] {
  const k = 111.32 * Math.cos((line[0].lat * Math.PI) / 180);
  const xy = (p: LatLng): [number, number] => [p.lng * k, p.lat * 110.57];
  const o = other.map(xy);
  // The other road's segments per map cell, so each piece looks only around itself.
  const grid = new Map<string, number[]>();
  const cell = (n: number) => Math.floor(n / CELL_KM);
  for (let i = 1; i < o.length; i++) {
    const [a, b] = [o[i - 1], o[i]];
    for (let cx = cell(Math.min(a[0], b[0]) - SAME_KM); cx <= cell(Math.max(a[0], b[0]) + SAME_KM); cx++)
      for (let cy = cell(Math.min(a[1], b[1]) - SAME_KM); cy <= cell(Math.max(a[1], b[1]) + SAME_KM); cy++) {
        const key = `${cx}:${cy}`;
        const list = grid.get(key);
        if (list) list.push(i); else grid.set(key, [i]);
      }
  }
  const near = (x: number, y: number) => (grid.get(`${cell(x)}:${cell(y)}`) ?? []).some((i) => {
    const [a, b] = [o[i - 1], o[i]];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))) : 0;
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= SAME_KM;
  });
  const out: { at: number; km: number; shared: boolean }[] = [];
  let at = 0;
  for (let i = 1; i < line.length; i++) {
    const km = kmBetween(line[i - 1], line[i]);
    const [a, b] = [xy(line[i - 1]), xy(line[i])];
    const n = Math.max(1, Math.ceil(km / STEP_KM));
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n;
      out.push({ at: at + km * f, km: km / n, shared: near(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f) });
    }
    at += km;
  }
  return out;
}

/** The legs with each country's toll filled in (the car's; costs.ts applies the vehicle), in countries that charge per
 * kilometre. Unchanged when the toll-free road is not known: the average per km then stays. */
export function withTolls(road: Road, free: Pick<Road, 'encoded' | 'legs'> | null): RoadLeg[] {
  const total = road.legs.reduce((n, l) => n + l.km, 0);
  if (!road.encoded || !free?.encoded || !free.legs.length || !total) return road.legs;
  const line = decodePolyline(road.encoded);
  const other = decodePolyline(free.encoded);
  if (line.length < 2 || other.length < 2) return road.legs;
  const all = pieces(line, other);
  const length = all.reduce((n, p) => n + p.km, 0) || 1;
  let start = 0;
  return road.legs.map((leg, i) => {
    const from = start;
    start += leg.km;
    if (!leg.countries.some((c) => TABLES.tollPerTollKm[c.code])) return leg;
    // The line's own length differs a little from the driven kilometres.
    const mine = all.map((p) => ({ at: (p.at / length) * total - from, km: (p.km / length) * total, shared: p.shared })).filter((p) => p.at >= 0 && p.at < leg.km);
    const paid = mine.filter((p) => !p.shared && !(road.ordinary?.[i] ?? []).some(([a, b]) => p.at >= a && p.at < b));
    let entered = 0;
    return {
      ...leg,
      countries: leg.countries.map((c) => {
        const [a, b] = [entered, entered + c.km];
        entered = b;
        const rate = TABLES.tollPerTollKm[c.code];
        if (!rate) return c;
        const km = paid.filter((p) => p.at >= a && p.at < b).reduce((n, p) => n + p.km, 0);
        return { ...c, toll: Math.round(km * rate * 100) / 100 };
      }),
    };
  });
}
