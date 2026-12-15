// What goes into the Onderweg-boekje (15 Dec), worked out from route facts only: the stops and their gems, the
// countries crossed, the km per day. Nothing about the trip is made up: bingo squares are things that are usual on
// roads in the countries the route crosses, or that the trip's own stops and gems name; the quiz asks only what the
// trip data answers.
import type { Lang } from '../i18n/lang';
import type { RoadTrip } from '../seo/roadTrips';
import { BINGO_LABELS, bookText, countryLabel } from './text';

export interface BookGem { name: string; description?: string; category?: string }
export interface BookStop { name: string; country?: string; gems: BookGem[] }
export interface BookDay { day: number; from?: string; to: string; km?: number }
export interface BookInput {
  /** Used to vary the drawings and card order per trip (the same trip always gives the same book). */
  seed: string;
  from: string;
  to: string;
  stops: BookStop[];
  days: BookDay[];
  /** ISO codes in the order the route crosses them. */
  countries: string[];
  totalKm?: number;
  ferry?: boolean;
  /** A sample book for a popular route, not a traveller's own trip. */
  sample?: boolean;
}
export interface BookOptions { lang: Lang; names: string[] }

const town = (location: string) => location.split(',')[0].trim();
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(',')[0].trim();

// ---- From a ready-made road trip (src/seo/roadTrips.ts) ----

/** Each night's town closes a day; a stop without a night is passed through on the way to the next. */
export function fromRoadTrip(t: Pick<RoadTrip, 'slug' | 'stops' | 'legs'>, extra: Partial<BookInput> = {}): BookInput {
  const stops: BookStop[] = t.stops.map((s) => ({ name: s.name, country: s.country, gems: s.gems.map((g) => ({ name: g.name, description: g.why })) }));
  const days: BookDay[] = [];
  let from = t.stops[0]?.name;
  let km = 0;
  t.stops.forEach((s, i) => {
    if (i > 0) km += t.legs[i - 1]?.km ?? 0;
    const last = i === t.stops.length - 1;
    if (s.nights > 0 || last) {
      days.push(i === 0 ? { day: 1, to: s.name } : { day: days.length + 1, from, to: s.name, km });
      for (let n = 1; n < s.nights && !last; n++) days.push({ day: days.length + 1, to: s.name });
      from = s.name;
      km = 0;
    }
  });
  const countries = uniq([...t.legs.flatMap((l) => l.countries.map((c) => c.code)), ...stops.map((s) => s.country ?? '')]);
  return {
    seed: t.slug,
    from: stops[0].name,
    to: stops[stops.length - 1].name,
    stops,
    days,
    countries,
    totalKm: t.legs.reduce((n, l) => n + l.km, 0),
    ferry: t.legs.some((l) => (l.ferries ?? 0) > 0),
    ...extra,
  };
}

// ---- From a trip planned in RoamGem (the Trip row) ----

interface StoredTrip { id?: string; destination: string; days: number; totalDistance: number; stops: string; hiddenGems: string | null; planner: string }
type Leg = { km?: number; countries?: { code: string; km: number }[]; ferries?: number };

const parse = <T>(s: string | null | undefined, d: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : d;
  } catch {
    return d;
  }
};

const EUROPE = ['AD', 'AL', 'AT', 'BA', 'BE', 'BG', 'BY', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GR', 'HR', 'HU', 'IE', 'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME', 'MK', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'RS', 'SE', 'SI', 'SK', 'SM', 'TR', 'UA', 'XK'];
let byName: Map<string, string> | null = null;
/** "Austria", "Oostenrijk", "Österreich" → AT. */
export function countryCode(name: string): string | undefined {
  if (!byName) {
    byName = new Map();
    for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) for (const c of EUROPE) byName.set(fold(countryLabel(c, lang as Lang)), c);
    byName.set('czech republic', 'CZ');
    byName.set('holland', 'NL');
    byName.set('uk', 'GB');
  }
  return byName.get(fold(name));
}

const uniq = (xs: string[]) => xs.filter((x, i) => x && xs.indexOf(x) === i);

