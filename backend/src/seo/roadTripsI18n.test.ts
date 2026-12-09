import { describe, expect, it } from 'vitest';
import { ROAD_TRIPS, roadTripView, type RoadTrip } from './roadTrips';
import { ROAD_TRIP_TEXT, localizeRoadTrip } from './roadTripsI18n';

const OTHER = ['nl', 'fr', 'de', 'es', 'it'] as const;

/** The numbers in a text, decimal commas read as points: "24,5 km" and "24.5 km" are the same fact. */
const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.')).sort();

/** Every text of a trip, in a fixed order, so English and a translation can be compared one by one. */
const texts = (t: Pick<RoadTrip, 'title' | 'tagline' | 'intro' | 'season' | 'stops' | 'tips' | 'notCovered'>) => [
  t.title, t.tagline, t.intro, t.season,
  ...t.stops.flatMap((s) => [s.name, ...s.gems.flatMap((g) => [g.name, g.why])]),
  ...t.tips,
  ...(t.notCovered ? [t.notCovered] : []),
];

describe('ready-made road trips in every language (QA 9 Dec, S13: the pages stayed English)', () => {
  for (const trip of ROAD_TRIPS) {
    for (const lang of OTHER) {
      it(`${trip.slug} has a full ${lang} text with the same stops, gems, tips and numbers`, () => {
        const tr = ROAD_TRIP_TEXT[trip.slug]?.[lang];
        expect(tr).toBeDefined();
        expect(tr!.stops.length).toBe(trip.stops.length);
        tr!.stops.forEach((s, i) => expect(s.gems.length).toBe(trip.stops[i].gems.length));
        expect(tr!.tips.length).toBe(trip.tips.length);
        expect(Boolean(tr!.notCovered)).toBe(Boolean(trip.notCovered));
        const en = texts(trip);
        const other = texts(localizeRoadTrip(trip, lang));
        expect(other.filter((x) => !x.trim())).toEqual([]);
        // Same facts: every number of the English text, no more and no less.
        expect(other.map(numbers)).toEqual(en.map(numbers));
        // Really translated: the title, tagline, intro and the tips differ from English.
        for (const k of ['title', 'tagline', 'intro'] as const) expect(tr![k]).not.toBe(trip[k]);
        tr!.tips.forEach((x, i) => expect(x).not.toBe(trip.tips[i]));
      });
    }
  }

  it('shows a trip in the chosen language and keeps the facts that are not text', () => {
    const fjords = ROAD_TRIPS.find((t) => t.slug === 'norway-fjords-campervan')!;
    const de = localizeRoadTrip(fjords, 'de');
    expect(de.title).toMatch(/Fjord/);
    expect(de.title).not.toBe(fjords.title);
    expect(de.days).toBe(fjords.days);
    expect(de.legs).toEqual(fjords.legs);
    expect(de.stops.map((s) => s.country)).toEqual(fjords.stops.map((s) => s.country));
    expect(de.stops.map((s) => s.nights)).toEqual(fjords.stops.map((s) => s.nights));
  });

  it('keeps the English place name of every stop for the planner link', () => {
    const xmas = ROAD_TRIPS[0];
    const de = localizeRoadTrip(xmas, 'de');
    expect(de.stops[0].name).toBe('Köln');
    expect(de.stops[0].place).toBe('Cologne');
    expect(localizeRoadTrip(xmas, 'en').stops[0].place).toBe('Cologne');
  });

  it('falls back to English for English, an unknown language or a trip without a translation', () => {
    const fjords = ROAD_TRIPS[1];
    expect(localizeRoadTrip(fjords, 'en').title).toBe(fjords.title);
    expect(localizeRoadTrip(fjords, 'xx').title).toBe(fjords.title);
    const unknown: RoadTrip = { ...fjords, slug: 'not-translated-yet' };
    const out = localizeRoadTrip(unknown, 'fr');
    expect(out.title).toBe(fjords.title);
    expect(out.tips).toEqual(fjords.tips);
  });

  it('falls back to English field by field when a translation is incomplete', () => {
    const fjords = ROAD_TRIPS[1];
    const partial = { [fjords.slug]: { fr: { ...ROAD_TRIP_TEXT[fjords.slug]!.fr!, tips: ['only one'] } } };
    const out = localizeRoadTrip(fjords, 'fr', partial);
    expect(out.title).toBe(ROAD_TRIP_TEXT[fjords.slug]!.fr!.title);
    expect(out.tips).toEqual(fjords.tips);
  });

  it('gives the page view in the language, costs unchanged, warnings with their country', () => {
    const tuscany = ROAD_TRIPS[2];
    const en = roadTripView(tuscany);
    const it_ = roadTripView(tuscany, 'it');
    expect(it_.title).toBe(ROAD_TRIP_TEXT[tuscany.slug]!.it!.title);
    expect(it_.costs).toEqual(en.costs);
    expect(it_.wholeTrip).toBe(en.wholeTrip);
    expect(en.costs.warningCountries).toEqual(['IT']);
  });
});
