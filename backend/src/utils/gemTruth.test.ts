import { describe, expect, it } from 'vitest';
import { famousGem, outsideTrip, tripCountries } from './gemTruth';
import { servesRatherThanSight, stayRatherThanSight } from './gemFilter';
import { findDayGems } from './dayGems';
import { pickGems, qualifies, toGem, type PlaceCandidate } from './routeGems';

// Four real problems in live trips (18 Dec 2026). The fixtures below are the places as the gem library
// held them (name, rating, reviews, address, coordinates); Google types as Places (New) gives them.
const place = (p: Partial<PlaceCandidate> & { placeId: string }): PlaceCandidate => ({
  name: p.placeId, rating: 4.7, reviews: 300, address: '', lat: 0, lng: 0, types: ['tourist_attraction'], photoRef: `places/${p.placeId}/photos/p`, ...p,
});

const lesCedres = place({
  placeId: 'cedres', name: 'Les Cèdres - Bertrand Frères', rating: 4.9, reviews: 1113, address: '25 Rue Henri Machon, Granges-les-Beaumont',
  lat: 45.0502255, lng: 4.9837937, types: ['french_restaurant', 'restaurant', 'food', 'tourist_attraction', 'point_of_interest', 'establishment'],
});
const monaco = place({
  placeId: 'monaco', name: 'Panoramic view of Monaco', rating: 4.9, reviews: 470, address: '32 Rue des Remparts, Monaco',
  lat: 43.7318259, lng: 7.4236159, types: ['tourist_attraction', 'point_of_interest'],
});
const spitalGate = place({
  placeId: 'spital', name: 'Spital Gate', rating: 4.8, reviews: 864, address: 'Spitalgasse 55, Rothenburg ob der Tauber',
  lat: 49.3710158, lng: 10.1811139, types: ['historical_landmark', 'tourist_attraction'],
});
const courtGarden = place({
  placeId: 'hofgarten', name: 'Court Garden', rating: 4.8, reviews: 3147, address: 'Residenzpl. 2, Würzburg-Altstadt',
  lat: 49.7917215, lng: 9.9383292, types: ['garden', 'tourist_attraction'],
});
const oldTown = place({
  placeId: 'altstadt', name: 'Rothenburg ob der Tauber historic old town', rating: 4.8, reviews: 154, address: 'Ansbacher Str. 21, Rothenburg ob der Tauber',
  lat: 49.3772483, lng: 10.179007, types: ['historical_landmark', 'tourist_attraction'],
});
const wall = place({
  placeId: 'wall', name: 'Stadtmauer Rothenburg', rating: 4.8, reviews: 839, address: 'Röderschütt, Rothenburg ob der Tauber',
  lat: 49.3802302, lng: 10.1820895, types: ['historical_landmark', 'tourist_attraction'],
});
// Lesser-known places around Rothenburg, outside the walls.
const detwang = place({
  placeId: 'detwang', name: 'St. Peter und Paul Detwang', rating: 4.7, reviews: 210, address: 'Detwang 1, Rothenburg ob der Tauber',
  lat: 49.3874, lng: 10.1612, types: ['church', 'place_of_worship', 'tourist_attraction'],
});
const toppler = place({
  placeId: 'toppler', name: 'Taubertal Wanderweg', rating: 4.6, reviews: 140, address: 'Taubertalweg, Rothenburg ob der Tauber',
  lat: 49.36, lng: 10.165, types: ['hiking_area', 'tourist_attraction'],
});
const wurzburg = { lat: 49.7944, lng: 9.9294, label: 'Würzburg, Germany' };
const rothenburg = { lat: 49.3754, lng: 10.1796, label: 'Rothenburg ob der Tauber, Germany' };

