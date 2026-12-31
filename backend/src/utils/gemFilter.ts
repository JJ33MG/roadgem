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

/**
 * Places we never send anyone to, because the way there is forbidden or the ground gives way (add the source).
 * Étretat, 29 Dec: a town order of 28 April 2025 closes the Trou à l'Homme, the Chambre des Demoiselles and the last five
 * metres of the cliffs (lechotouristique.com); L'Œil du Panda is a cave in that edge.
 */
const OFF_LIMITS = /(œ|oe)il du panda|trou a l.homme|chambre des demoiselles/;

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
  if (BAD_NAME.test(name) || OFF_LIMITS.test(name)) return true;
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

// 19 Dec: "Řehenický Dvorek" (5.0, 47 reviews) came up as "nature" on a Prague -> Český Krumlov day: a private
// garden with a sauna, yurts and a tipi, i.e. a glamping/wellness stay and event venue Google files under park or
// garden. A place to sleep, a spa or sauna, a farmstead or a venue for hire is no road gem unless it is first a sight.
const STAY_TYPES = new Set([
  'campground', 'rv_park', 'camping_cabin', 'mobile_home_park', 'cottage', 'farmstay', 'resort_hotel', 'inn', 'extended_stay_hotel',
  'private_guest_room', 'japanese_inn', 'budget_japanese_inn',
  'spa', 'sauna', 'wellness_center', 'massage', 'yoga_studio',
  'event_venue', 'wedding_venue', 'banquet_hall', 'community_center', 'farm', 'ranch', 'summer_camp_organizer', 'childrens_camp',
  // 23 Dec: "Longhill Dog Kennels & Cattery" (5.0, 214) came up as nature: animal care is a service, never a sight
  'pet_boarding_service', 'pet_care', 'pet_store', 'veterinary_care', 'animal_shelter', 'dog_trainer',
]);
/** Names that say stay, wellness, farmstead or venue, in the languages of RoamGem's roads (on folded names). */
const STAY_NAME = new RegExp(
  [
    // camping and glamping
    'glamping', 'camping\\w*', 'campsite', 'campground', 'caravan\\w*', '(auto)?kemp(ink)?', 'minicamping', 'vakantiepark', 'ferienpark',
    'jurt[ay]?', 'yurts?', 'tipi', 'typi', 'tiny ?house', 'treehouse', 'baumhaus',
    // rooms and holiday homes (a French "Hôtel de Sully" or "Hôtel-Dieu" is a mansion or hospital, a sight)
    'hotel(?!\\s+(de|du|des|d)\\b|-?dieu)\\w*', 'motel', 'hostel', 'pension', 'penzion', 'guest ?house', 'gasthof', 'gasthaus', 'b ?& ?b', 'bed and breakfast', 'chambres? d.?hotes?', 'gites?',
    'apartma\\w*', 'apartments?', 'appartement\\w*', 'ferien(wohnung|haus|hof)\\w*', 'vakantie(huis|woning)\\w*', 'chalets?', 'lodge', 'resort', 'retreat',
    'agriturismo', 'agroturyst\\w*', 'farmstay', 'chalupa', 'roubenka',
    // wellness
    'wellness', 'sauna', 'spa', 'therme', 'massage',
    // farmsteads and venues for hire
    'dvorek', 'statek', 'farma', 'farms?', 'ranc', 'ranch', '(bauern|reiter|erlebnis|bio|pony|ziegen|alpaka)hof', 'boerderij', 'zorgboerderij',
    // animal boarding and care
    'kennels?', 'cattery', 'pet ?(hotel|boarding|care|resort)', '(hunde|tier|katzen)pension', '(dieren|honden|katten)pension', 'hundehotel',
    'event\\w*', 'wedding\\w*', 'hochzeit\\w*', 'svateb\\w*', 'svatby', 'komunitni', 'community cent(er|re)', 'festsaal',
  ]
    .map((w) => `\\b${w}\\b`)
    .join('|'),
);

/** True when a place is a stay (glamping, holiday home, guesthouse), a spa or sauna, a farmstead or a venue for hire
 * rather than a sight, by its own Google types or its name. A castle, museum or national park that also sleeps or
 * holds weddings stays a gem. */
export function stayRatherThanSight(p: { name: string; types?: string[] }): boolean {
  const types = p.types ?? [];
  if (types.some((t) => SIGHT.has(t))) return false;
  return types.some((t) => STAY_TYPES.has(t)) || STAY_NAME.test(foldName(p.name));
}

// 31 Dec: "Whin Park" (Inverness), a playground, came up as nature. A place with a kind of its own (garden, beach, castle,
// national park, zoo) or a crowd that comes for more than the swings keeps its playground.
const PLAYGROUND = /\b(play ?grounds?|play ?parks?|speeltuin\w*|speelplaats\w*|speelbos\w*|\w*spielpl(atz|atze)|(aires?|plaines?) de jeux|parques? infantil(es)?|parc[oh]?i? giochi|plac zabaw|igraliste|igrisce|detske hriste|detske ihrisko|lekplass?|lekplats|legeplads|jatszoter)\b/;
const OWN_KIND = new Set([...SIGHT, 'garden', 'botanical_garden', 'state_park', 'beach', 'observation_deck', 'scenic_spot', 'natural_feature', 'amusement_park', 'wildlife_park', 'sculpture']);
const MORE_THAN_SWINGS = 5000;

/** True when a place is a children's playground by its Google type or its name, and nothing more. */
export function justAPlayground(p: { name: string; types?: string[]; reviews?: number }): boolean {
  const types = p.types ?? [];
  if (types.some((t) => OWN_KIND.has(t)) || (p.reviews ?? 0) >= MORE_THAN_SWINGS) return false;
  return types.includes('playground') || types.includes('indoor_playground') || PLAYGROUND.test(foldName(p.name));
}
