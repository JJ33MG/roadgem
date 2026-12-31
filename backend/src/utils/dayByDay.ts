import { languageLine } from '../i18n/prompt';
import type { Lang } from '../i18n/lang';
import { countryName } from './borders';
// Planning day by day (Jarne, 26 Nov: a plan took 34 s of blank screen). First a quick skeleton (stops and
// where each night is) so the trip page opens in seconds; then each day's text is written separately and in
// parallel, and appears on the page as soon as it is ready.

export interface Skeleton {
  stops: { location: string; latitude: number; longitude: number; [k: string]: unknown }[];
  overnights: string[];
  totalCost: number;
  highlights: string[];
  tips: string[];
  /** Stops the traveller chose that lie far off the way from their start (viaStops.ts). */
  leftOut?: string[];
}

export interface DaySlot {
  time: string;
  activity: string;
  location: string;
  description: string;
  estimatedCost: number;
  notes: string;
}

export interface PlannedDay {
  day: number;
  overnight: string;
  morning: DaySlot;
  afternoon?: DaySlot;
  evening?: DaySlot;
  /** The places the text names, with coordinates: checked against the road (dayRoute.ts), never stored. */
  places?: { name: string; latitude: number; longitude: number }[];
}

const json = (text: string): Record<string, unknown> => {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('The plan came back without JSON');
  return JSON.parse(m[0]);
};

/** Planning notes the model writes for itself ("adjusted to ~420 km via E40/A3/A5", "ideal overnight after ~530 km"). */
const SCRATCH = /\badjust(ed|ing)?\b|ideal overnight|overnight after|\bdaily (limit|distance)|\bkm\s*(limit|\/\s*day)|~\s*\d+\s*km|\bvia\s+[AEMN]\d+\s*\//i;

/** A stop's text as the traveller may read it: the `reason` (the model's own planning note, live check 22 Dec) is
 * never kept, and a description that is a planning note is dropped. */
export function cleanStop(stop: Skeleton['stops'][number]): Skeleton['stops'][number] {
  const description = typeof stop.description === 'string' && !SCRATCH.test(stop.description) ? stop.description : '';
  return { ...stop, reason: '', description };
}

export function parseSkeleton(text: string, days: number): Skeleton {
  const o = json(text);
  const named = Array.isArray(o.overnights) ? (o.overnights as unknown[]).map(String) : [];
  const overnights = Array.from({ length: days }, (_, i) => named[i] ?? named[named.length - 1] ?? '');
  return {
    stops: Array.isArray(o.stops) ? (o.stops as Skeleton['stops']).map(cleanStop) : [],
    overnights,
    totalCost: Number(o.totalCost) || 0,
    highlights: Array.isArray(o.highlights) ? (o.highlights as unknown[]).map(String) : [],
    tips: Array.isArray(o.tips) ? (o.tips as unknown[]).map(String) : [],
    ...(Array.isArray(o.leftOut) && o.leftOut.length ? { leftOut: (o.leftOut as unknown[]).map(String) } : {}),
  };
}

