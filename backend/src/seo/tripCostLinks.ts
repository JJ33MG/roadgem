// The cost pages that belong to a ready-made road trip (26 Dec, proposal mkt-roadgem~7dabc77c): the drives that end in
// the town the trip starts in, and the countries it drives through. No cost page runs along a trip's own route, so a
// trip never claims one; a trip without a drive to its start (Cologne) shows only its countries.
import { COST_ROUTES } from './costRoutes';
import { COST_COUNTRIES, countryName, placeName, type CostLang } from './costPages';
import type { RoadTrip } from './roadTrips';

export interface TripCostLinks {
  /** The trip's first town, in the traveller's language. */
  town: string;
  toStart: { slug: string; from: string; to: string }[];
  countries: { slug: string; name: string }[];
}

export function tripCostLinks(t: Pick<RoadTrip, 'stops' | 'legs'>, lang: CostLang): TripCostLinks {
  const start = t.stops[0].name;
  const codes = new Set(t.legs.flatMap((l) => l.countries.map((c) => c.code)));
  return {
    town: placeName(start, lang),
    toStart: COST_ROUTES.filter((r) => (r.town ?? r.to) === start)
      .map((r) => ({ slug: r.slug, from: placeName(r.from, lang), to: placeName(r.to, lang) })),
    countries: COST_COUNTRIES.filter((c) => codes.has(c.code)).map((c) => ({ slug: c.slug, name: countryName(c.code, lang) })),
  };
}
