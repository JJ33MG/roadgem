// Seasonal roads and mountain passes in RoamGem's area (launch QA 9 Dec, S11: a December trip to Geiranger
// suggested "Scenic road: Gamle Strynefjellsvegen" and Lom→Geiranger over Rv63, both closed in winter).
//
// MAINTAINED BY HAND. The open months are APPROXIMATE: each road opens and closes on a different date every
// year (snow, avalanches, road works; check Statens vegvesen, ÖAMTC, TCS, Bison Futé, CNAIR before travel).
// `open` is the months in which the road is usually open for most of the month, both ends included.
// `at` is a point on the closed stretch, given only where no year-round road runs close by (a parallel tunnel
// would make every winter trip look like it crosses the pass).
import { foldName } from './gemFilter';
import { nearLine, type LatLng } from './routeGems';

export interface SeasonalRoad {
  id: string;
  name: string;
  /** Folded names (see foldName) or patterns that mean this road in plan text. */
  aliases: (string | RegExp)[];
  /** Usually open from month [0] to month [1] (1 = January), both included. */
  open: [number, number];
  at?: LatLng;
  /** Points on the closed stretch used only to leave out gems there (the summit, a famous stop on the pass road), for
   * a pass whose `at` is left out because a year-round tunnel runs close by. */
  summits?: LatLng[];
}

export const SEASONAL_ROADS: SeasonalRoad[] = [
  // Norway
  { id: 'gamle-strynefjellsvegen', name: 'Gamle Strynefjellsvegen (Fv258)', aliases: ['gamle strynefjellsvegen', 'gamle strynefjellsveg', 'old strynefjell road', 'fv258', 'fv 258'], open: [6, 9] },
  { id: 'geirangervegen', name: 'Geirangervegen, Geiranger–Langvatn (Rv63)', aliases: ['geirangervegen', 'djupvasshytta', 'dalsnibba', 'geiranger-langvatn', 'langvatn-geiranger', /\bgrotli\b.*\bgeiranger\b|\bgeiranger\b.*\bgrotli\b/], open: [5, 10], at: { lat: 62.0606, lng: 7.2479 } },
  { id: 'trollstigen', name: 'Trollstigen (Rv63)', aliases: ['trollstigen', 'trollstigvegen'], open: [5, 10], at: { lat: 62.4536, lng: 7.6657 } },
  { id: 'sognefjellsvegen', name: 'Sognefjellsvegen (Fv55)', aliases: ['sognefjellsvegen', 'sognefjell road', 'sognefjellet', 'sognefjellshytta', 'fv55', 'fv 55'], open: [5, 10], at: { lat: 61.5636, lng: 7.9967 } },
  { id: 'aurlandsfjellet', name: 'Aurlandsfjellet (Fv243)', aliases: ['aurlandsfjellet', 'aurlandsvegen', 'snovegen', 'snow road', 'fv243', 'fv 243'], open: [6, 10] },
  { id: 'valdresflye', name: 'Valdresflye (Fv51)', aliases: ['valdresflye', 'fv51', 'fv 51'], open: [5, 11] },
  // The Alps
  { id: 'grossglockner', name: 'Grossglockner High Alpine Road', aliases: ['grossglockner hochalpenstrasse', 'grossglockner high alpine road', 'grossglockner road', 'grossglockner pass', 'hochalpenstrasse', 'hochtor', 'edelweissspitze', 'fuscher torl', 'kaiser-franz-josefs-hohe'], open: [5, 10], at: { lat: 47.083, lng: 12.841 } },
  { id: 'timmelsjoch', name: 'Timmelsjoch High Alpine Road', aliases: ['timmelsjoch', 'passo del rombo'], open: [6, 10], at: { lat: 46.9067, lng: 11.0967 } },
  { id: 'stelvio', name: 'Stelvio Pass', aliases: ['stelvio pass', 'passo dello stelvio', 'passo stelvio', 'stilfser joch', 'stelvio road'], open: [6, 10], at: { lat: 46.5285, lng: 10.4528 } },
  { id: 'gavia', name: 'Gavia Pass', aliases: ['gavia pass', 'passo di gavia', 'passo gavia'], open: [6, 10], at: { lat: 46.3436, lng: 10.4875 } },
  // The Furka base tunnel (car train Oberwald–Realp) runs year round under the pass: no `at`, so a winter route through
  // the tunnel is no closure; gems up on the pass road (the summit, Belvédère at the Rhône Glacier) are left out by
  // their place, and "Foto Spot Furka" by name (live check 22 Dec).
  { id: 'furka', name: 'Furka Pass', aliases: ['furkapass', 'furka pass', 'passo della furka', 'col de la furka', /(^|[^a-z0-9])furka($|[^a-z0-9])(?!.{0,24}(base|basis|tunnel|autoverlad|car train|autozug))/], open: [6, 10], summits: [{ lat: 46.5725, lng: 8.415 }, { lat: 46.5757, lng: 8.3775 }] },
  { id: 'grimsel', name: 'Grimsel Pass', aliases: ['grimselpass', 'grimsel pass', 'grimsel hospiz', 'grimselhospiz'], open: [6, 10], at: { lat: 46.5614, lng: 8.3378 } },
  { id: 'susten', name: 'Susten Pass', aliases: ['sustenpass', 'susten pass'], open: [6, 10], at: { lat: 46.7297, lng: 8.4469 } },
  { id: 'nufenen', name: 'Nufenen Pass', aliases: ['nufenenpass', 'nufenen pass', 'passo della novena'], open: [6, 10], at: { lat: 46.4775, lng: 8.3869 } },
  { id: 'iseran', name: "Col de l'Iseran", aliases: ["col de l'iseran", 'col de liseran', 'iseran pass'], open: [6, 10], at: { lat: 45.4172, lng: 7.0306 } },
  { id: 'galibier', name: 'Col du Galibier', aliases: ['col du galibier', 'galibier pass', 'galibier'], open: [6, 10], at: { lat: 45.0642, lng: 6.4078 } },
  // Romania
  { id: 'transfagarasan', name: 'Transfăgărășan (DN7C)', aliases: ['transfagarasan', 'dn7c', 'balea lac'], open: [7, 10], at: { lat: 45.6036, lng: 24.6168 } },
];

