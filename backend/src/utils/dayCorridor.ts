// Each day's text follows the routed road (live check 22 Dec, trip Munich → Como: the road went Innsbruck →
// Arlberg → Rhine valley → Switzerland → Como, with a Swiss vignette and a gem at Saxer Lücke, but day 2 said
// "Depart Innsbruck via Brenner Pass" and "Lake Garda viewpoint at Riva del Garda"). The day texts are written
// after the road is known, so each day's prompt is given that day's corridor (countries in driving order, towns
// and passes along it), and the written day is checked against the road: a pass it does not cross or a place more than
// OFF_ROAD_KM from it is reported, and the day is written again once.
import { foldName } from './gemFilter';
import { kmBetween, nearLine, samplePoints, type LatLng, type RoadLeg } from './routeGems';
import { SEASONAL_ROADS } from './seasonalRoads';
import type { PlannedDay } from './dayByDay';

/** A pass, road tunnel or car train across a range: a driver's text names one only when the road takes it. */
export interface Crossing {
  name: string;
  /** Folded names (see foldName) that mean this crossing in plan text. */
  aliases: (string | RegExp)[];
  /** Points on the crossing (the summit, the tunnel); the road takes it when it passes within CROSSES_KM of one. */
  at: LatLng[];
}

// MAINTAINED BY HAND: the main crossings of the Alps and their neighbours. A name that is also a town keeps only
// the words that mean the pass ("Brenner" is both: the village sits on the pass, so either is fine).
const CROSSINGS: Crossing[] = [
  { name: 'Brenner Pass', aliases: ['brenner', 'brennero', 'brennerpass', 'brennerautobahn', 'brenner motorway'], at: [{ lat: 47.0025, lng: 11.5072 }] },
  { name: 'Arlberg', aliases: ['arlberg', 'arlbergpass', 'arlbergtunnel'], at: [{ lat: 47.1295, lng: 10.2115 }, { lat: 47.137, lng: 10.235 }] },
  { name: 'San Bernardino Pass', aliases: ['san bernardino', 'sanbernardino', 'st. bernardino', 'san bernardino pass', 'san bernardino tunnel'], at: [{ lat: 46.4957, lng: 9.1707 }, { lat: 46.47, lng: 9.18 }] },
  { name: 'Gotthard', aliases: ['gotthard', 'gottardo', 'gotthardpass', 'gotthard tunnel'], at: [{ lat: 46.5592, lng: 8.5614 }, { lat: 46.6, lng: 8.6 }] },
  { name: 'Simplon Pass', aliases: ['simplon', 'sempione', 'simplonpass'], at: [{ lat: 46.2508, lng: 8.0317 }] },
  { name: 'Great St Bernard', aliases: ['great st bernard', 'great st. bernard', 'great saint bernard', 'grand-saint-bernard', 'grand saint bernard', 'grand st-bernard', 'gran san bernardo'], at: [{ lat: 45.8689, lng: 7.1706 }, { lat: 45.85, lng: 7.18 }] },
  { name: 'Mont Blanc Tunnel', aliases: ['mont blanc tunnel', 'tunnel du mont-blanc', 'tunnel du mont blanc', 'traforo del monte bianco'], at: [{ lat: 45.8436, lng: 6.9195 }] },
  { name: 'Fréjus Tunnel', aliases: ['frejus'], at: [{ lat: 45.13, lng: 6.69 }] },
  { name: 'Mont Cenis', aliases: ['mont cenis', 'mont-cenis', 'moncenisio'], at: [{ lat: 45.26, lng: 6.9 }] },
  { name: 'Reschen Pass', aliases: ['reschen', 'reschenpass', 'passo di resia', 'resia pass'], at: [{ lat: 46.833, lng: 10.513 }] },
  { name: 'Fern Pass', aliases: ['fernpass', 'fern pass'], at: [{ lat: 47.361, lng: 10.835 }] },
  { name: 'Splügen Pass', aliases: ['splugen pass', 'splugenpass', 'passo dello spluga', 'spluga pass'], at: [{ lat: 46.505, lng: 9.331 }] },
  { name: 'Maloja Pass', aliases: ['maloja pass', 'malojapass', 'passo del maloja'], at: [{ lat: 46.402, lng: 9.695 }] },
  { name: 'Julier Pass', aliases: ['julier', 'julierpass', 'passo del giulia'], at: [{ lat: 46.472, lng: 9.728 }] },
  { name: 'Bernina Pass', aliases: ['bernina pass', 'berninapass', 'passo del bernina'], at: [{ lat: 46.41, lng: 10.022 }] },
  { name: 'Lötschberg car train', aliases: ['lotschberg', 'loetschberg'], at: [{ lat: 46.43, lng: 7.68 }] },
  { name: 'Tauern Tunnel', aliases: ['tauern tunnel', 'tauerntunnel', 'tauernautobahn', 'tauern motorway'], at: [{ lat: 47.152, lng: 13.42 }] },
  { name: 'Felbertauern Tunnel', aliases: ['felbertauern'], at: [{ lat: 47.13, lng: 12.5 }] },
  { name: 'Katschberg', aliases: ['katschberg'], at: [{ lat: 47.06, lng: 13.62 }] },
  { name: 'Karawanken Tunnel', aliases: ['karawanken', 'karavanke'], at: [{ lat: 46.49, lng: 14.03 }] },
  { name: 'Montgenèvre Pass', aliases: ['montgenevre'], at: [{ lat: 44.932, lng: 6.722 }] },
  { name: 'Col de Tende', aliases: ['col de tende', 'colle di tenda', 'tende tunnel'], at: [{ lat: 44.153, lng: 7.563 }] },
  // The seasonal passes already kept by hand (seasonalRoads.ts), where they have a point.
  ...SEASONAL_ROADS.filter((r) => r.at || r.summits?.length).map((r) => ({ name: r.name, aliases: r.aliases, at: [...(r.at ? [r.at] : []), ...(r.summits ?? [])] })),
];

