// A text that sends the traveller through a country the road does not pass (31 Dec, a real trip Split → Dubrovnik: "Cross
// briefly into Bosnia and Herzegovina at Neum … keep passport handy", while its road takes the Pelješac bridge and stays
// in Croatia). The countries come from the routed road and the borders shipped with the app: no API call.
import type { DaySlot, PlannedDay } from './dayByDay';
import { foldName } from './gemFilter';
import { countryAt, type LatLng } from './routeGems';

/** Every country the road passes: by its own line, and as its legs counted them. Empty when the road is not known. */
export function routeCountries(line: LatLng[], legs: { countries: { code: string }[] }[]): Set<string> {
  const out = new Set<string>();
  if (line.length < 2) return out;
  for (const p of line) { const c = countryAt(p); if (c) out.add(c); }
  for (const l of legs) for (const c of l.countries) if (c.code && c.code !== 'XX') out.add(c.code);
  return out;
}

// ---- Country names, in our six languages ----

/** Countries a road trip can wander into. Iceland, Malta and Cyprus have no land border ("Island" is a word, too). */
const CODES = 'BE NL DE FR ES IT AT CH CZ SI SK HU PL PT HR LU DK NO SE FI GR RO BG GB IE AD MC LI SM BA RS ME AL MK XK EE LV LT MD UA BY TR'.split(' ');
/** What people also write. */
const ALSO: Record<string, string[]> = {
  BA: ['Bosnia', 'Bosnië', 'Bosnie', 'Bosnien', 'Herzegovina', 'Bosnia and Herzegovina', 'Bosnia & Herzegovina', 'Bosnië en Herzegovina', 'Bosnia-Erzegovina', 'Bosnien-Herzegowina'],
  CZ: ['Czech Republic', 'Tsjechische Republiek', 'Tschechische Republik', 'République tchèque', 'República Checa', 'Repubblica Ceca'],
  NL: ['Holland', 'Hollande', 'Holanda', 'Olanda', 'The Netherlands'],
  GB: ['Great Britain', 'UK', 'England', 'Engeland', 'Angleterre', 'Inglaterra', 'Inghilterra', 'Scotland', 'Schotland', 'Schottland', 'Écosse', 'Escocia', 'Scozia', 'Northern Ireland', 'Noord-Ierland', 'Nordirland', 'Irlande du Nord', 'Irlanda del Norte', 'Irlanda del Nord'],
  MK: ['Macedonia', 'Macedonië', 'Macédoine', 'Mazedonien'],
};
/** Letters only, single spaces: "Bosnie-Herzégovine" → "bosnie herzegovine". Sentence marks stay. */
const plain = (s: string | undefined) => foldName(s ?? '').replace(/[’']/g, ' ').replace(/[-–—/&()]/g, ' ').replace(/\s+/g, ' ').trim();

const NAMES = new Map<string, string>();
for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
  const names = new Intl.DisplayNames(lang, { type: 'region' });
  for (const c of CODES) NAMES.set(plain(names.of(c) ?? c), c);
}
for (const [c, list] of Object.entries(ALSO)) for (const n of list) NAMES.set(plain(n), c);
const NAME = [...NAMES.keys()].sort((a, b) => b.length - a.length).join('|');
export const countryName = (code: string) => new Intl.DisplayNames('en', { type: 'region' }).of(code) ?? code;

// ---- Going there ----

/** Going, stopping or eating, as our texts say it (folded). */
const GO = [
  'cross|crosses|crossing|enter|entering|drive|driving|head|heading|continue|continuing|detour|pass|passing|dip|hop|slip|stop|stopping|lunch|swim|pause|break|visit',
  'steek|oversteken|rijd|rijdt|rijden|ga|vervolg|stop|stoppen|pauzeer|pauze|bezoek|omweg',
  'fahr|fahre|fahren|fahrt|uberquere|uberqueren|durchquere|durchqueren|weiter|halt|halte|halten|stopp|mittagessen|pause|besuch|besuche|besuchen|abstecher|umweg',
  'traversez|traverser|traversee|passez|passer|entrez|entrer|roulez|continuez|conduisez|arret|arretez|dejeuner|dejeunez|pause|detour|visitez',
  'cruza|cruzar|cruce|cruzando|atraviesa|atravesar|entra|entrar|conduce|conducir|sigue|continua|para|parada|almuerzo|almuerza|desvio|visita',
  'attraversa|attraversare|attraversate|entra|entrare|entrate|guida|guidate|prosegui|proseguite|continua|sosta|fermati|fermatevi|pranzo|pausa|deviazione|visita',
].join('|');
const CROSS = 'cross|crosses|crossing|enter|entering|visit|doorkruis|doorkruist|bezoek|durchquere|durchqueren|besuche|besuchen|uberqueren sie|traversez|traverser|visitez|cruza|cruzar|atraviesa|atravesar|visita|attraversa|attraversare|attraversate|visitate';
const INTO = 'into|through|via|in|across|to|naar|door|over|nach|durch|uber|en|au|aux|dans|vers|par|a|al|por|hacia|nel|nella|nei|per|attraverso|verso|in';
const ARTICLE = '(?:the|de|het|die|der|den|das|la|le|les|l|el|los|las|il|lo|gli|i)';
/** Looking at it, being near it, not going, or its past: never a drive through it. */
const NOT_GOING = 'view|views|viewpoint|overlooking|look|looks|looking|gaze|see|seeing|facing|towards|close|near|nearby|next|beside|gateway|ferry|ferries|train|trains|without|avoid|avoids|avoiding|bypass|bypasses|bypassing|instead|not|never|no|once|former|old|historic|similar'
  + '|uitzicht|zicht|uitkijk|kijk|richting|dichtbij|dicht|vlakbij|nabij|zonder|vermijd|vermijdt|omzeil|omzeilt|niet|geen|nooit|voormalige|oude|veerboot'
  + '|blick|aussicht|sicht|ausblick|schau|schauen|richtung|nahe|nah|unweit|ohne|vermeide|vermeiden|vermeidet|umgeht|umfahrt|nicht|kein|keine|nie|ehemalige|ehemaliger|alte|alter|fahre nach'
  + '|vue|vues|panorama|face|proche|pres|sans|evite|eviter|evitez|contourne|contournez|pas|jamais|ancien|ancienne'
  + '|vista|vistas|mirador|cerca|sin|evita|evitar|evitando|rodea|nunca|antiguo|antigua|frente'
  + '|veduta|panoramica|vicino|senza|evitare|evitate|aggira|non|mai|vecchio|vecchia|fronte';
const GAP = `(?:(?!\\b(?:${NOT_GOING})\\b)[^.!?;]){0,60}?`;
/** "Luxembourg Gardens", "la Suisse normande", "Monaco di Baviera": other places with a country's name. */
const OTHER = '(?! (?:gardens?|palace|gartens?|tuin|normande|saxonne|franconienne|di baviera|square|platz|road|street|house|pavilion|du nord|del nord|del norte)\\b)';
const GOES = new RegExp(`\\b(?:(?:${GO})\\b${GAP}\\b(?:${INTO}) (?:${ARTICLE} )?|(?:${CROSS}) (?:(?:briefly|kort|kurz|brievement|brevemente|quickly) )?(?:${ARTICLE} )?)(${NAME})\\b${OTHER}`, 'g');
const REFUSES = new RegExp(`\\b(?:${NOT_GOING})\\b`);
/** Said just before it: "without crossing into Bosnia". */
const NOT_BEFORE = /\b(without|avoid\w*|instead of|rather than|not|never|no need to|zonder|vermijd\w*|in plaats van|niet|ohne|vermeid\w*|statt|nicht|sans|evit\w*|plutot que|au lieu de|pas|sin|en lugar de|no|senza|invece di|non)\b[^.!?;,]{0,25}$/;
/** Crossing a border, without naming the country: wrong when the whole trip stays in one. */
const BORDER = /\b(border (crossing|control|check|post)s?|cross(ing)? the border|grensovergang\w*|grenscontrole\w*|de grens over|grens oversteken|grenzubergang\w*|grenzkontroll\w*|uber die grenze|passages? de (la )?frontiere|poste[- ]frontiere|(traversez|passez) la frontiere|pasos? fronterizos?|cruza\w* la frontera|control fronterizo|valic\w* di frontiera|attravers\w* (il confine|la frontiera)|controll\w* di frontiera)\b/;
/** The border crossing someone else has, or that this road avoids. */
const PAST = /\b(museum|museo|musee|cold war|kalter krieg|iron curtain|checkpoint charlie)\b/;

const sentences = (text: string) => (text ?? '').split(/(?<=[.!?;])\s+/).filter(Boolean);

/** The country a sentence sends the traveller to although the road does not pass it: its code, 'border' for a border
 * crossing on a trip that stays in one country, or null. */
function abroadIn(sentence: string, countries: Set<string>): string | null {
  const t = plain(sentence);
  for (const m of t.matchAll(GOES)) {
    const code = NAMES.get(m[1])!;
    if (NOT_BEFORE.test(t.slice(0, m.index))) continue;
    // Italians call Munich "Monaco".
    if (!countries.has(code) && !(code === 'MC' && countries.has('DE'))) return code;
  }
  return countries.size === 1 && BORDER.test(t) && !REFUSES.test(t) && !PAST.test(t) ? 'border' : null;
}

/** True when a text sends the traveller through a country outside these; never when they are unknown. */
export const goesAbroad = (text: string, countries: Set<string>): boolean =>
  countries.size > 0 && sentences(text).some((s) => abroadIn(s, countries) !== null);

/** The idea of a day trip from a town, in a highlight or a tip. */
const DAY_TRIP = /\b(day ?trips?|excursions?|daytrip|dagtocht\w*|daguitstap\w*|uitstap\w*|tagesausflug\w*|tagestour\w*|ausflug\w*|excursion(es)?|escapade|escapada|gita|gite|escursion\w*)\b/;
/** A highlight or tip that fits the countries of the trip. */
export const staysOnRoute = (text: string, countries: Set<string>): boolean => DAY_TRIP.test(plain(text)) || !goesAbroad(text, countries);

/** The country a slot's place is in, as its own label says ("Neum, Bosnia and Herzegovina"), when the road does not pass it. */
function placedAbroad(location: string, countries: Set<string>): string | null {
  const parts = (location ?? '').split(',');
  const code = parts.length > 1 ? NAMES.get(plain(parts[parts.length - 1])) : undefined;
  return code && !countries.has(code) ? code : null;
}

const SLOTS = ['morning', 'afternoon', 'evening'] as const;
const KM = 1 / 111;
/** The country of a point, only when it lies well inside it: near a border the writer's coordinates are too rough. */
function wellInside(p: LatLng): string | null {
  const here = countryAt(p);
  const d = 1.5 * KM;
  const e = d / Math.cos((p.lat * Math.PI) / 180);
  const land = [[d, 0], [-d, 0], [0, e], [0, -e]].map(([a, b]) => countryAt({ lat: p.lat + a, lng: p.lng + b })).filter((c) => c !== null);
  return here && land.every((c) => c === here) ? here : null;
}

/** Why a day leaves the countries of the road, in the words the writer gets; empty when it does not. */
export function abroadProblems(d: PlannedDay, countries: Set<string>): string[] {
  if (!countries.size) return [];
  const slots = SLOTS.flatMap((k) => (d[k] ? [d[k]!] : []));
  const where = new Set<string>();
  for (const s of slots) {
    const at = placedAbroad(s.location, countries);
    if (at) where.add(at);
    for (const x of [s.activity ?? '', ...sentences(s.description), ...sentences(s.notes)]) { const c = abroadIn(x, countries); if (c) where.add(c); }
  }
  const titles = slots.map((s) => plain(`${s.activity}. ${s.location}`));
  // A town named in a title without its country ("Lunch in Neum"), found by its place; a view of it is fine.
  const towns = (d.places ?? []).filter((p) => {
    const name = plain(p.name?.split(',')[0]);
    if (!name || !titles.some((t) => t.includes(name) && !REFUSES.test(t))) return false;
    const c = wellInside({ lat: p.latitude, lng: p.longitude });
    return c !== null && !countries.has(c);
  }).map((p) => p.name);
  if (!where.size && !towns.length) return [];
  const named = [...towns, ...[...where].filter((c) => c !== 'border').map(countryName)];
  return [`the route stays in ${[...countries].map(countryName).join(', ')}: ${named.length ? `it does not pass ${named.join(', ')}, so plan nothing there` : 'it crosses no border'} and name no border crossing`];
}

/** A day without what lies in another country (what a second attempt still gets wrong is left out): such sentences go,
 * and a slot placed there becomes the town of the night. */
export function dropAbroad(day: PlannedDay, countries: Set<string>, base = day.overnight): PlannedDay {
  if (!countries.size) return day;
  const out = { ...day };
  for (const k of SLOTS) {
    const s = day[k];
    if (!s) continue;
    const alone: PlannedDay = { ...day, morning: s, afternoon: undefined, evening: undefined };
    if (!abroadProblems(alone, countries).length) continue;
    const titleOnly: PlannedDay = { ...alone, morning: { ...s, description: '', notes: '' } };
    if (abroadProblems(titleOnly, countries).length) {
      out[k] = { ...s, activity: base.split(',')[0].trim(), location: base, description: '', notes: '', estimatedCost: 0 } as DaySlot;
      continue;
    }
    // Once the crossing is gone, a passport or border left in the notes would puzzle.
    const clean = (text: string) => sentences(text).filter((x) => abroadIn(x, countries) === null && !(BORDER.test(plain(x)) && !REFUSES.test(plain(x)))).join(' ');
    out[k] = { ...s, description: clean(s.description), notes: clean(s.notes) };
  }
  return out;
}