describe('category truth: a place is only filed as what its own Google types say (18 Dec)', () => {
  it('a restaurant is no road gem, even when Google also calls it an attraction (Les Cèdres, "viewpoint" with a kitchen photo)', () => {
    expect(qualifies(lesCedres)).toBe(false);
    expect(qualifies({ ...lesCedres, types: ['cafe', 'food', 'tourist_attraction'] })).toBe(false);
    expect(qualifies({ ...lesCedres, types: ['bar', 'park'] })).toBe(false);
    expect(qualifies({ ...lesCedres, types: ['lodging', 'tourist_attraction'] })).toBe(false);
  });
  it('a real sight with a café or restaurant inside stays a gem, filed as the sight', () => {
    const museum = { ...lesCedres, name: 'Musée de la Soie', types: ['museum', 'cafe', 'tourist_attraction'] };
    expect(qualifies(museum)).toBe(true);
    expect(toGem(museum).category).toBe('culture');
  });
  it('a plain "tourist attraction" is only a viewpoint when its name says it is a view', () => {
    expect(toGem(place({ placeId: 'a', name: 'Belvédère du Pont du Diable' })).category).toBe('viewpoint');
    expect(toGem(place({ placeId: 'b', name: 'Aussichtspunkt Engelsberg' })).category).toBe('viewpoint');
    expect(toGem(place({ placeId: 'c', name: 'Le Suquet, quartier historique de Cannes' })).category).toBe('other');
    expect(toGem(courtGarden).category).toBe('nature');
    expect(toGem(place({ placeId: 'd', name: 'Tour de la Castre', types: ['observation_deck'] })).category).toBe('viewpoint');
  });
});

describe('country fence: a gem lies in a country the trip passes through (18 Dec: Monaco on a France-only trip)', () => {
  const road = { points: [], encoded: '', legs: [{ km: 150, hours: 2, countries: [{ code: 'FR', km: 150 }] }] };
  const stops = [{ lat: 43.5528, lng: 7.0174, label: 'Cannes, France' }, { lat: 43.7102, lng: 7.262, label: 'Nice, France' }];

  it('knows the trip\'s countries from its legs and its stops', () => {
    expect([...tripCountries(road, stops)]).toEqual(['FR']);
    expect([...tripCountries({ ...road, legs: [] }, [{ lat: 46.0569, lng: 14.5058, label: 'Ljubljana' }])]).toEqual(['SI']);
  });
  it('drops a place in another country, by its coordinates or its address', () => {
    const fr = tripCountries(road, stops);
    expect(outsideTrip(monaco, fr)).toBe(true);
    expect(outsideTrip({ ...monaco, lat: 43.7, lng: 7.27 }, fr)).toBe(true); // address still says Monaco
    expect(outsideTrip(place({ placeId: 'e', name: 'Fort du Mont Alban', address: 'Nice', lat: 43.7, lng: 7.3 }), fr)).toBe(false);
  });
  it('drops a place whose name is about another country of the coast (a French spot named for Monaco)', () => {
    expect(outsideTrip({ ...monaco, address: 'La Turbie', lat: 43.745, lng: 7.4 }, tripCountries(road, stops))).toBe(true);
    expect(outsideTrip({ ...monaco, address: 'La Turbie', lat: 43.745, lng: 7.4 }, new Set(['FR', 'MC']))).toBe(false);
  });
  it('fences nothing when the trip\'s countries are unknown', () => {
    expect(outsideTrip(monaco, new Set())).toBe(false);
  });
  it('the day gems of a Cannes -> Nice day never show Monaco', async () => {
    const fort = place({ placeId: 'fort', name: 'Fort du Mont Alban', address: 'Nice', lat: 43.7, lng: 7.3 });
    const gems = await findDayGems({ road: { ...road, points: stops }, stops, nights: [1], perDay: 2, at: async () => [monaco, fort] });
    expect(gems.map((g) => g.placeId)).toEqual(['fort']);
  });
});

