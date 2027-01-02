// The day texts against the real road (25 Dec, found on real trips). The text was written knowing only "from A to B":
// Sibiu → Curtea de Argeș described the Transfăgărășan while the route goes through the Olt valley, Glasgow → Portree
// had the same day twice, "about 60 km a day" stood next to one drive of 129 km. Now the writer gets the routed road
// (kilometres, hours, road numbers) and what the other days already do; a day that still leaves the road, repeats a day or
// gives a wrong distance is written once more.
import type { PlannedDay } from './dayByDay';
import { abroadProblems, routeCountries, staysOnRoute } from './borders';
import { nightIndexes } from './dayGems';
import { decodePolyline, kmBetween, nearLine, type LatLng, type RoadLeg } from './routeGems';
import { NAMED_ROAD, sameRoad } from './roadNumbers';
import { allowedText, brokenRules, withoutBroken } from './placeRules';
import { closedRoadsBetween, roadsIn } from './seasonalRoads';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(',')[0].trim();

/** As fold, for a whole text (commas kept). */
const fold2 = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export { roadsFromSteps } from './roadNumbers';

// ---- What a day drives ----

export type DayRoad = { km: number; hours: number; roads: string[]; line: LatLng[]; /** Ferries the routed road takes that day (none: left out). */ ferries?: number };
type PlanStop = { location: string; latitude?: number; longitude?: number };

/** The part of the road between two shares of its length (0-1); by length, so a round trip's way back is its own part. */
function part(line: LatLng[], from: number, to: number): LatLng[] {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + kmBetween(line[i - 1], line[i]));
  const total = at[at.length - 1] || 1;
  const first = Math.max(0, at.findIndex((d) => d / total > from + 1e-6) - 1);
  const end = at.findIndex((d) => d / total >= to - 1e-6);
  return line.slice(first, (end < 0 ? line.length - 1 : end) + 1);
}

/** The routed road of one day; null on a day that stays, or when the road is not known. */
export function dayRoad(planner: { route?: unknown; legs?: unknown; overnights?: unknown }, stops: PlanStop[], days: number, day: number): DayRoad | null {
  const legs = Array.isArray(planner.legs) ? (planner.legs as RoadLeg[]) : [];
  if (!legs.length || legs.length !== stops.length - 1) return null;
  const nights = nightIndexes(stops, Array.isArray(planner.overnights) ? (planner.overnights as string[]) : [], days);
  const from = day === 1 ? 0 : nights[day - 2];
  const to = nights[day - 1];
  if (!(to > from)) return null;
  const sum = (list: RoadLeg[]) => list.reduce((n, l) => n + (Number(l.km) || 0), 0);
  const driven = legs.slice(from, to);
  const total = sum(legs) || 1;
  const ferries = driven.reduce((n, l) => n + (Number(l.ferries) || 0), 0);
  const line = typeof planner.route === 'string' && planner.route ? decodePolyline(planner.route) : [];
  return {
    km: sum(driven),
    hours: Math.round(driven.reduce((n, l) => n + (Number(l.hours) || 0), 0) * 10) / 10,
    roads: [...new Set(driven.flatMap((l) => l.roads ?? []))],
    line: line.length > 1 ? part(line, sum(legs.slice(0, from)) / total, sum(legs.slice(0, to)) / total) : [],
    ...(ferries ? { ferries } : {}),
  };
}

// ---- Distances in the text ----

const DISTANCE = /(\d{1,3}(?:[.,\s]\d{3})+|\d+)(?:[.,]\d)?\s*-?\s*(km|kilomet\p{L}+|chilometr\p{L}+|kilómetr\p{L}+|miles?|mi)(?![\p{L}])/giu;
/** Shorter distances are a walk or a trip from the town, which the route does not know. */
const MIN_CHECKED_KM = 40;

/** The first distance of 40 km or more in a text that matches none of the known kilometres (within 10%). */
export function wrongDistance(text: string, known: number[]): string | null {
  for (const m of text.matchAll(DISTANCE)) {
    const n = Number(m[1].replace(/[.,\s]/g, '')) * (/^mi/i.test(m[2]) ? 1.609 : 1);
    if (n >= MIN_CHECKED_KM && !known.some((k) => Math.abs(k - n) <= Math.max(k * 0.1, 5))) return m[0].trim();
  }
  return null;
}

/** The text without the sentences that give a wrong distance. */
const withoutWrong = (text: string, known: number[]) =>
  wrongDistance(text, known) ? text.split(/(?<=[.!?])\s+/).filter((s) => !wrongDistance(s, known)).join(' ') : text;

