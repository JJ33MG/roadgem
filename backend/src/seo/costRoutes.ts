// The routes of the cost pages (/costs/<slug>): popular holiday drives from the Netherlands, Belgium and Germany.
// Like the road trips, each route holds the km per country of the usual motorway route, estimated by hand (no
// routing API is called for these pages, so they cost nothing to serve); the costs come from the engine (src/costs).
// The routes of 10 Dec are built from shared stretches, so two routes over the same road agree with each other.
import type { LegInput } from '../costs/costs';

type Km = [string, number][];

/** Tolls the price tables do not hold (a tunnel or motorway with its own toll on top of the vignette): the page names
 * them as not included, without a price. */
export type ExtraToll = 'brenner' | 'tauern' | 'karawanken' | 'channel';

export interface CostRoute {
  slug: string;
  /** English names; the pages show them in the traveller's language (costPages.ts). */
  from: string;
  to: string;
  /** For a region: the town the route ends in (the planner starts from it). */
  town?: string;
  leg: LegInput;
  note?: string;
  extraTolls?: ExtraToll[];
  /** What a driver should know about this very route (texts: cp.fact.<key> in the app's translations), each from two sources
   * read on `checked`. */
  facts?: string[];
  checked?: string;
  /** A trip planned with RoamGem on this route, open for everyone. */
  trip?: string;
}

/** One leg from km per country; consecutive stretches in the same country become one. Hours at 75 km/h on average. */
export const leg = (countries: Km): LegInput => {
  const merged: Km = [];
  for (const [code, km] of countries) {
    const last = merged[merged.length - 1];
    if (last && last[0] === code) last[1] += km;
    else merged.push([code, km]);
  }
  const km = merged.reduce((n, [, k]) => n + k, 0);
  return { km, hours: Math.round((km / 75) * 10) / 10, countries: merged.map(([code, k]) => ({ code, km: k })) };
};

const route = (from: string, to: string, slug: string, countries: Km, note?: string): CostRoute => ({ slug, from, to, leg: leg(countries), note });

// The first ten routes (30 Nov), as written then.
const FIRST: CostRoute[] = [
  route('Brussels', 'Barcelona', 'brussels-to-barcelona', [['BE', 90], ['FR', 1040], ['ES', 200]]),
  route('Brussels', 'Nice', 'brussels-to-nice', [['BE', 110], ['LU', 30], ['FR', 1030]]),
  route('Brussels', 'Florence', 'brussels-to-florence', [['BE', 190], ['LU', 40], ['FR', 150], ['CH', 320], ['IT', 490]]),
  route('Brussels', 'Saint-Malo', 'brussels-to-saint-malo', [['BE', 90], ['FR', 610]]),
  route('Amsterdam', 'Lake Garda', 'amsterdam-to-lake-garda', [['NL', 200], ['DE', 650], ['AT', 110], ['IT', 190]]),
  route('Amsterdam', 'Innsbruck', 'amsterdam-to-innsbruck', [['NL', 210], ['DE', 750], ['AT', 40]]),
  route('Amsterdam', 'Split', 'amsterdam-to-split', [['NL', 200], ['DE', 650], ['AT', 300], ['SI', 170], ['HR', 380]]),
  route('Cologne', 'Avignon', 'cologne-to-avignon', [['DE', 270], ['FR', 780]]),
  route('Cologne', 'Florence', 'cologne-to-florence', [['DE', 500], ['CH', 320], ['IT', 330]]),
  route('Cologne', 'Prague', 'cologne-to-prague', [['DE', 600], ['CZ', 100]]),
];

