// Gems that keep RoamGem's promise (18 Dec, four problems in live trips): a gem lies in a country the trip passes
// through, and a hidden gem is a lesser-known place near the road or the town, not the famous sight in the town
// centre. Only data already fetched is used (Google's rating, reviews, types, address and coordinates; borders shipped
// with the app): no extra API call.
import { foldName } from './gemFilter';
import { countriesNamed, countryAt, countryOfAddress, countryOfStop, kmBetween, type LatLng, type PlaceCandidate, type RoadLine, type Stop } from './routeGems';

/** The countries a trip passes through: every country its legs drive through and every stop's country. */
export function tripCountries(road: Pick<RoadLine, 'legs'>, stops: Stop[]): Set<string> {
  const out = new Set<string>();
  for (const leg of road.legs) for (const c of leg.countries) if (c.code && c.code !== 'XX') out.add(c.code);
  for (const s of stops) {
    for (const c of [countryOfStop(s), countryAt(s)]) if (c) out.add(c);
  }
  return out;
}

/** True when a place lies outside the trip's countries (by its coordinates or its address), or its name is about
 * another country ("Panoramic view of Monaco" on a France-only trip). Fences nothing when the countries are unknown. */
export function outsideTrip(c: Pick<PlaceCandidate, 'name' | 'address' | 'lat' | 'lng'>, countries: Set<string>): boolean {
  if (!countries.size) return false;
  const here = [countryAt(c), countryOfAddress(c.address ?? '')].filter((x): x is string => !!x);
  if (here.some((x) => !countries.has(x))) return true;
  return countriesNamed(c.name).some((x) => !countries.has(x));
}

/** Within this distance of a stop's centre a sight is the town's own landmark, not a gem nearby. */
export const TOWN_KM = 1.5;
/** The review ceiling of a hidden gem lies between these, by how busy the area is. */
const CEILING_MIN = 1000;
const CEILING_MAX = 2500;

// An old town or a historic quarter is the town itself, not a place in it.
const OLD_TOWN = /\b(old ?town|old city|historic (old town|city cent(er|re)|cent(er|re)|district|quarter)|altstadt|historische altstadt|vieille ville|vieux[- ](quartier|port|bourg|village|centre)|centre historique|quartier historique|cite medievale|centro storico|citta vecchia|centro historico|casco (antiguo|historico|viejo)|ciudad vieja|oude (stad|binnenstad)|historische binnenstad|binnenstad|stare miasto|stare mesto|stary rynek|gamla stan|gamlebyen|vanha kaupunki)\b/;

/** The words of a stop's town that name it ("Rothenburg ob der Tauber, Germany" -> rothenburg, tauber). */
const TOWN_PARTS = new Set('saint sainte sankt sint santa santo santiago grand grande gross grosse klein neue ober unter nieder mont monte port porto castel castello villa ville lake lago city nord north south east west bourg'.split(' '));
const townWords = (label: string) => foldName(label.split(',')[0] ?? '').split(/[^a-z]+/).filter((w) => w.length >= 4 && !TOWN_PARTS.has(w));

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

export type FameContext = {
  /** The trip's stops: their centres and town names. */
  stops: (LatLng & { label?: string })[];
  /** The places found around, to set the review ceiling by how busy the area is. */
  pool?: Pick<PlaceCandidate, 'reviews'>[];
};

/** The review count above which a place counts as famous here: three times the area's median, within 1,000-2,500. */
export function reviewCeiling(pool?: Pick<PlaceCandidate, 'reviews'>[]): number {
  if (!pool?.length) return CEILING_MAX;
  return Math.min(CEILING_MAX, Math.max(CEILING_MIN, 3 * median(pool.map((p) => p.reviews))));
}

/** True when a place is a famous sight rather than a hidden gem: crowded for its area, in a stop's town centre,
 * an old town, or named after the stop's town ("Stadtmauer Rothenburg"). */
export function famousGem(c: PlaceCandidate, ctx: FameContext, ceiling = reviewCeiling(ctx.pool)): boolean {
  if (c.reviews > ceiling) return true;
  const name = foldName(c.name);
  if (OLD_TOWN.test(name)) return true;
  // Google's address names the old-town district ("Residenzpl. 2, Würzburg-Altstadt").
  if (/\baltstadt\b|\bcentre[- ]ville\b|\bcentro storico\b|\bcentro historico\b/.test(foldName(c.address ?? ''))) return true;
  const nameWords = new Set(name.split(/[^a-z]+/));
  for (const s of ctx.stops) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    if (kmBetween(s, c) < TOWN_KM) return true;
    if (s.label && townWords(s.label).some((w) => nameWords.has(w))) return true;
  }
  return false;
}

/** Hidden gems first, famous sights after them (still there to fill a day); the order within each kept. */
export function hiddenFirst<T extends PlaceCandidate>(cands: T[], ctx: FameContext): T[] {
  const ceiling = reviewCeiling(ctx.pool);
  const famous = cands.map((c) => famousGem(c, ctx, ceiling));
  return [...cands.filter((_, i) => !famous[i]), ...cands.filter((_, i) => famous[i])];
}