/** The road takes a crossing when it passes this close (km) to one of its points. */
const CROSSES_KM = 3;
/** A pass named in the text must be this close (km) to the day's road: a pass is driven over, not seen from afar
 * (the Brenner is 29 km from Innsbruck, where the Munich → Como day 2 starts, yet that road never goes over it). */
export const CROSSING_OFF_KM = 10;
/** A place this far (km) from the day's road is not on it: the text is written again. */
export const OFF_ROAD_KM = 25;
/** On a day spent in one town, places up to this far (km) are a fair day out. */
export const STAY_DAY_KM = 60;

const fold = (s: string) => foldName(s).replace(/[‐-―]/g, '-').replace(/[‘’`]/g, "'");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const says = (text: string, alias: string | RegExp) =>
  typeof alias === 'string' ? new RegExp(`(^|[^a-z0-9])${escape(alias)}($|[^a-z0-9])`).test(text) : alias.test(text);

/** The crossings a text names ("Depart Innsbruck via Brenner Pass" → Brenner Pass). */
export function crossingsIn(text: string): Crossing[] {
  const t = fold(text);
  return CROSSINGS.filter((c) => c.aliases.some((a) => says(t, a)));
}

const onLine = (p: LatLng, line: LatLng[], km: number) => nearLine([p], line, km).length > 0;

/** The crossings the road takes. */
export function crossingsOn(line: LatLng[]): Crossing[] {
  return CROSSINGS.filter((c) => c.at.some((p) => onLine(p, line, CROSSES_KM)));
}

/** Crossings a text names that the road does not take (none of their points within CROSSING_OFF_KM). */
export function offRoadCrossings(text: string, line: LatLng[]): string[] {
  if (line.length < 2) return [];
  return crossingsIn(text).filter((c) => !c.at.some((p) => onLine(p, line, CROSSING_OFF_KM))).map((c) => c.name);
}

/** Highlights and tips are written with the stops, before the road is known: those naming a pass the road does not
 * take are left out (Munich → Como: "Drive the Brenner Pass" on a road over the Arlberg). */
export function keepOnRoad(texts: string[], line: LatLng[]): string[] {
  return texts.filter((t) => offRoadCrossings(t, line).length === 0);
}

export interface DayRoad {
  day: number;
  /** Indexes of the stops the day starts and ends at. */
  from: number;
  to: number;
  /** The day's part of the road (just the town on a day without driving). */
  line: LatLng[];
  /** Country codes in driving order. */
  countries: string[];
  stay: boolean;
}

const nearestIndex = (line: LatLng[], p: LatLng) => line.reduce((best, q, i) => (kmBetween(q, p) < kmBetween(line[best], p) ? i : best), 0);

/** Each day's part of the road: from the stop it starts at to the stop it sleeps at (`nights`, see nightIndexes). */
export function dayRoads(o: { points: LatLng[]; stops: LatLng[]; legs: RoadLeg[]; nights: number[] }): DayRoad[] {
  const stopIdx = o.points.length > 1 ? o.stops.map((s) => nearestIndex(o.points, s)) : [];
  return o.nights.map((to, i) => {
    const from = i === 0 ? 0 : o.nights[i - 1];
    const a = o.stops[from];
    const b = o.stops[to];
    if (!a || !b || from === to) return { day: i + 1, from, to, line: b ? [b] : [], countries: [], stay: true };
    const [x, y] = from < to ? [stopIdx[from], stopIdx[to]] : [undefined, undefined];
    const line = x !== undefined && y !== undefined && x < y ? o.points.slice(x, y + 1) : [a, b];
    const countries: string[] = [];
    for (const leg of o.legs.slice(Math.min(from, to), Math.max(from, to))) {
      for (const c of leg.countries) if (c.km >= 3 && countries[countries.length - 1] !== c.code) countries.push(c.code);
    }
    return { day: i + 1, from, to, line, countries, stay: false };
  });
}

const regionName = new Intl.DisplayNames(['en'], { type: 'region' });
const countryName = (code: string) => {
  try {
    return regionName.of(code) ?? code;
  } catch {
    return code;
  }
};

/** Towns along a day's road (not its ends), about every 60 km, by `townNear` (Google's locality at a point). */
export async function townsAlong(line: LatLng[], townNear: (p: LatLng) => Promise<{ name: string } | null>, skip: string[] = []): Promise<string[]> {
  if (line.length < 2) return [];
  const pts = samplePoints(line, 60, 9).slice(1, -1);
  const found = await Promise.all(pts.map((p) => townNear(p).catch(() => null)));
  const seen = new Set(skip.map((s) => fold(s.split(',')[0])));
  const out: string[] = [];
  for (const t of found) {
    const name = t?.name?.trim();
    if (!name || seen.has(fold(name))) continue;
    seen.add(fold(name));
    out.push(name);
  }
  return out;
}

/** The prompt's lines about the day's road, so the text names only places on it. */
export function corridorPrompt(r: DayRoad, towns: string[]): string {
  if (r.stay) return '';
  const lines = ['THE ROAD (already routed; the map, tolls and vignettes follow it, so the text must too):'];
  if (r.countries.length) lines.push(`- Countries in driving order: ${r.countries.map(countryName).join(' → ')}.`);
  if (towns.length) lines.push(`- It passes: ${towns.join(', ')}.`);
  const crossings = crossingsOn(r.line).map((c) => c.name);
  lines.push(crossings.length ? `- It crosses: ${crossings.join(', ')}.` : '- It crosses no major mountain pass.');
  lines.push(
    `Name only towns, passes, roads and sights on this road or within ${OFF_ROAD_KM} km of it. ` +
      'Do NOT name a pass, motorway, lake or town on another road, and no country the road does not enter.',
  );
  return lines.join('\n');
}

const SLOTS = ['morning', 'afternoon', 'evening'] as const;

/**
 * What a written day names off its road: passes it does not take (from the text, no API call; more than
 * CROSSING_OFF_KM away, or STAY_DAY_KM on a day without driving) and slot locations `locate` puts more than
 * OFF_ROAD_KM away (STAY_DAY_KM on a day without driving). `known` holds places already
 * placed (the stops), so they are not looked up.
 */
export async function offRoadPlaces(o: {
  day: Pick<PlannedDay, 'morning' | 'afternoon' | 'evening'>;
  road: DayRoad;
  locate: (place: string) => Promise<LatLng | null>;
  known?: { name: string; at: LatLng }[];
}): Promise<string[]> {
  const line = o.road.line;
  if (!line.length) return [];
  const within = (p: LatLng, km: number) => (line.length > 1 ? onLine(p, line, km) : kmBetween(p, line[0]) <= km);
  const near = (p: LatLng) => within(p, o.road.stay ? STAY_DAY_KM : OFF_ROAD_KM);
  const crossed = (p: LatLng) => within(p, o.road.stay ? STAY_DAY_KM : CROSSING_OFF_KM);
  const out = new Set<string>();
  const slots = SLOTS.map((s) => o.day[s]).filter((s): s is NonNullable<typeof s> => Boolean(s));
  for (const s of slots) {
    const text = [s.activity, s.location, s.description, s.notes].join(' ');
    for (const c of crossingsIn(text)) if (!c.at.some(crossed)) out.add(c.name);
  }
  const known = new Map((o.known ?? []).map((k) => [fold(k.name.split(',')[0]), k.at]));
  const places = [...new Set(slots.map((s) => String(s.location ?? '').trim()).filter(Boolean))];
  await Promise.all(
    places.map(async (place) => {
      const at = known.get(fold(place.split(',')[0])) ?? (await o.locate(place).catch(() => null));
      if (at && !near(at)) out.add(place);
    }),
  );
  return [...out];
}

/** The line added when a day is written again because it left the road. */
export function stayOnRoadPrompt(names: string[]): string {
  return `Your first version named ${names.map((n) => `"${n}"`).join(', ')}, which is NOT on this day's road. Write the day again without ${names.length > 1 ? 'them' : 'it'}, using only places on the road above.`;
}

/**
 * Writes a day and checks it against its road; a day that names places off the road is written once more with
 * those names refused. The version with fewer off-road names is kept (the second on a tie); `offRoad` lists what is
 * still off, so the trip can be flagged.
 */
export async function writeDayOnRoad<D extends Pick<PlannedDay, 'morning' | 'afternoon' | 'evening'>>(o: {
  write: (fix?: string) => Promise<D>;
  road: DayRoad;
  locate: (place: string) => Promise<LatLng | null>;
  known?: { name: string; at: LatLng }[];
}): Promise<{ day: D; offRoad: string[]; rewritten: boolean }> {
  const first = await o.write();
  const off = await offRoadPlaces({ day: first, road: o.road, locate: o.locate, known: o.known });
  if (!off.length) return { day: first, offRoad: [], rewritten: false };
  const second = await o.write(stayOnRoadPrompt(off)).catch(() => null);
  if (!second) return { day: first, offRoad: off, rewritten: false };
  const off2 = await offRoadPlaces({ day: second, road: o.road, locate: o.locate, known: o.known });
  return off2.length <= off.length ? { day: second, offRoad: off2, rewritten: true } : { day: first, offRoad: off, rewritten: false };
}

const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);

/** Where Google puts a place the text names ("Riva del Garda, Italy"); null when its answer does not share a word
 * with the name (a vague "On the road" or "A13 motorway" is never checked against a random place). */
export function locateWith(search: (q: string) => Promise<{ name: string; address: string; lat: number; lng: number }[]>) {
  const cache = new Map<string, Promise<LatLng | null>>();
  return (place: string): Promise<LatLng | null> => {
    const key = fold(place);
    if (!cache.has(key)) {
      cache.set(
        key,
        search(place)
          .then((found) => {
            const want = new Set(words(place.split(',')[0]));
            const hit = found.find((g) => words(`${g.name} ${g.address}`).some((w) => want.has(w)));
            return hit ? { lat: hit.lat, lng: hit.lng } : null;
          })
          .catch(() => null),
      );
    }
    return cache.get(key)!;
  };
}
