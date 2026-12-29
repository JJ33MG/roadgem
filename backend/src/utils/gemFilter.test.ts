import { describe, expect, it } from 'vitest';
import { embarrassingGem } from './gemFilter';
import { pickGems, qualifies, type PlaceCandidate } from './routeGems';
import { verifiedExperience } from './experiences';

const cand = (p: Partial<PlaceCandidate>): PlaceCandidate => ({
  placeId: 'x', name: 'X', rating: 4.6, reviews: 300, address: 'Somewhere', lat: 61, lng: 7, types: ['tourist_attraction'], photoRef: null, ...p,
});

// Launch QA 9 Dec (S10): gems that made RoamGem look silly.
describe('embarrassingGem (QA 9 Dec, S10)', () => {
  it.each([
    ['Slettholen motocross', ['park', 'tourist_attraction']],
    ['Näköalapaikka', ['tourist_attraction']],
    ['Olden', ['locality', 'political', 'tourist_attraction']],
    ['Frida Kahlo Ausstellung', ['museum', 'tourist_attraction']],
    ['Gameorama Toy Museum', ['museum', 'tourist_attraction']],
  ])('drops "%s" (the QA examples)', (name, types) => {
    expect(embarrassingGem({ name, types })).toBe(true);
  });

  it.each([
    'Kartbahn Hockenheim', 'Go-Karting Oslo', 'Race Track Zandvoort', 'Speedway Arena', 'Shooting range Lillehammer', 'Golf Driving Range Garda',
    'Van Gogh Exhibition', 'Expo Bergen', 'Jazz Festival Molde', 'Sonderausstellung Klimt', 'Tentoonstelling Escher',
    'Spielzeugmuseum Salzburg', 'Speelgoedmuseum', 'Arcade Hall', 'Escape Room Bergen', 'Paintball Arena', 'Bowling Center',
  ])('drops sports tracks, temporary shows and toy or game venues: %s', (name) => {
    expect(embarrassingGem({ name, types: ['tourist_attraction'] })).toBe(true);
  });

  it.each([
    'Viewpoint', 'Aussichtspunkt', 'Utsiktspunkt', 'Näköalapaikka', 'Uitzichtpunt', 'Belvédère', 'Mirador', 'Belvedere', 'Parking', 'Rastplatz',
    'Parkplatz', 'Rasteplass', 'Point de vue', 'Scenic viewpoint', 'Aussichtspunkt Parkplatz', 'Utsikten', 'Lookout', 'Picnic area', '  viewpoint 2 ',
  ])('drops a name that is only generic words: "%s"', (name) => {
    expect(embarrassingGem({ name, types: ['tourist_attraction'] })).toBe(true);
  });

  it.each(['Stegastein viewpoint', 'Mirador de Ses Barques', 'Belvedere di Sighignola', 'Dalsnibba Aussichtspunkt', 'Kröller-Müller Museum', 'Briksdalsbreen', 'Castel Toblino'])(
    'keeps a real, named place: %s',
    (name) => {
      expect(embarrassingGem({ name, types: ['tourist_attraction'] })).toBe(false);
    },
  );

  it('drops places Google types as a town, a sports venue or an arcade', () => {
    for (const t of ['locality', 'administrative_area_level_3', 'go_karting_venue', 'video_arcade', 'amusement_center', 'bowling_alley', 'golf_course', 'casino']) {
      expect(embarrassingGem({ name: 'Somename', types: ['tourist_attraction', t] })).toBe(true);
    }
  });

  it('is applied wherever gems are picked: qualifies, pickGems and the experiences check', () => {
    expect(qualifies(cand({ name: 'Slettholen motocross' }))).toBe(false);
    expect(qualifies(cand({ name: 'Olden', types: ['locality', 'political', 'tourist_attraction'] }))).toBe(false);
    expect(pickGems([cand({ placeId: 'a', name: 'Näköalapaikka' }), cand({ placeId: 'b', name: 'Briksdalsbreen' })], 5).map((c) => c.name)).toEqual(['Briksdalsbreen']);
    const found = [{ id: 'p1', name: 'Frida Kahlo Ausstellung', rating: 4.7, reviews: 900, address: 'x', lat: 45.6, lng: 10.6, types: ['museum'], photo: null, open: true, priceLevel: null }];
    const exp = { name: 'Frida Kahlo Ausstellung', what: 'See the show', kind: 'culture' as const, for: ['couples' as const] };
    expect(verifiedExperience(exp, found, { lat: 45.6, lng: 10.6 }, 1)).toBeNull();
  });
});

// 29 Dec: a planned trip Paris-Étretat showed "L'Œil du Panda", a cave in the cliff edge. A town order of 28 April 2025
// forbids the last five metres of those cliffs, the Trou à l'Homme and the Chambre des Demoiselles.
describe('places people may not or cannot safely go (29 Dec)', () => {
  it.each(["L'Œil du Panda", "L'Oeil du Panda", "Trou à l'Homme", 'Le Trou à l’homme', 'La Chambre des Demoiselles'])('drops "%s"', (name) => {
    expect(embarrassingGem({ name, types: ['tourist_attraction'] })).toBe(true);
  });
  it.each(["Falaise d'Aval", "Les Jardins d'Étretat", 'Panda Base Overlook Trail'])('keeps "%s"', (name) => {
    expect(embarrassingGem({ name, types: ['tourist_attraction'] })).toBe(false);
  });
});