// Stretches of the usual motorway routes (10 Dec), km per country.
const TO_COLOGNE: Record<string, Km> = {
  Amsterdam: [['NL', 130], ['DE', 130]],
  Utrecht: [['NL', 100], ['DE', 130]],
  Rotterdam: [['NL', 160], ['DE', 100]], // via Eindhoven and Venlo
  Antwerp: [['BE', 120], ['NL', 40], ['DE', 75]], // via Maastricht and Aachen
  Düsseldorf: [['DE', 40]],
  Cologne: [],
  // 19 Dec: via Liège and Aachen.
  Brussels: [['BE', 130], ['DE', 85]],
  Ghent: [['BE', 185], ['DE', 85]],
};
const TO_MUNICH: Record<string, Km> = {
  ...Object.fromEntries(Object.entries(TO_COLOGNE).map(([k, v]) => [k, [...v, ['DE', 585] as [string, number]]])), // via Frankfurt, Würzburg, Nuremberg
  Frankfurt: [['DE', 395]],
  Hamburg: [['DE', 780]],
  Berlin: [['DE', 585]],
  Munich: [],
};
const TO_BASEL: Record<string, Km> = {
  // Down the Rhine (A61/A5) from Cologne; the same km as the first Basel routes of 10 Dec.
  ...Object.fromEntries(Object.entries(TO_COLOGNE).map(([k, v]) => [k, [...v, ['DE', 520] as [string, number]]])),
  Frankfurt: [['DE', 330]],
  Hamburg: [['DE', 810]],
};
/** To Freiburg im Breisgau, the gateway of the Black Forest (19 Dec): 60 km before Basel on the A5. */
const TO_FREIBURG: Record<string, Km> = {
  ...Object.fromEntries(Object.entries(TO_COLOGNE).map(([k, v]) => [k, [...v, ['DE', 460] as [string, number]]])),
  Hamburg: [['DE', 800]],
  Berlin: [['DE', 810]],
};
/** To the French border south of Luxembourg (the usual way south from the Benelux). */
const TO_LUXEMBOURG: Record<string, Km> = {
  Amsterdam: [['NL', 210], ['BE', 150], ['LU', 30]],
  Utrecht: [['NL', 170], ['BE', 150], ['LU', 30]],
  Antwerp: [['BE', 235], ['LU', 30]],
  Ghent: [['BE', 245], ['LU', 30]],
  Brussels: [['BE', 190], ['LU', 30]], // via Namur and Arlon
};
const TO_LYON: Record<string, Km> = {
  ...Object.fromEntries(Object.entries(TO_LUXEMBOURG).map(([k, v]) => [k, [...v, ['FR', 520] as [string, number]]])), // Metz, Nancy, Dijon
  Cologne: [['DE', 270], ['FR', 550]], // via Saarbrücken and Metz
  Frankfurt: [['DE', 280], ['FR', 390]], // via Mulhouse and Besançon
};
/** To the French border near Lille (the way to Normandy and Brittany). */
const TO_LILLE: Record<string, Km> = {
  Amsterdam: [['NL', 150], ['BE', 150]],
  Antwerp: [['BE', 120]],
  Brussels: [['BE', 110]],
  Ghent: [['BE', 60]],
};
const TO_HAMBURG: Record<string, Km> = { Amsterdam: [['NL', 150], ['DE', 310]], Hamburg: [], Berlin: [['DE', 290]] };

/** Munich over the Brenner (A93, Inn valley, Brenner pass): the same km as the Lake Garda, Tuscany and Dolomites routes. */
const OVER_BRENNER: Km = [['DE', 90], ['AT', 110]];
/** Munich over the Tauern and the Karawanken to the Croatian border near Zagreb (Salzburg, Villach, Ljubljana). */
const OVER_TAUERN: Km = [['DE', 130], ['AT', 220], ['SI', 180]];

