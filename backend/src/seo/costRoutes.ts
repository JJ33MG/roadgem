// The routes of the cost pages (/costs/<slug>): popular holiday drives from the Netherlands, Belgium and Germany.
// Like the road trips, each route holds the km per country of the usual motorway route, estimated by hand (no
// routing API is called for these pages, so they cost nothing to serve); the costs come from the engine (src/costs).
// The routes of 10 Dec are built from shared stretches, so two routes over the same road agree with each other.
import type { LegInput } from '../costs/costs';

type Km = [string, number][];

/** Tolls the price tables do not hold (a tunnel or motorway with its own toll on top of the vignette): the page names
 * them as not included, without a price. */
export type ExtraToll = 'brenner' | 'tauern' | 'karawanken';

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
};
const TO_MUNICH: Record<string, Km> = {
  ...Object.fromEntries(Object.entries(TO_COLOGNE).map(([k, v]) => [k, [...v, ['DE', 585] as [string, number]]])), // via Frankfurt, Würzburg, Nuremberg
  Frankfurt: [['DE', 395]],
  Hamburg: [['DE', 780]],
  Berlin: [['DE', 585]],
  Munich: [],
};
const TO_BASEL: Record<string, Km> = {
  Amsterdam: [...TO_COLOGNE.Amsterdam, ['DE', 520]],
  Cologne: [['DE', 520]],
  Frankfurt: [['DE', 330]],
};
/** To the French border south of Luxembourg (the usual way south from the Benelux). */
const TO_LUXEMBOURG: Record<string, Km> = {
  Amsterdam: [['NL', 210], ['BE', 150], ['LU', 30]],
  Utrecht: [['NL', 170], ['BE', 150], ['LU', 30]],
  Antwerp: [['BE', 235], ['LU', 30]],
  Ghent: [['BE', 245], ['LU', 30]],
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
const TO_HAMBURG: Record<string, Km> = { Amsterdam: [['NL', 150], ['DE', 310]], Hamburg: [] };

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
];

const ORIGIN_SLUG: Record<string, string> = {
  Amsterdam: 'amsterdam', Utrecht: 'utrecht', Rotterdam: 'rotterdam', Antwerp: 'antwerp', Brussels: 'brussels', Ghent: 'ghent',
  Cologne: 'cologne', Düsseldorf: 'dusseldorf', Munich: 'munich', Frankfurt: 'frankfurt', Hamburg: 'hamburg', Berlin: 'berlin',
};

/** Which origins get a page for which destination (10 Dec): the drives NL/BE/DE campers and caravans make most. */
const PAIRS: Record<string, string[]> = {
  'Lake Garda': ['Utrecht', 'Rotterdam', 'Antwerp', 'Cologne', 'Düsseldorf', 'Munich', 'Frankfurt', 'Hamburg', 'Berlin'],
  Tuscany: ['Utrecht', 'Munich', 'Frankfurt'],
  'Côte d\'Azur': ['Amsterdam', 'Antwerp'],
  Provence: ['Amsterdam', 'Utrecht', 'Frankfurt'],
  'Costa Brava': ['Amsterdam', 'Utrecht', 'Cologne'],
  Tyrol: ['Utrecht', 'Hamburg', 'Berlin'],
  Switzerland: ['Amsterdam', 'Cologne', 'Frankfurt'],
  Istria: ['Utrecht', 'Munich'],
  Brittany: ['Amsterdam', 'Ghent'],
  Normandy: ['Amsterdam', 'Antwerp', 'Brussels'],
  Norway: ['Hamburg', 'Amsterdam'],
  Slovenia: ['Munich', 'Utrecht'],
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

export const COST_ROUTES: CostRoute[] = [...FIRST, ...MORE];
export const findCostRoute = (slug: string) => COST_ROUTES.find((r) => r.slug === slug);