describe('hiddenness: lesser-known places nearby before the famous sights in town (18 Dec: Rothenburg, Würzburg)', () => {
  const ctx = { stops: [wurzburg, rothenburg] };
  it('a sight in the town centre, an old town, a place named after the town or a crowded one is famous', () => {
    expect(famousGem(spitalGate, ctx)).toBe(true); // 0.7 km from the centre
    expect(famousGem(courtGarden, ctx)).toBe(true); // Würzburg-Altstadt, 3,147 reviews
    expect(famousGem(oldTown, ctx)).toBe(true);
    expect(famousGem(wall, ctx)).toBe(true);
    expect(famousGem(place({ placeId: 'x', name: 'Dinkelsbühl historic old town', reviews: 4331, lat: 49.0692749, lng: 10.3191203 }), { stops: [] })).toBe(true);
    expect(famousGem(place({ placeId: 'y', name: 'Le Suquet, quartier historique de Cannes', lat: 43.55, lng: 7.01 }), { stops: [] })).toBe(true);
  });
  it('a quiet place outside the walls is hidden', () => {
    expect(famousGem(detwang, ctx)).toBe(false);
    expect(famousGem(toppler, ctx)).toBe(false);
  });
  it('the review ceiling follows the area: 900 reviews is famous among village sights, not among a busy region\'s', () => {
    const quiet = Array.from({ length: 6 }, (_, i) => place({ placeId: `q${i}`, reviews: 120, lat: 49 + i / 10, lng: 11 }));
    const busy = Array.from({ length: 6 }, (_, i) => place({ placeId: `b${i}`, reviews: 1400, lat: 49 + i / 10, lng: 11 }));
    const c = place({ placeId: 'c', reviews: 1200, lat: 48.5, lng: 11 });
    expect(famousGem(c, { stops: [], pool: quiet })).toBe(true);
    expect(famousGem(c, { stops: [], pool: busy })).toBe(false);
  });

  it('days spent in Rothenburg show the quiet places nearby first, the famous sights only to fill up', async () => {
    const lib = [oldTown, wall, spitalGate, detwang, toppler];
    const gems = await findDayGems({ road: { points: [], encoded: '', legs: [] }, stops: [wurzburg, rothenburg], nights: [1, 1], perDay: 1, at: async () => lib });
    expect(gems.map((g) => g.placeId)).toEqual(['detwang', 'toppler']);
  });
  it('the Würzburg -> Rothenburg drive skips the Court Garden in Würzburg for a quiet place on the way', async () => {
    const road = { points: [wurzburg, { lat: 49.58, lng: 10.05 }, rothenburg], encoded: '', legs: [] };
    const onTheWay = place({ placeId: 'quiet', name: 'Kunigundenkapelle', reviews: 180, lat: 49.58, lng: 10.06, types: ['church', 'tourist_attraction'] });
    const gems = await findDayGems({ road, stops: [wurzburg, rothenburg], nights: [1], perDay: 1, at: async () => [courtGarden, onTheWay] });
    expect(gems.map((g) => g.placeId)).toEqual(['quiet']);
  });
  it('never leaves a day empty: with only famous sights around, they still fill the day', async () => {
    const gems = await findDayGems({ road: { points: [], encoded: '', legs: [] }, stops: [wurzburg, rothenburg], nights: [1], perDay: 2, at: async () => [spitalGate, wall] });
    expect(gems).toHaveLength(2);
  });
  it('pickGems alone still picks by rating (the library and other callers are unchanged)', () => {
    expect(pickGems([detwang, spitalGate], 2).map((c) => c.placeId)).toEqual(['spital', 'detwang']);
  });
});