export function fromStoredTrip(trip: StoredTrip): BookInput {
  const raw = parse<{ location?: string; latitude?: number; longitude?: number }[]>(trip.stops, []).filter((s) => s && s.location);
  const planner = parse<{ overnights?: string[]; legs?: Leg[] }>(trip.planner, {});
  const legs = Array.isArray(planner.legs) ? planner.legs : [];
  const gems = parse<{ name?: string; description?: string; category?: string; latitude?: number; longitude?: number; day?: number }[]>(trip.hiddenGems, []);

  const stops: BookStop[] = raw.map((s, i) => {
    const parts = (s.location ?? '').split(',');
    const byLeg = i === 0 ? legs[0]?.countries?.[0]?.code : legs[i - 1]?.countries?.at(-1)?.code;
    return { name: town(s.location ?? ''), country: byLeg ?? (parts.length > 1 ? countryCode(parts[parts.length - 1]) : undefined), gems: [] };
  });
  // Each gem goes to the nearest stop.
  for (const g of gems) {
    if (!g?.name || !stops.length) continue;
    let best = 0;
    if (typeof g.latitude === 'number' && typeof g.longitude === 'number') {
      let d = Infinity;
      raw.forEach((s, i) => {
        if (typeof s.latitude !== 'number' || typeof s.longitude !== 'number') return;
        const x = (s.latitude - g.latitude!) ** 2 + ((s.longitude - g.longitude!) * Math.cos((s.latitude * Math.PI) / 180)) ** 2;
        if (x < d) { d = x; best = i; }
      });
    } else if (g.day) best = Math.min(stops.length - 1, g.day);
    stops[best].gems.push({ name: g.name, description: g.description, category: g.category });
  }

  const days: BookDay[] = [];
  const overnights = (planner.overnights ?? []).map((o) => town(String(o ?? ''))).filter(Boolean);
  if (overnights.length) {
    let prev = 0;
    overnights.forEach((o, i) => {
      const from = i === 0 ? stops[0]?.name : overnights[i - 1];
      let idx = -1;
      for (let j = prev; j < stops.length; j++) if (fold(stops[j].name) === fold(o)) { idx = j; break; }
      let km: number | undefined;
      if (idx >= 0 && legs.length) {
        km = legs.slice(prev, idx).reduce((n, l) => n + (Number(l.km) || 0), 0);
        prev = idx;
      }
      days.push({ day: i + 1, ...(from && fold(from) !== fold(o) ? { from } : {}), to: o, ...(km !== undefined && from && fold(from) !== fold(o) ? { km: Math.round(km) } : {}) });
    });
  } else {
    const n = Math.max(1, trip.days || stops.length - 1);
    for (let d = 1; d <= n; d++) {
      const a = stops[Math.round(((d - 1) * (stops.length - 1)) / n)]?.name;
      const b = stops[Math.round((d * (stops.length - 1)) / n)]?.name ?? trip.destination;
      days.push({ day: d, ...(a && a !== b ? { from: a } : {}), to: b });
    }
  }

  const countries = uniq([...legs.flatMap((l) => (l.countries ?? []).map((c) => c.code)), ...stops.map((s) => s.country ?? '')]);
  const total = trip.totalDistance > 0 ? Math.round(trip.totalDistance) : legs.reduce((n, l) => n + (Number(l.km) || 0), 0);
  return {
    seed: trip.id ?? `${trip.destination}-${raw.length}`,
    from: stops[0]?.name ?? trip.destination,
    to: stops[stops.length - 1]?.name ?? trip.destination,
    stops: stops.length ? stops : [{ name: trip.destination, gems: [] }],
    days,
    countries,
    ...(total > 0 ? { totalKm: Math.round(total) } : {}),
    ferry: legs.some((l) => (Number(l.ferries) || 0) > 0),
  };
}

// ---- Seeded randomness: the same trip always gives the same book ----

export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- Road facts per country (what is usual on the roads there) ----

