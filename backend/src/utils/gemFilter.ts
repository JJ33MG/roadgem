// Places Google rates well that are still no gem (launch QA 9 Dec, S10): "Slettholen motocross" labelled
// Nature, "Näköalapaikka" (Finnish for "viewpoint") as a name, the village "Olden", a temporary
// "Frida Kahlo Ausstellung" and the "Gameorama Toy Museum". Used by every gem source: the road and day
// gems (qualifies), the gem library and the experiences check.

/** Lower case, accents and Nordic letters folded ("Näköalapaikka" → "nakoalapaikka", "Ø" → "o"). */
export const foldName = (s: string) =>
  s
    .replace(/[øØ]/g, 'o')
    .replace(/[æÆ]/g, 'ae')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Sports tracks, temporary shows, toy and game venues, in the languages of RoamGem's roads. */
const BAD_NAME = new RegExp(
  [
    // sports tracks and ranges
    'moto-?cross', '\\b(go-?)?kart(s|ing|bahn|bane|center|centre)?\\b', 'race ?track', 'raceway', 'speedway', 'motorsport', 'rennstrecke',
    'shooting ?range', 'schiess(stand|anlage|platz)', 'skytebane', 'schietbaan', 'stand de tir', 'driving ?range', 'paintball', 'laser ?(tag|game)',
    // temporary events and exhibitions
    'ausstellung', 'exhibition', '\\bexpo\\b', 'festival', 'tentoonstelling', '\\bexposi(tion|cion)\\b', '\\bmostra\\b', '\\bpop-?up\\b',
    // toys, games and arcades
    '\\btoys?\\b', 'spielzeug', 'speelgoed', '\\bjouets?\\b', 'giocattol', 'juguete', '\\bgames?\\b', 'gameorama', 'arcade', 'spielhalle', 'escape ?room', 'bowling', 'trampolin',
  ].join('|'),
);

/** Words that are no name on their own (a "Viewpoint" or a "Rastplatz" is not a place anyone can find). */
const GENERIC = new Set(
  (
    'viewpoint view point points lookout outlook overlook scenic panorama panoramic vista vistas observation deck platform ' +
    'aussichtspunkt aussicht aussichtsplattform utsiktspunkt utsiktspunktet utsikt utsikten utsiktsplass nakoalapaikka nakoala uitzichtpunt uitzicht ' +
    'belvedere mirador miradouro punto panoramico panoramica vue ' +
    'parking parkplatz parkering parcheggio aparcamiento car park rastplatz rasteplass rest area aire repos picnic picknick picknickplatz ' +
    'place platz plass spot stop the de del di du la le el der die das og und and of'
  ).split(' '),
);

/** Google kinds that are a town, a sports venue or a pastime, never a gem. */
const BAD_TYPES = new Set([
  'locality', 'neighborhood', 'postal_town', 'country', 'colloquial_area',
  'go_karting_venue', 'paintball_center', 'video_arcade', 'amusement_center', 'bowling_alley', 'casino', 'night_club', 'movie_theater',
  'off_roading_area', 'golf_course', 'race_course',
]);

/** True when a place must not be shown as a gem, whatever its rating. */
export function embarrassingGem(p: { name: string; types?: string[] }): boolean {
  const types = p.types ?? [];
  if (types.some((t) => BAD_TYPES.has(t) || t.startsWith('administrative_area_level') || t.startsWith('sublocality'))) return true;
  const name = foldName(p.name);
  if (BAD_NAME.test(name)) return true;
  // Only generic words (and numbers) left: no real name.
  return name.split(/[^a-z]+/).filter(Boolean).every((w) => GENERIC.has(w));
}

// 18 Dec: "Les Cèdres - Bertrand Frères", a starred restaurant Google also calls a tourist attraction, came up as a
// "viewpoint" with a photo of its kitchen. A place that serves food or drink, sleeps or sells is no road gem unless
// it is first of all a sight (a museum or castle with a café stays one).
const SERVES = /(^|_)(restaurant|food|cafe|coffee_shop|bar|pub|bakery|meal_takeaway|meal_delivery|diner|bistro|brasserie|steak_house|pizzeria|ice_cream_shop|confectionery|wine_bar|lodging|hotel|motel|hostel|guest_house|bed_and_breakfast|store|shop|market|supermarket)$/;
const SIGHT = new Set(['museum', 'art_gallery', 'church', 'place_of_worship', 'historical_landmark', 'historical_place', 'monument', 'castle', 'cultural_landmark', 'zoo', 'aquarium', 'national_park', 'hiking_area']);

/** True when a place is a restaurant, café, bar, hotel or shop rather than a sight (its own Google types say so). */
export function servesRatherThanSight(types: string[]): boolean {
  return types.some((t) => SERVES.test(t)) && !types.some((t) => SIGHT.has(t));
}