const SLOTS = ['morning', 'afternoon', 'evening'] as const;

/** A day whose descriptions and notes carry no wrong distance (what a second attempt still gets wrong is left out). */
export function dropWrongDistances(day: PlannedDay, known: number[]): PlannedDay {
  const out = { ...day };
  for (const k of SLOTS) {
    const s = day[k];
    if (s) out[k] = { ...s, description: withoutWrong(s.description ?? '', known), notes: withoutWrong(s.notes ?? '', known) };
  }
  return out;
}

/** A day without anything a place forbids (what a second attempt still gets wrong is left out, 31 Dec). */
export function dropForbidden(day: PlannedDay): PlannedDay {
  const out = { ...day };
  for (const k of SLOTS) if (day[k]) out[k] = withoutBroken(day[k]!);
  return out;
}

// ---- The order along the road ----

/** Going back less than this is a detour in a town, not the wrong way. */
const BACK_KM = 15;
/** Farther than this behind the start or beyond the end is another direction, not the edge of the town. */
const OUTSIDE_KM = 5;

/** Where a place lies along the road: the closest kilometre, the first and last that pass about as close, and how far off. */
function along(line: LatLng[], p: LatLng): { first: number; last: number; at: number; off: number; total: number } {
  let km = 0;
  const at = line.map((q, i) => { if (i) km += kmBetween(line[i - 1], q); return { km, off: kmBetween(q, p) }; });
  const off = Math.min(...at.map((x) => x.off));
  // A road that comes back (a loop) passes a place twice: both count.
  const near = at.filter((x) => x.off <= off + 1);
  return { first: near[0].km, last: near[near.length - 1].km, at: at.find((x) => x.off === off)!.km, off, total: km };
}

/** Stops against the direction of the drive (31 Dec: "drive south from Plitvice, stopping at Rastoke", which lies north of
 *  it): behind the start, beyond the end before the evening, or in the wrong order. */
export function againstTheWay(d: PlannedDay, line: LatLng[]): string[] {
  if (line.length < 2) return [];
  const daytime = fold2(SLOTS.slice(0, 2).map((k) => (d[k] ? `${d[k]!.activity}. ${d[k]!.location}. ${d[k]!.description}` : '')).join(' '));
  const base = fold(d.overnight);
  const seen = (d.places ?? [])
    .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
    .map((p) => ({ name: p.name, said: daytime.indexOf(fold(p.name)), ...along(line, { lat: p.latitude, lng: p.longitude }) }))
    .filter((p) => p.said >= 0 && !(base && fold(p.name).includes(base)))
    .sort((a, b) => a.said - b.said);
  const out: string[] = [];
  const outside = seen.filter((p) => p.off > OUTSIDE_KM && (p.at <= 0.5 || p.at >= p.total - 0.5));
  if (outside.length) out.push(`${outside.map((p) => p.name).join(', ')} is not between the start and the end of this day's drive but behind the start or beyond the end`);
  // The towns at both ends are named anywhere in a text ("leave Zagreb for Split").
  const onWay = seen.filter((p) => !outside.includes(p) && p.last > OUTSIDE_KM && p.first < p.total - OUTSIDE_KM);
  for (let i = 1; i < onWay.length; i++) {
    const before = onWay.slice(0, i).find((p) => p.first - onWay[i].last > BACK_KM);
    if (before) {
      out.push(`wrong order: the drive reaches ${onWay[i].name} before ${before.name}, so visit them in that order`);
      break;
    }
  }
  return out;
}

// ---- What is wrong with a written day ----

/** Farther from the day's road than this is another road, not a short stop on the way. */
const OFF_ROAD_KM = 10;
/** The gist of a slot, for the other days' prompt. */
export const gist = (d: PlannedDay): string[] =>
  [d.morning, d.afternoon].flatMap((s) => (s?.activity ? [s.location ? `${s.activity} (${s.location.split(',')[0]})` : s.activity] : []));

/** A ferry in our six languages; with its umlaut, because "Fahre nach Split" means drive. */
const FERRY = /\b(ferry|ferries|veer(?:boot|pont|dienst)\p{L}*|(?:auto)?fähren?|traversier|transbordador|traghetto|traghetti)(?!\p{L})/iu;