export const VIGNETTE = ['AT', 'CH', 'SI', 'CZ', 'SK', 'HU', 'RO', 'BG'];
const TOLL_BOOTHS = ['FR', 'IT', 'ES', 'PT', 'HR', 'GR'];
const GREEN_SIGNS = ['IT', 'CH', 'HR', 'SI'];
const BLUE_SIGNS = ['DE', 'NL', 'BE', 'FR', 'AT', 'ES', 'LU'];
/** The general motorway limit, where one number holds (the Netherlands differs by time of day, Germany has none). */
export const MOTORWAY_KMH: Record<string, number> = { FR: 130, IT: 130, AT: 130, HR: 130, SI: 130, CZ: 130, SK: 130, LU: 130, DK: 130, CH: 120, BE: 120, ES: 120, PT: 120 };
const MOUNTAIN_COUNTRIES = ['AT', 'CH', 'SI', 'NO', 'LI', 'AD'];

const KEYWORDS: [string, RegExp][] = [
  ['castle', /castle|schloss|schloß|burg\b|château|chateau|castello|castillo|\brocca\b|fortezza|kasteel|\bgrad\b|hrad|fortress|festung|palace/i],
  ['lake', /\blake\b|\blago\b|\bsee\b|\w+see\b|jezero|\blac\b|vatn/i],
  ['waterfall', /waterfall|cascat|cascade|wasserfall|foss\b|fossen|slap\b|falls\b/i],
  ['sea', /\bsea\b|beach|coast|plage|spiaggia|playa|\bstrand\b|harbou?r|\bport\b|\bporto|\bmer\b|riviera|côte|cliff|falaise|klippe/i],
  ['lighthouse', /lighthouse|phare|faro\b|leuchtturm|vuurtoren|svjetionik/i],
  ['vineyard', /vineyard|vigne|vigna|weinberg|wine|vino|vin\b/i],
  ['snowPeak', /\balps?\b|alpen|dolomit|glacier|gletscher|zugspitze|mont blanc|\bpeak\b|\bpass\b/i],
];

export interface BingoItem { key: string; label: string; specific: boolean }

/** Every square this route can fill: what is usual in its countries, what its stops and gems name, and the
 * things you see on any long drive. */
export function bingoPool(b: BookInput, lang: Lang = 'en'): BingoItem[] {
  const has = (c: string) => b.countries.includes(c);
  const any = (cs: string[]) => cs.some(has);
  const text = b.stops.map((s) => [s.name, ...s.gems.map((g) => `${g.name} ${g.category ?? ''}`)].join(' ')).join(' ');
  const keys: string[] = [];
  for (const c of b.countries) if (FLAGS[c]) keys.push(`flag:${c}`);
  if (b.countries.length > 1) keys.push('border');
  if (any(VIGNETTE)) keys.push('vignette');
  if (any(TOLL_BOOTHS)) keys.push('tollBooth');
  if (any(BLUE_SIGNS)) keys.push('signBlue');
  if (any(GREEN_SIGNS)) keys.push('signGreen');
  for (const kmh of uniq(b.countries.map((c) => (MOTORWAY_KMH[c] ? String(MOTORWAY_KMH[c]) : '')))) keys.push(`speed:${kmh}`);
  if (has('DE')) keys.push('noLimit');
  if (has('NL')) keys.push('windmill');
  if (has('AT')) keys.push('onionChurch', 'cableCar');
  if (has('CH')) keys.push('cableCar');
  if (any(MOUNTAIN_COUNTRIES)) keys.push('snowPeak');
  if (any(['AT', 'CH', 'NO', 'SI', 'HR']) || (has('IT') && any(['AT', 'CH']))) keys.push('tunnel');
  if (has('NO')) keys.push('ferry', 'waterfall', 'turfRoof');
  if (b.ferry) keys.push('ferry');
  if (has('HR')) keys.push('sea', 'sailboat', 'palm');
  if (has('IT')) keys.push('scooter', 'cypress', 'vineyard');
  if (has('FR')) keys.push('bakery', 'vineyard');
  for (const [k, re] of KEYWORDS) if (re.test(text)) keys.push(k === 'sea' ? 'sea' : k);
  if (keys.includes('sea') && !keys.includes('sailboat')) keys.push('sailboat');
  const specific = uniq(keys);
  const general = ['cow', 'sheep', 'horse', 'tractor', 'truck', 'motorbike', 'caravan', 'camper', 'bikeRack', 'bridge', 'church', 'windTurbine', 'fuel', 'river', 'train', 'bus', 'plane', 'trafficLight', 'redCar', 'yellowCar', 'tree'];
  return [...specific.map((key) => ({ key, specific: true })), ...general.filter((k) => !specific.includes(k)).map((key) => ({ key, specific: false }))].map((i) => ({ ...i, label: bingoLabel(i.key, lang) }));
}