export function dayPrompt(i: { day: number; from: string; to: string; destination: string; rules: string; style: string; priorities: string[]; lang?: Lang;
  /** The routed road of this day; null or left out on a day that stays. */
  road?: { km: number; hours: number; roads: string[]; /** The countries the whole trip passes. */ countries?: string[] } | null;
  /** What other days of the trip already do. */
  already?: string[];
  /** What is not allowed at places around this day (placeRules.ts). */
  localRules?: string;
  /** Written before and refused for these reasons. */
  fix?: string[];
}): string {
  const drive = i.from === i.to ? `stays around ${i.to} (no long drive)` : `drives from ${i.from} to ${i.to}`;
  const extra = [
    i.road
      ? `THE ROAD: this day's route is fixed: ${i.road.km} km, about ${i.road.hours} hours${i.road.roads.length ? `, over ${i.road.roads.join(', ')}` : ''}. ` +
        `Name no other road, pass or scenic route. Every stop on the way lies on this road between ${i.from} and ${i.to}, at most 10 km from it: ` +
        `nothing behind ${i.from}, beyond ${i.to} or in another direction, and the stops come in the order the road passes them.` +
        (i.road.countries?.length ? ` The trip passes only through ${i.road.countries.map(countryName).join(', ')}: no stop, lunch or border crossing in another country.` : '')
      : '',
    i.localRules ?? '',
    i.already?.length ? `ALREADY PLANNED on other days, so never plan these places again; choose other places: ${i.already.join('; ')}.` : '',
    'Never write a distance or driving time in any text: the page shows the real ones.',
    i.fix?.length ? `An earlier version of this day was refused. Write it without these mistakes: ${i.fix.join('. ')}.` : '',
  ].filter(Boolean).join('\n');
  return (
    `You plan Day ${i.day} of a road trip towards ${i.destination}. On this day the traveller ${drive} and sleeps in ${i.to}. ` +
    `Travel style: ${i.style}. Priorities: ${i.priorities.join(', ') || 'none given'}.\n\n${i.rules}\n${extra}\n\n` +
    'Keep text short: each "description" one sentence under 25 words, "notes" under 15 words or empty. ' +
    'Respond with ONLY one JSON object: {"morning": slot, "afternoon": slot, "evening": slot, "places": [{"name": string, "latitude": number, "longitude": number}]} where "places" lists every place the texts name and slot is ' +
    '{"time": string, "activity": string, "location": string, "description": string, "estimatedCost": number, "notes": string}. ' +
    `The evening is in ${i.to}.` +
    languageLine(i.lang)
  );
}

export function parseDay(text: string, day: number, overnight: string): PlannedDay {
  const o = json(text) as Partial<PlannedDay>;
  if (!o.morning) throw new Error(`Day ${day} came back without a morning`);
  const places = Array.isArray(o.places) ? o.places.filter((p) => p && typeof p.name === 'string' && typeof p.latitude === 'number' && typeof p.longitude === 'number') : [];
  return { day, overnight, morning: o.morning, afternoon: o.afternoon, evening: o.evening, ...(places.length ? { places } : {}) };
}

export function missingDays(days: number, have: number[]): number[] {
  const got = new Set(have);
  return Array.from({ length: days }, (_, i) => i + 1).filter((d) => !got.has(d));
}

/** Planning is over when every day has its text, or the writer recorded the days it could not write. */
export function planningDone(s: { days: number; have: number[]; failed?: number[] }): boolean {
  return missingDays(s.days, [...s.have, ...(s.failed ?? [])]).length === 0;
}

const STALE_MS = 5 * 60_000;

/** What the trip page is told: still writing, or done with these failed days. A plan still "writing" after
 * 5 minutes was cut short (a restart): its missing days count as failed so the page offers to try again. */
export function planningState(s: { planning?: boolean; createdAt: Date; now: Date; days: number; have: number[]; failed?: number[] }): { planning: boolean; failedDays: number[] } {
  if (s.planning !== true) return { planning: false, failedDays: s.failed ?? [] };
  if (s.now.getTime() - s.createdAt.getTime() < STALE_MS) return { planning: true, failedDays: [] };
  return { planning: false, failedDays: missingDays(s.days, s.have) };
}

const GEMS_FILL_MS = 10 * 60_000;

/** True while gems are still being added in the background (the town experiences, looked up while the days are
 * written), so the open trip page keeps its gem count fresh (live check 22 Dec: 9 gems on the page, 18 after a
 * reload). Done when the writer marked `gemsDone`; a trip older than 10 minutes without that mark is done too. */
export function gemsFilling(s: { planning: boolean; gemsEnabled?: boolean; gemsDone?: boolean; createdAt: Date; now: Date }): boolean {
  if (s.gemsEnabled === false) return false;
  if (s.planning) return true;
  if (s.gemsDone === true) return false;
  return s.now.getTime() - s.createdAt.getTime() < GEMS_FILL_MS;
}