/** Why a day should be written again, in the words the writer gets; empty when it is fine. */
export function dayProblems(d: PlannedDay, o: { road: DayRoad | null; earlier: PlannedDay[]; base: string; /** The countries the whole trip passes (borders.ts). */ countries?: Set<string> }): string[] {
  const out: string[] = [];
  const slots = SLOTS.flatMap((k) => (d[k] ? [d[k]!] : []));
  if (o.road) {
    const text = slots.map((s) => `${s.activity}. ${s.location}. ${s.description} ${s.notes}`).join(' ');
    if (o.road.roads.length) {
      const driven = new Set(o.road.roads.map(sameRoad));
      const other = [...new Set([...text.matchAll(NAMED_ROAD)].map((m) => m[0]))].filter((c) => !driven.has(sameRoad(c)));
      if (other.length) out.push(`${other.join(', ')} is not on the route, which drives ${o.road.roads.join(', ')}`);
    }
    if (o.road.line.length > 1) {
      const seen = (d.places ?? []).filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
      const off = seen.filter((p) => !nearLine([{ lat: p.latitude, lng: p.longitude }], o.road!.line, OFF_ROAD_KM).length);
      if (off.length) out.push(`${off.map((p) => p.name).join(', ')} is not on the way: more than ${OFF_ROAD_KM} km from the route`);
      const wrongWay = againstTheWay({ ...d, overnight: o.base, places: seen.filter((p) => !off.includes(p)) }, o.road.line);
      out.push(...wrongWay);
    }
    if (!o.road.ferries && FERRY.test(text.normalize('NFC'))) out.push('the drive of this day takes no ferry: leave the ferry out');
    const wrong = wrongDistance(text, [o.road.km]);
    if (wrong) out.push(`"${wrong}" is wrong: the route is ${o.road.km} km`);
    if (o.countries) out.push(...abroadProblems(d, o.countries));
  }
  out.push(...brokenRules(slots));
  // The evening is dinner in the same town every night, and the town itself is no sight.
  const town = fold(o.base);
  const seen = new Set(o.earlier.flatMap((e) => [e.morning, e.afternoon]).flatMap((s) => (s ? [fold(s.activity), fold(s.location ?? '')] : [])).filter((x) => x && x !== town));
  const again = [d.morning, d.afternoon].filter((s) => s && (seen.has(fold(s.activity)) || seen.has(fold(s.location ?? '')))).map((s) => s!.activity);
  if (again.length) out.push(`another day already has this: ${again.join('; ')}`);
  return out;
}

/** The days to write, grouped: consecutive days that end in the same town are written after each other (each knows the ones before). */
export function stayChains(todo: number[], overnights: string[]): number[][] {
  const out: number[][] = [];
  for (const d of [...todo].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    const prev = last?.[last.length - 1];
    const town = fold(overnights[d - 1] ?? '');
    if (prev !== undefined && town && fold(overnights[prev - 1] ?? '') === town) last.push(d);
    else out.push([d]);
  }
  return out;
}

// ---- The route's own texts (highlights, tips, stop descriptions) ----

const NEAR_PASS_KM = 1.5;

/** Those texts are written before the road is known: a mountain road the route does not take and distances that do not
 * match the page are left out. A tip about a pass that is closed on these dates stays (it warns). */
export function tidyPlan<T extends { stops: { description?: unknown; [k: string]: unknown }[]; highlights?: string[]; tips?: string[] }>(plan: T, o: { points: LatLng[]; legKm: number[]; dayKm?: number[]; legs?: RoadLeg[]; startDate?: string; endDate?: string }): T {
  plan = {
    ...plan,
    stops: plan.stops.map((s) => (Array.isArray(s.activities) ? { ...s, activities: s.activities.filter((a) => allowedText(String(a), String(s.location ?? ''))) } : s)),
    highlights: (plan.highlights ?? []).filter((h) => allowedText(h)),
    tips: (plan.tips ?? []).filter((t) => allowedText(t)),
  };
  if (!o.legKm.length) return plan;
  const known = [...o.legKm, ...(o.dayKm ?? []), o.legKm.reduce((n, k) => n + k, 0)];
  const countries = routeCountries(o.points, o.legs ?? []);
  const closed = new Set(closedRoadsBetween(o.startDate, o.endDate).map((r) => r.id));
  const notTaken = (text: string) =>
    o.points.length > 1 ? roadsIn(text).filter((r) => r.at && !nearLine([r.at], o.points, NEAR_PASS_KM).length) : [];
  return {
    ...plan,
    stops: plan.stops.map((s) => (typeof s.description === 'string' ? { ...s, description: withoutWrong(s.description, known) } : s)),
    highlights: (plan.highlights ?? []).filter((h) => !wrongDistance(h, known) && !notTaken(h).length && staysOnRoute(h, countries)),
    tips: (plan.tips ?? []).filter((t) => !wrongDistance(t, known) && !notTaken(t).some((r) => !closed.has(r.id)) && staysOnRoute(t, countries)),
  };
}