export function bingoLabel(key: string, lang: Lang): string {
  const [k, arg] = key.split(':');
  if (k === 'flag') return countryLabel(arg, lang);
  if (k === 'speed') return `${arg} km/h`;
  return BINGO_LABELS[k]?.[lang] ?? BINGO_LABELS[k]?.en ?? k;
}

/** Two different 4×4 cards: the route's own squares first, the rest from the everyday ones. */
export function bingoCards(b: BookInput, lang: Lang): [BingoItem[], BingoItem[]] {
  const pool = bingoPool(b, lang);
  const specific = pool.filter((i) => i.specific);
  const general = pool.filter((i) => !i.specific);
  const card = (seed: string): BingoItem[] => {
    const r = rng(`${b.seed}:${seed}`);
    const mine = shuffle(specific, r).slice(0, Math.min(specific.length, 9));
    return shuffle([...mine, ...shuffle(general, r).slice(0, 16 - mine.length)], r);
  };
  return [card('A'), card('B')];
}

// ---- Flags: stripes (top to bottom, or left to right) to colour in ----

type Colour = 'red' | 'white' | 'blue' | 'green' | 'yellow' | 'black';
export type Flag =
  | { kind: 'h' | 'v'; stripes: Colour[]; weights?: number[]; shield?: boolean }
  | { kind: 'nordic'; field: Colour; cross: Colour; border?: Colour }
  | { kind: 'swiss' }
  | { kind: 'czech' };
export const FLAGS: Record<string, Flag> = {
  BE: { kind: 'v', stripes: ['black', 'yellow', 'red'] },
  DE: { kind: 'h', stripes: ['black', 'red', 'yellow'] },
  NL: { kind: 'h', stripes: ['red', 'white', 'blue'] },
  LU: { kind: 'h', stripes: ['red', 'white', 'blue'] },
  FR: { kind: 'v', stripes: ['blue', 'white', 'red'] },
  IT: { kind: 'v', stripes: ['green', 'white', 'red'] },
  IE: { kind: 'v', stripes: ['green', 'white', 'yellow'] },
  AT: { kind: 'h', stripes: ['red', 'white', 'red'] },
  HU: { kind: 'h', stripes: ['red', 'white', 'green'] },
  PL: { kind: 'h', stripes: ['white', 'red'] },
  SI: { kind: 'h', stripes: ['white', 'blue', 'red'], shield: true },
  SK: { kind: 'h', stripes: ['white', 'blue', 'red'], shield: true },
  HR: { kind: 'h', stripes: ['red', 'white', 'blue'], shield: true },
  ES: { kind: 'h', stripes: ['red', 'yellow', 'red'], weights: [1, 2, 1], shield: true },
  PT: { kind: 'v', stripes: ['green', 'red'], weights: [2, 3], shield: true },
  BG: { kind: 'h', stripes: ['white', 'green', 'red'] },
  RO: { kind: 'v', stripes: ['blue', 'yellow', 'red'] },
  NO: { kind: 'nordic', field: 'red', cross: 'blue', border: 'white' },
  DK: { kind: 'nordic', field: 'red', cross: 'white' },
  SE: { kind: 'nordic', field: 'blue', cross: 'yellow' },
  FI: { kind: 'nordic', field: 'white', cross: 'blue' },
  CH: { kind: 'swiss' },
  CZ: { kind: 'czech' },
};

/** The letters on the number plates (the distinguishing sign), for the plate hunt. */
export const PLATE: Record<string, string> = {
  AT: 'A', BE: 'B', BG: 'BG', CH: 'CH', CZ: 'CZ', DE: 'D', DK: 'DK', ES: 'E', FR: 'F', GB: 'UK', HR: 'HR', HU: 'H', IE: 'IRL', IT: 'I',
  LU: 'L', NL: 'NL', NO: 'N', PL: 'PL', PT: 'P', RO: 'RO', SE: 'S', SI: 'SLO', SK: 'SK',
};

// ---- Colouring scenes ----

