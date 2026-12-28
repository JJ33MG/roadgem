// Gems for every day of a trip (Jarne, 26 Nov): each day gets its own, from that day's road or, on a day
// spent in one town, from around that town. A place without a photo never becomes a gem.
import type { Attribution, CommonsPhoto } from './commonsPhoto';
import { outsideTrip, hiddenFirst, tripCountries } from './gemTruth';
import { kmBetween, nearLine, pickGems, samplePoints, toGem, withinEnds, type LatLng, type PlaceCandidate, type RoadLine, type RouteGem, type Stop } from './routeGems';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(',')[0].trim();

/** For each day, the index of the stop where the traveller sleeps (as the page works it out). */
export function nightIndexes(stops: { location: string }[], overnights: string[], days: number): number[] {
  const last = Math.max(0, stops.length - 1);
  return Array.from({ length: days }, (_, i) => {
    const named = fold(overnights[i] ?? '');
    const hit = named ? stops.findIndex((st) => { const f = fold(st.location); return !!f && (f.startsWith(named) || named.startsWith(f)); }) : -1;
    return hit >= 0 ? hit : Math.min(i + 1, last);
  });
}

const nearest = (line: LatLng[], p: LatLng) => line.reduce((best, q, i) => (kmBetween(q, p) < kmBetween(line[best], p) ? i : best), 0);

/** Points around a town (the town and four about 10 km away), for a day spent there. */
const around = (p: LatLng): LatLng[] => [p, { lat: p.lat + 0.09, lng: p.lng }, { lat: p.lat - 0.09, lng: p.lng }, { lat: p.lat, lng: p.lng + 0.13 }, { lat: p.lat, lng: p.lng - 0.13 }];

type DayGem = RouteGem & { day: number; photoCredit?: string; photoAttribution?: Attribution };

export async function findDayGems(o: {
  road: RoadLine;
  /** The trip's stops; a label ("Cannes, France") names the town and its country. */
  stops: Stop[];
  /** Per day, the index of tonight's stop (nightIndexes). */
  nights: number[];
  perDay: number;
  at: (p: LatLng) => Promise<PlaceCandidate[]>;
  /** A photo for a place Google gave none for (Wikimedia Commons); null when there is none. */
  photo?: (c: PlaceCandidate) => Promise<CommonsPhoto | null>;
}): Promise<DayGem[]> {
  const photoOf = async (c: PlaceCandidate): Promise<Partial<CommonsPhoto> | null> => {
    if (c.photoRef?.startsWith('places/')) return { photoUrl: toGem(c).photoUrl };
    const commons = (await o.photo?.(c).catch(() => null)) ?? null;
    if (commons) return commons;
    // An older Google photo reference: the photo looked up again by its place (9 Dec QA: fall back to Google's).
    return c.photoRef ? { photoUrl: toGem(c).photoUrl } : null;
  };
  const used = new Set<string>();
  const out: DayGem[] = [];
  // Only the countries the trip passes through (18 Dec: Monaco on a France-only trip).
  const countries = tripCountries(o.road, o.stops);
  const line = o.road.points.length > 1 ? o.road.points : o.stops;
  for (let d = 1; d <= o.nights.length; d++) {
    const a = o.stops[d === 1 ? 0 : o.nights[d - 2]];
    const b = o.stops[o.nights[d - 1]];
    if (!a || !b) continue;
    const driving = kmBetween(a, b) > 15;
    let segment: LatLng[] = [b];
    let points = around(b);
    if (driving) {
      const [i, j] = [nearest(line, a), nearest(line, b)].sort((x, y) => x - y);
      segment = line.slice(i, j + 1);
      if (segment.length < 2) segment = [a, b];
      points = samplePoints(segment, 40, 8);
    }
    const found = (await Promise.all(points.map((p) => o.at(p).catch(() => [] as PlaceCandidate[])))).flat();
    const allowed = found.filter((c) => !used.has(c.placeId) && !outsideTrip(c, countries));
    const fresh = driving ? withinEnds(allowed, segment) : allowed;
    // Close to the road (or the town) first, then wider; each needs a photo (Google's, else Commons).
    const near = [...pickGems(nearLine(fresh, segment, driving ? 15 : 20), o.perDay * 4, !driving), ...pickGems(nearLine(fresh, segment, 35), o.perDay * 4, !driving)];
    // Hidden gems before the famous sights of the towns (18 Dec: Rothenburg's gates and Würzburg's Court Garden);
    // the famous ones stay behind them so a day is never empty.
    const ranked = hiddenFirst(near, { stops: o.stops, pool: fresh });
    let taken = 0;
    for (const c of ranked) {
      if (taken >= o.perDay) break;
      if (used.has(c.placeId)) continue;
      const pic = await photoOf(c);
      if (!pic) continue;
      used.add(c.placeId);
      out.push({ ...toGem(c), ...pic, day: d });
      taken++;
    }
  }
  return out;
}