interface Destination { name: string; slug: string; town?: string; extraTolls?: ExtraToll[]; via: Record<string, Km>; then: Km }
const DESTINATIONS: Destination[] = [
  { name: 'Lake Garda', slug: 'lake-garda', via: TO_MUNICH, then: [['DE', 90], ['AT', 110], ['IT', 200]], extraTolls: ['brenner'] },
  { name: 'Tuscany', slug: 'tuscany', town: 'Florence', via: TO_MUNICH, then: [['DE', 90], ['AT', 110], ['IT', 460]], extraTolls: ['brenner'] },
  { name: 'Tyrol', slug: 'tyrol', town: 'Innsbruck', via: TO_MUNICH, then: [['DE', 90], ['AT', 75]] },
  { name: 'Istria', slug: 'istria', town: 'Poreč', via: TO_MUNICH, then: [['DE', 130], ['AT', 220], ['SI', 180], ['HR', 60]], extraTolls: ['tauern', 'karawanken'] },
  { name: 'Slovenia', slug: 'slovenia', town: 'Bled', via: TO_MUNICH, then: [['DE', 130], ['AT', 220], ['SI', 35]], extraTolls: ['tauern', 'karawanken'] },
  { name: 'Switzerland', slug: 'switzerland', town: 'Lucerne', via: TO_BASEL, then: [['CH', 100]] },
  { name: 'Provence', slug: 'provence', town: 'Avignon', via: TO_LYON, then: [['FR', 230]] },
  { name: 'Côte d\'Azur', slug: 'cote-d-azur', town: 'Nice', via: TO_LYON, then: [['FR', 470]] },
  { name: 'Costa Brava', slug: 'costa-brava', town: 'Lloret de Mar', via: TO_LYON, then: [['FR', 450], ['ES', 80]] },
  { name: 'Normandy', slug: 'normandy', town: 'Bayeux', via: TO_LILLE, then: [['FR', 420]] },
  { name: 'Brittany', slug: 'brittany', town: 'Saint-Malo', via: TO_LILLE, then: [['FR', 580]] },
  { name: 'Norway', slug: 'norway', town: 'Oslo', via: TO_HAMBURG, then: [['DE', 160], ['DK', 320], ['SE', 490], ['NO', 120]] }, // over the Great Belt and Øresund bridges
  // 19 Dec: the classic road-trip regions the first pages did not reach yet.
  { name: 'Dolomites', slug: 'dolomites', town: 'Bolzano', via: TO_MUNICH, then: [['DE', 90], ['AT', 110], ['IT', 85]], extraTolls: ['brenner'] }, // over the Brenner
  { name: 'Lake Como', slug: 'lake-como', town: 'Como', via: TO_BASEL, then: [['CH', 315], ['IT', 5]] }, // through the Gotthard tunnel
  { name: 'Black Forest', slug: 'black-forest', town: 'Freiburg', via: TO_FREIBURG, then: [] },
  { name: 'Split', slug: 'split', via: TO_MUNICH, then: [...OVER_TAUERN, ['HR', 410]], extraTolls: ['tauern', 'karawanken'] }, // Salzburg, Ljubljana, Zagreb
  // 21 Dec: the Split route to Dugopolje, then on the A1 to Ploče and over the Pelješac bridge (no Bosnian border at Neum).
  { name: 'Dubrovnik', slug: 'dubrovnik', via: TO_MUNICH, then: [...OVER_TAUERN, ['HR', 550]], extraTolls: ['tauern', 'karawanken'] },
  { name: 'Norwegian fjords', slug: 'norwegian-fjords', town: 'Bergen', via: TO_HAMBURG, then: [['DE', 160], ['DK', 320], ['SE', 490], ['NO', 585]] }, // the Oslo route, then the E16 to Bergen
];

const ORIGIN_SLUG: Record<string, string> = {
  Amsterdam: 'amsterdam', Utrecht: 'utrecht', Rotterdam: 'rotterdam', Antwerp: 'antwerp', Brussels: 'brussels', Ghent: 'ghent',
  Cologne: 'cologne', Düsseldorf: 'dusseldorf', Munich: 'munich', Frankfurt: 'frankfurt', Hamburg: 'hamburg', Berlin: 'berlin',
};

/** Which origins get a page for which destination (10 Dec): the drives NL/BE/DE campers and caravans make most. */
const PAIRS: Record<string, string[]> = {
  'Lake Garda': ['Utrecht', 'Rotterdam', 'Antwerp', 'Cologne', 'Düsseldorf', 'Munich', 'Frankfurt', 'Hamburg', 'Berlin', 'Brussels', 'Ghent'],
  Tuscany: ['Utrecht', 'Munich', 'Frankfurt', 'Amsterdam', 'Antwerp', 'Hamburg'],
  'Côte d\'Azur': ['Amsterdam', 'Antwerp', 'Utrecht', 'Ghent'],
  Provence: ['Amsterdam', 'Utrecht', 'Frankfurt', 'Antwerp', 'Brussels', 'Ghent'],
  'Costa Brava': ['Amsterdam', 'Utrecht', 'Cologne', 'Antwerp', 'Brussels'],
  Tyrol: ['Utrecht', 'Hamburg', 'Berlin', 'Antwerp', 'Rotterdam', 'Cologne', 'Frankfurt'],
  Switzerland: ['Amsterdam', 'Cologne', 'Frankfurt'],
  Istria: ['Utrecht', 'Munich'],
  Brittany: ['Amsterdam', 'Ghent'],
  Normandy: ['Amsterdam', 'Antwerp', 'Brussels'],
  Norway: ['Hamburg', 'Amsterdam'],
  Slovenia: ['Munich', 'Utrecht'],
  // 19 Dec (pages 2): the Dutch, Belgian and German drives to the regions added that day. Not where a first route
  // already covers the same drive (Amsterdam–Split, Brussels–Nice, Cologne–Avignon, Amsterdam–Innsbruck).
  Dolomites: ['Amsterdam', 'Utrecht', 'Antwerp', 'Brussels', 'Cologne', 'Frankfurt', 'Hamburg', 'Berlin'],
  'Lake Como': ['Amsterdam', 'Utrecht', 'Antwerp', 'Brussels', 'Cologne', 'Frankfurt', 'Hamburg'],
  'Black Forest': ['Amsterdam', 'Utrecht', 'Rotterdam', 'Antwerp', 'Brussels', 'Hamburg', 'Berlin'],
  Split: ['Utrecht', 'Antwerp', 'Cologne', 'Munich', 'Frankfurt', 'Hamburg'],
  'Norwegian fjords': ['Hamburg', 'Berlin'],
  Dubrovnik: ['Munich'],
};