export type Scene = 'castle' | 'lake' | 'sea' | 'fjord' | 'mountain' | 'hills' | 'city' | 'waterfall';
export function sceneFor(stop: BookStop): Scene {
  const text = [stop.name, ...stop.gems.map((g) => `${g.name} ${g.category ?? ''}`)].join(' ');
  const hit = (k: string) => KEYWORDS.find(([key]) => key === k)![1].test(text);
  if (hit('castle')) return 'castle';
  if (stop.country === 'NO') return hit('waterfall') ? 'waterfall' : 'fjord';
  if (hit('waterfall')) return 'waterfall';
  if (hit('lake')) return 'lake';
  if (hit('sea') || hit('lighthouse')) return 'sea';
  if (MOUNTAIN_COUNTRIES.includes(stop.country ?? '') || hit('snowPeak')) return 'mountain';
  if (hit('vineyard') || /nature|hike/.test(text)) return 'hills';
  return 'city';
}

// ---- The quiz ----

export interface Question { question: string; options: string[]; answer: string }

const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);
const NEIGHBOURS = ['FR', 'DE', 'IT', 'AT', 'CH', 'ES', 'NL', 'BE', 'HR', 'SI', 'NO', 'SE', 'DK', 'PT', 'CZ', 'PL'];

export function quizFor(b: BookInput, lang: Lang, seed = b.seed): Question[] {
  const t = bookText(lang).q;
  const r = rng(`${seed}:quiz:${lang}`);
  const out: Question[] = [];
  const add = (question: string, answer: string, wrong: string[]) => {
    const opts = uniq([answer, ...shuffle(uniq(wrong.filter((w) => w && w !== answer)), r)]).slice(0, 3);
    if (opts.length >= 2) out.push({ question, answer, options: shuffle(opts, r) });
  };
  const num = (n: number) => String(n);
  const names = b.stops.map((s) => s.name);
  const cn = (c: string) => countryLabel(c, lang);

  add(t.countries, num(b.countries.length || 1), [num(b.countries.length + 1), num(b.countries.length + 2), num(Math.max(0, b.countries.length - 1))].filter((x) => x !== '0'));
  add(t.start, b.from, shuffle(names.slice(1), r));
  add(t.end, b.to, shuffle(names.slice(0, -1), r));
  add(t.days, num(b.days.length), [num(b.days.length + 2), num(b.days.length + 1), num(Math.max(1, b.days.length - 1))]);
  const withCountry = b.stops.filter((s) => s.country);
  for (const s of shuffle(withCountry.slice(1), r).slice(0, 2)) {
    add(t.where(s.name), cn(s.country!), shuffle(uniq([...b.countries, ...NEIGHBOURS]).filter((c) => c !== s.country), r).slice(0, 4).map(cn));
  }
  if (names.length >= 3) {
    const pick = shuffle(names.map((n, i) => ({ n, i })), r).slice(0, 3).sort((a, z) => a.i - z.i);
    add(t.first, pick[0].n, pick.slice(1).map((p) => p.n));
  }
  const gemmed = b.stops.filter((s) => s.gems.length);
  if (gemmed.length >= 2) {
    const s = shuffle(gemmed, r)[0];
    const others = gemmed.filter((o) => o !== s).flatMap((o) => o.gems.map((g) => g.name)).filter((n) => !s.gems.some((g) => g.name === n));
    add(t.gem(s.name), shuffle(s.gems, r)[0].name, shuffle(others, r));
  }
  if (b.totalKm && b.totalKm >= 50) {
    const step = b.totalKm >= 1000 ? 100 : 50;
    const k = roundTo(b.totalKm, step);
    add(t.km, `${k} km`, [`${roundTo(k / 2, step)} km`, `${roundTo(k * 2, step)} km`, `${roundTo(k * 3, step)} km`]);
  }
  if (b.countries.length >= 2) {
    const i = Math.floor(r() * (b.countries.length - 1));
    add(t.after(cn(b.countries[i])), cn(b.countries[i + 1]), shuffle(uniq([...b.countries, ...NEIGHBOURS]).filter((c) => c !== b.countries[i] && c !== b.countries[i + 1]), r).slice(0, 4).map(cn));
  }
  const driven = b.days.filter((d) => d.km);
  if (driven.length >= 3) {
    const max = driven.reduce((a, d) => (d.km! > a.km! ? d : a));
    if (driven.filter((d) => d.km === max.km).length === 1) add(t.longest, bookText(lang).day(max.day), driven.filter((d) => d !== max).map((d) => bookText(lang).day(d.day)));
  }
  if (out.length < 8) add(t.stops, num(b.stops.length), [num(b.stops.length + 1), num(b.stops.length + 3), num(Math.max(1, b.stops.length - 2))]);
  return out.slice(0, 8);
}