/** How close (km) the road must pass a closed stretch's point to count as using it. */
const NEAR_KM = 1.5;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const fold = (s: string) => foldName(s).replace(/[‐-―]/g, '-').replace(/[‘’`]/g, "'");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matches = (text: string, alias: string | RegExp) =>
  typeof alias === 'string' ? new RegExp(`(^|[^a-z0-9])${escape(alias)}($|[^a-z0-9])`).test(text) : alias.test(text);

/** The seasonal roads a text names ("Scenic road: Gamle Strynefjellsvegen"). */
export function roadsIn(text: string): SeasonalRoad[] {
  const t = fold(text);
  return SEASONAL_ROADS.filter((r) => r.aliases.some((a) => matches(t, a)));
}

/** The months (1–12) a trip touches; empty when the dates cannot be read. */
function tripMonths(startDate?: string, endDate?: string): number[] {
  const a = new Date(startDate ?? '');
  const b = new Date(endDate || startDate || '');
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return [];
  const out = new Set<number>();
  const d = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1));
  for (let i = 0; d <= b && i < 12; i++, d.setUTCMonth(d.getUTCMonth() + 1)) out.add(d.getUTCMonth() + 1);
  return [...out];
}

const isOpen = (r: SeasonalRoad, month: number) => month >= r.open[0] && month <= r.open[1];

/** Seasonal roads usually closed on at least one day of the trip. */
export function closedRoadsBetween(startDate?: string, endDate?: string): SeasonalRoad[] {
  const months = tripMonths(startDate, endDate);
  return SEASONAL_ROADS.filter((r) => months.some((m) => !isOpen(r, m)));
}

export type RoadClosure = { id: string; name: string; open: [number, number] };

/** The closed seasonal roads a trip names in its plan (`texts`) or drives over (`points`, the road line). */
export function closedRoadsOnTrip(o: { startDate?: string; endDate?: string; texts: string[]; points?: LatLng[] }): RoadClosure[] {
  const closed = closedRoadsBetween(o.startDate, o.endDate);
  if (!closed.length) return [];
  const named = new Set(o.texts.flatMap((t) => roadsIn(t).map((r) => r.id)));
  const line = o.points ?? [];
  return closed
    .filter((r) => named.has(r.id) || (r.at && line.length > 0 && nearLine([r.at], line, NEAR_KM).length > 0))
    .map((r) => ({ id: r.id, name: r.name, open: r.open }));
}

/** A plan without the stops on the way that are a road closed on its dates: no road leads over them, so the whole trip would
 * lose its distance and costs (1 Jan, the Stelvio in April). `closed` keeps their names for the warning. Never the start, the end or a night. */
export function dropClosedStops<T extends { location?: unknown }>(stops: T[], overnights: string[], startDate?: string, endDate?: string): { stops: T[]; closed: string[] } {
  const ids = new Set(closedRoadsBetween(startDate, endDate).map((r) => r.id));
  const closed: string[] = [];
  const kept = stops.filter((s, i) => {
    const name = String(s?.location ?? '');
    if (i === 0 || i === stops.length - 1 || overnights.includes(name) || !roadsIn(name).some((r) => ids.has(r.id))) return true;
    closed.push(name);
    return false;
  });
  return { stops: kept, closed };
}

/** Gems on a seasonal road that is closed on the trip's dates are left out (by name, or by place). */
export function dropClosedRoadGems<T extends { name: string; description?: string; latitude: number; longitude: number }>(gems: T[], startDate?: string, endDate?: string): T[] {
  const closed = new Set(closedRoadsBetween(startDate, endDate).map((r) => r.id));
  if (!closed.size) return gems;
  return gems.filter((g) => {
    if (roadsIn(`${g.name}\n${g.description ?? ''}`).some((r) => closed.has(r.id))) return false;
    const spot = [{ lat: g.latitude, lng: g.longitude }];
    return !SEASONAL_ROADS.some((r) => closed.has(r.id) && [...(r.at ? [r.at] : []), ...(r.summits ?? [])].some((p) => nearLine([p], spot, NEAR_KM).length > 0));
  });
}

/** Every piece of plan text where a seasonal road may be named (stops, nights, day plans, highlights, tips). */
export function planTexts(t: { stops?: unknown; overnights?: unknown; itinerary?: unknown; highlights?: unknown; tips?: unknown }): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  [t.stops, t.overnights, t.itinerary, t.highlights, t.tips].forEach(walk);
  return out;
}

const SEASONS = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];

/** The planner prompt's line about the travel season and the seasonal roads closed then ('' without dates). */
export function seasonLine(startDate?: string, endDate?: string): string {
  const months = tripMonths(startDate, endDate);
  if (!months.length) return '';
  const season = SEASONS[months[0] - 1];
  const head = `TRAVEL DATES: ${startDate} to ${endDate || startDate} (${season}).`;
  const closed = closedRoadsBetween(startDate, endDate);
  if (!closed.length) return head;
  const list = closed.map((r) => `${r.name} (usually open ${MONTHS[r.open[0] - 1]}–${MONTHS[r.open[1] - 1]})`).join('; ');
  return (
    `${head} These seasonal roads and mountain passes are closed on these dates: ${list}. ` +
    'Never route over them and never suggest them as a scenic drive or a stop; use year-round roads (main roads, tunnels, ferries) instead. ' +
    'Other high mountain passes may be closed too: prefer roads that stay open in this season.'
  );
}