const MORE: CostRoute[] = DESTINATIONS.flatMap((d) => PAIRS[d.name].map((from): CostRoute => {
  const via = d.via[from];
  if (!via) throw new Error(`No stretch from ${from} towards ${d.name}`);
  return {
    slug: `${ORIGIN_SLUG[from]}-to-${d.slug}`,
    from,
    to: d.name,
    ...(d.town ? { town: d.town } : {}),
    leg: leg([...via, ...d.then]),
    ...(d.extraTolls ? { extraTolls: d.extraTolls } : {}),
  };
}));

// From Britain (19 Dec): London over the Channel to Calais (Eurotunnel or the Dover ferry, named as not included),
// then down France; and the British drives to the Scottish Highlands.
const CHANNEL: Km = [['GB', 115]]; // London to Folkestone or Dover; the crossing itself is not driven
const VIA_REIMS_TO_BASEL: Km = [['FR', 720]]; // Calais, Reims, Metz, Strasbourg, Mulhouse
const london = (to: string, slug: string, town: string | undefined, then: Km): CostRoute => ({
  slug: `london-to-${slug}`, from: 'London', to, ...(town ? { town } : {}), leg: leg([...CHANNEL, ...then]), extraTolls: ['channel'],
});
const BRITAIN: CostRoute[] = [
  london('Lake Garda', 'lake-garda', undefined, [...VIA_REIMS_TO_BASEL, ['CH', 320], ['IT', 190]]), // Gotthard, Milan
  london('Lake Como', 'lake-como', 'Como', [...VIA_REIMS_TO_BASEL, ['CH', 315], ['IT', 5]]),
  london('Tuscany', 'tuscany', 'Florence', [...VIA_REIMS_TO_BASEL, ['CH', 320], ['IT', 350]]),
  london('Switzerland', 'switzerland', 'Lucerne', [...VIA_REIMS_TO_BASEL, ['CH', 100]]),
  london('Black Forest', 'black-forest', 'Freiburg', [['FR', 620], ['DE', 85]]), // over the Rhine at Strasbourg
  london('Provence', 'provence', 'Avignon', [['FR', 980]]), // Reims, Dijon, Lyon
  london('Côte d\'Azur', 'cote-d-azur', 'Nice', [['FR', 1220]]),
  route('London', 'Scottish Highlands', 'london-to-scottish-highlands', [['GB', 910]]),
  route('Manchester', 'Scottish Highlands', 'manchester-to-scottish-highlands', [['GB', 560]]),
  route('Birmingham', 'Scottish Highlands', 'birmingham-to-scottish-highlands', [['GB', 700]]),
].map((r) => (r.to === 'Scottish Highlands' ? { ...r, town: 'Inverness' } : r));