// ---- Which pages, in which order ----

export type PagePlan =
  | { kind: 'cover' } | { kind: 'hello' } | { kind: 'map' } | { kind: 'bingo'; card: 0 | 1 } | { kind: 'flags' } | { kind: 'plates' }
  | { kind: 'colour'; stop: number } | { kind: 'words' } | { kind: 'maze'; size: number } | { kind: 'quiz' }
  | { kind: 'progress'; days: number[] } | { kind: 'postcard' } | { kind: 'view' } | { kind: 'certificate' };

export const MIN_PAGES = 16;
export const MAX_PAGES = 20;

/** The stops that get a colouring page: those with gems or a night first, in route order, at most six. */
export function colourStops(b: BookInput, max: number): number[] {
  const nights = new Set(b.days.map((d) => fold(d.to)));
  const ranked = b.stops.map((s, i) => ({ i, score: (s.gems.length ? 2 : 0) + (nights.has(fold(s.name)) ? 1 : 0) + (i === b.stops.length - 1 ? 2 : 0) }));
  return ranked.sort((a, z) => z.score - a.score || a.i - z.i).slice(0, max).map((x) => x.i).sort((a, z) => a - z);
}

export function planPages(b: BookInput): PagePlan[] {
  const dayNums = b.days.map((d) => d.day);
  const perPage = dayNums.length <= 8 ? 2 : Math.min(5, Math.ceil(dayNums.length / 5));
  const progress: PagePlan[] = [];
  for (let i = 0; i < dayNums.length && progress.length < 5; i += perPage) progress.push({ kind: 'progress', days: dayNums.slice(i, i + perPage) });
  const core = 8; // cover, hello, map, 2 bingo, flags, quiz, certificate
  const colourMax = Math.max(1, Math.min(6, b.stops.length, MAX_PAGES - core - progress.length));
  const colours: PagePlan[] = colourStops(b, colourMax).map((stop) => ({ kind: 'colour', stop }));
  const extras: PagePlan[] = [{ kind: 'words' }, { kind: 'plates' }, { kind: 'maze', size: 9 }, { kind: 'postcard' }, { kind: 'view' }, { kind: 'maze', size: 12 }];
  const room = MAX_PAGES - core - progress.length - colours.length;
  const want = Math.max(Math.min(room, 2), MIN_PAGES - core - progress.length - colours.length);
  const chosen = extras.slice(0, Math.max(0, Math.min(room, Math.max(want, 0))));
  const has = (k: PagePlan['kind']) => chosen.some((p) => p.kind === k);
  const maze = chosen.filter((p) => p.kind === 'maze');
  // Activities are spread between the colouring pages so a child never gets five of the same in a row.
  const middle: PagePlan[] = [];
  const fillers = [...(has('words') ? [chosen.find((p) => p.kind === 'words')!] : []), ...maze, ...(has('postcard') ? [chosen.find((p) => p.kind === 'postcard')!] : []), ...(has('view') ? [chosen.find((p) => p.kind === 'view')!] : [])];
  colours.forEach((c, i) => {
    middle.push(c);
    if (i % 2 === 1 && fillers.length) middle.push(fillers.shift()!);
  });
  middle.push(...fillers);
  return [
    { kind: 'cover' }, { kind: 'hello' }, { kind: 'map' }, { kind: 'bingo', card: 0 }, { kind: 'bingo', card: 1 }, { kind: 'flags' },
    ...(has('plates') ? [{ kind: 'plates' } as PagePlan] : []),
    ...middle.slice(0, Math.ceil(middle.length / 2)),
    ...progress,
    ...middle.slice(Math.ceil(middle.length / 2)),
    { kind: 'quiz' },
    { kind: 'certificate' },
  ];
}