describe('stays and private venues are no road gems (19 Dec: "Řehenický Dvorek", a glamping garden with a sauna, as "nature")', () => {
  // Day 1 of Prague -> Český Krumlov. Google files it as a park/garden; its name and photo say farmstead and stay.
  const dvorek = place({
    placeId: 'dvorek', name: 'Řehenický Dvorek', rating: 5.0, reviews: 47, address: 'Řehenice, Czechia',
    lat: 49.8794, lng: 14.6567, types: ['park', 'tourist_attraction', 'point_of_interest', 'establishment'],
  });
  it('the case itself: refused by its name, and by its Google types when they say stay, sauna or venue', () => {
    expect(stayRatherThanSight(dvorek)).toBe(true);
    expect(qualifies(dvorek)).toBe(false);
    for (const t of ['campground', 'rv_park', 'spa', 'sauna', 'wellness_center', 'event_venue', 'farm', 'cottage', 'farmstay']) {
      expect(qualifies({ ...dvorek, name: 'Zahrada u lesa', types: [t, 'park', 'tourist_attraction'] }), t).toBe(false);
    }
  });
  it('a kennel or a farm is no gem (23 Dec: Dublin -> Cliffs of Moher showed "Longhill Dog Kennels & Cattery" as nature)', () => {
    for (const name of ['Longhill Dog Kennels & Cattery', 'Lough Avalla Farm', 'Hundepension Waldblick', 'Dierenpension De Vlinder', 'Paws Pet Hotel']) {
      expect(qualifies(place({ placeId: name, name, types: ['point_of_interest', 'establishment'] })), name).toBe(false);
    }
    for (const t of ['pet_boarding_service', 'pet_care', 'pet_store', 'veterinary_care', 'animal_shelter']) {
      expect(qualifies(place({ placeId: t, name: 'Green Meadow', types: [t, 'park'] })), t).toBe(false);
    }
    // a farm that is first a sight stays a gem
    expect(qualifies(place({ placeId: 'farmmus', name: 'Ulster Folk Farm Museum', types: ['museum', 'tourist_attraction'] }))).toBe(true);
  });
  it('the same kind of place under other names and languages', () => {
    for (const name of [
      'Glamping Šumava', 'Ferienwohnung Am Moorsee', 'Erlebnishof Sonnenwiese', 'Wellness & Sauna Resort Lipno', 'Penzion U Vltavy',
      'Apartmány Pod Hradem', 'Chambres d\'hôtes Le Clos Fleuri', 'Agriturismo Il Poggio', 'Jurta pod Kletí', 'Svatební statek Hořice',
      'Boerderij De Hoeve B&B', 'Forest Retreat & Yurts', 'Hotel Krumlov Garden',
    ]) {
      expect(qualifies(place({ placeId: name, name, types: ['park', 'tourist_attraction'] })), name).toBe(false);
    }
  });
  it('real sights still pass: a nature reserve, a castle with a hotel, a public park, a French "hôtel" mansion', () => {
    const reserve = place({ placeId: 'reserve', name: 'Přírodní rezervace Žofínský prales', types: ['park', 'natural_feature', 'tourist_attraction'] });
    expect(qualifies(reserve)).toBe(true);
    expect(toGem(reserve).category).toBe('nature');
    const castleHotel = place({ placeId: 'castle', name: 'Zámek Hrubá Skála', types: ['castle', 'historical_landmark', 'resort_hotel', 'tourist_attraction'] });
    expect(stayRatherThanSight(castleHotel)).toBe(false);
    expect(servesRatherThanSight(castleHotel.types)).toBe(false);
    expect(qualifies(castleHotel)).toBe(true);
    expect(qualifies({ ...castleHotel, name: 'Schlosshotel Hrubá Skála' })).toBe(true);
    const park = place({ placeId: 'park', name: 'Stromovka', types: ['park', 'tourist_attraction'] });
    expect(qualifies(park)).toBe(true);
    expect(qualifies(place({ placeId: 'sully', name: 'Hôtel de Sully', types: ['tourist_attraction'] }))).toBe(true);
    expect(qualifies(place({ placeId: 'dieu', name: 'Hôtel-Dieu de Beaune', types: ['tourist_attraction'] }))).toBe(true);
  });
});