// City to city (21 Dec): the drives travellers from Britain, the Benelux, Germany, France and the US search for by
// name ("London to Paris drive", "Munich to Venice by car", "Amsterdam to Prague drive", "München Wien Vignette").
// Km per country by hand along the usual motorway route; each total is within 3% of a routing service's distance.
/** Dresden to Prague on the A17 and D8 (the way to Prague from northern Germany and the Netherlands). */
const DRESDEN_TO_PRAGUE: Km = [['DE', 45], ['CZ', 110]];
const withTolls = (r: CostRoute, extraTolls: ExtraToll[]): CostRoute => ({ ...r, extraTolls });
const atHours = (r: CostRoute, hours: number): CostRoute => ({ ...r, leg: { ...r.leg, hours } });
const CITIES: CostRoute[] = [
  london('Paris', 'paris', undefined, [['FR', 295]]), // Calais, A26 and A1
  route('Amsterdam', 'Paris', 'amsterdam-to-paris', [['NL', 120], ['BE', 140], ['FR', 245]]), // Breda, Antwerp, Ghent, Lille, A1
  route('Brussels', 'Paris', 'brussels-to-paris', [['BE', 80], ['FR', 230]]), // Mons, Valenciennes, A2 and A1
  route('Paris', 'Barcelona', 'paris-to-barcelona', [['FR', 875], ['ES', 160]]), // A71, A75 over the Millau viaduct, A9, La Jonquera
  withTolls(route('Munich', 'Venice', 'munich-to-venice', [...OVER_BRENNER, ['IT', 340]]), ['brenner']), // Verona, A4
  withTolls(route('Munich', 'Rome', 'munich-to-rome', [...OVER_BRENNER, ['IT', 715]]), ['brenner']), // Verona, Modena, A1 via Florence
  route('Munich', 'Vienna', 'munich-to-vienna', [['DE', 135], ['AT', 300]]), // A8 to Salzburg, the Westautobahn
  route('Munich', 'Prague', 'munich-to-prague', [['DE', 230], ['CZ', 150]]), // Regensburg, A93 and A6 to Waidhaus, D5
  route('Berlin', 'Prague', 'berlin-to-prague', [['DE', 195], ...DRESDEN_TO_PRAGUE]), // A13 to Dresden
  route('Amsterdam', 'Prague', 'amsterdam-to-prague', [['NL', 160], ['DE', 570], ...DRESDEN_TO_PRAGUE]), // Hengelo, Hanover, Magdeburg, Leipzig, Dresden
  route('London', 'Edinburgh', 'london-to-edinburgh', [['GB', 650]]), // M1 and A1(M)
  // 29 Dec: our Short about this drive passed 1,000 views. Zagreb centre to Lučko 12, the A1 to Dugopolje about 376, on to
  // Split about 20. Motorway nearly all the way: 4.2 hours at the speed our own routed trip had there (262 km in 2.8 h).
  // 2 Jan: the real toll instead of the average. HAC kept its summer price of 2024 all year (26.40 instead of 24, Nacional and
  // Morski.hr of 30 Sept 2024; the same in two price lists for 2026). Without tolls Google's route over the D1 (our own trip
  // below, its toll-free variant) is 359 km and 5.7 hours.
  { ...route('Zagreb', 'Split', 'zagreb-to-split', []), leg: { km: 410, hours: 4.2, countries: [{ code: 'HR', km: 410, toll: 26.4 }] },
    facts: ['zagrebToll', 'zagrebFree', 'croatia2027'], checked: '2027-01-02', trip: 'cmxxgbyzl0004jjh8e0vmgscx' },
  // 30 Dec: our Hallstatt Short passed 600 views. A8 to Salzburg, A1 to Thalgau, B158 and B145 through Bad Ischl (208 to
  // 209 km, 2 h 36 to 2 h 45 in two route guides); from Vienna the A1 to Regau and the B145 (about 290 km, 3 h 15 to 3 h 33).
  atHours(route('Munich', 'Hallstatt', 'munich-to-hallstatt', [['DE', 135], ['AT', 75]]), 2.7),
  atHours(route('Vienna', 'Hallstatt', 'vienna-to-hallstatt', [['AT', 290]]), 3.4),
  // 31 Dec: three drives people search for by name.
  // Over the Pelješac bridge 227 to 236 km, 3 to 3.5 hours in three guides. Toll only on the A1 from Dugopolje to
  // Karamatići (Ploče): €7.30 for a car, all year (HAC's Zagreb to Karamatići 33.70 minus Dugopolje 26.40).
  { ...route('Split', 'Dubrovnik', 'split-to-dubrovnik', []), leg: { km: 230, hours: 3.2, countries: [{ code: 'HR', km: 230, toll: 7.3 }] },
    facts: ['peljesac', 'splitToll', 'croatia2027'], checked: '2026-12-31' },
  // A96 to Landsberg, B17 by Schongau: 123 km and 1 h 44 to Schwangau (ADAC), about 120 km (Sixt).
  { ...atHours(route('Munich', 'Neuschwanstein', 'munich-to-neuschwanstein', [['DE', 123]]), 1.8), town: 'Hohenschwangau',
    facts: ['neuschwansteinFree', 'neuschwansteinWay', 'neuschwansteinPark'], checked: '2026-12-31' },
  // Lucerne, the Brünig pass and Interlaken: 135 to 137 km, about 1 h 45 (Rome2Rio, Daytrip); our own trip was routed at 139.
  { ...atHours(route('Zurich', 'Grindelwald', 'zurich-to-grindelwald', [['CH', 137]]), 1.8),
    facts: ['swissVignette', 'brunig'], checked: '2026-12-31', trip: 'cmy1kahzb007ihjnd6259k4ei' },
];

export const COST_ROUTES: CostRoute[] = [...FIRST, ...MORE, ...BRITAIN, ...CITIES];
export const findCostRoute = (slug: string) => COST_ROUTES.find((r) => r.slug === slug);
