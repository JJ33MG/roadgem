// The cost pages in English, Dutch and German (10 Dec): for the camper and caravan owners of the Netherlands, Belgium
// and Germany who search "wat kost de rit Utrecht Gardameer camper" or "Maut Kosten München Gardasee Wohnmobil".
// French, Spanish and Italian since 12 Dec ("combien coûte le trajet Bruxelles Barcelone", "quanto costa il viaggio
// Monaco lago di Garda camper"): the same pages and the same numbers, each in its locale's money and date format.
// Each route has an overview page and a page per vehicle; each country with a vignette, toll or rule in the price
// tables has a page. Every number comes from the cost engine (src/costs) and is called an estimate, with the date of
// the price tables. The texts are written here so the server's titles (seo/pages.ts) and the page agree.
import type { Vehicle } from '../costs/costs';
import { TABLES } from '../costs/tables';
import type { Lang } from '../i18n/lang';
import { COST_ROUTES, type CostRoute } from './costRoutes';
import { costRouteView, sumCosts } from './roadTrips';

import { CALC_PATH, CALC_TEXT } from './calculatorText';
import { fitDescription, fitTitle } from './fit';

export type CostLang = 'en' | 'nl' | 'de' | 'fr' | 'es' | 'it';
export const COST_LANGS: readonly CostLang[] = ['en', 'nl', 'de', 'fr', 'es', 'it'];
/** A no-break space: French puts one before : ; ? ! so the sign never starts a line. */
const NB = '\u00a0';
export const isCostLang = (x: unknown): x is CostLang => typeof x === 'string' && (COST_LANGS as readonly string[]).includes(x);

const VEHICLES: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];
/** The vehicle in a page's address: /costs/<route>/<vehicle>. */
export const VEHICLE_SLUGS: Record<Vehicle, string> = { car: 'car', ev: 'electric-car', campervan: 'campervan', caravan: 'caravan' };
export const vehicleFromSlug = (s: string): Vehicle | null => VEHICLES.find((v) => VEHICLE_SLUGS[v] === s) ?? null;

// ---------- places ----------

interface Place { country: string; nl?: string; de?: string; fr?: string; es?: string; it?: string; to?: Partial<Record<CostLang, string>> }
const PLACES: Record<string, Place> = {
  Amsterdam: { country: 'NL', es: 'Ámsterdam' }, Utrecht: { country: 'NL' }, Rotterdam: { country: 'NL', es: 'Róterdam' },
  Antwerp: { country: 'BE', nl: 'Antwerpen', de: 'Antwerpen', fr: 'Anvers', es: 'Amberes', it: 'Anversa' },
  Brussels: { country: 'BE', nl: 'Brussel', de: 'Brüssel', fr: 'Bruxelles', es: 'Bruselas', it: 'Bruxelles' },
  Ghent: { country: 'BE', nl: 'Gent', de: 'Gent', fr: 'Gand', es: 'Gante', it: 'Gand' },
  Cologne: { country: 'DE', nl: 'Keulen', de: 'Köln', fr: 'Cologne', es: 'Colonia', it: 'Colonia' }, Düsseldorf: { country: 'DE' },
  Munich: { country: 'DE', nl: 'München', de: 'München', fr: 'Munich', es: 'Múnich', it: 'Monaco di Baviera' },
  Frankfurt: { country: 'DE', fr: 'Francfort', es: 'Fráncfort', it: 'Francoforte' }, Hamburg: { country: 'DE', fr: 'Hambourg', es: 'Hamburgo', it: 'Amburgo' },
  Berlin: { country: 'DE', es: 'Berlín', it: 'Berlino' },
  Barcelona: { country: 'ES', fr: 'Barcelone', it: 'Barcellona' }, Nice: { country: 'FR', de: 'Nizza', es: 'Niza', it: 'Nizza' },
  Florence: { country: 'IT', de: 'Florenz', es: 'Florencia', it: 'Firenze' }, 'Saint-Malo': { country: 'FR' },
  Innsbruck: { country: 'AT' }, Split: { country: 'HR', it: 'Spalato' }, Avignon: { country: 'FR', es: 'Aviñón', it: 'Avignone', to: { it: 'ad Avignone' } },
  Prague: { country: 'CZ', nl: 'Praag', de: 'Prag', es: 'Praga', it: 'Praga' },
  Lucerne: { country: 'CH', nl: 'Luzern', de: 'Luzern', es: 'Lucerna', it: 'Lucerna' }, 'Poreč': { country: 'HR', it: 'Parenzo' }, Bled: { country: 'SI' }, Oslo: { country: 'NO' },
  Bayeux: { country: 'FR' }, 'Lloret de Mar': { country: 'ES' },
  'Lake Garda': { country: 'IT', nl: 'Gardameer', de: 'Gardasee', fr: 'Lac de Garde', es: 'Lago de Garda', it: 'Lago di Garda', to: { en: 'to Lake Garda', nl: 'naar het Gardameer', de: 'zum Gardasee', fr: 'au lac de Garde', es: 'al lago de Garda', it: 'al lago di Garda' } },
  Tuscany: { country: 'IT', nl: 'Toscane', de: 'Toskana', fr: 'Toscane', es: 'Toscana', it: 'Toscana', to: { en: 'to Tuscany', nl: 'naar Toscane', de: 'in die Toskana', fr: 'en Toscane', es: 'a la Toscana', it: 'in Toscana' } },
  'Côte d\'Azur': { country: 'FR', es: 'Costa Azul', it: 'Costa Azzurra', to: { en: 'to the Côte d\'Azur', nl: 'naar de Côte d\'Azur', de: 'an die Côte d\'Azur', fr: 'vers la Côte d\'Azur', es: 'a la Costa Azul', it: 'in Costa Azzurra' } },
  Provence: { country: 'FR', es: 'Provenza', it: 'Provenza', to: { en: 'to Provence', nl: 'naar de Provence', de: 'in die Provence', fr: 'en Provence', es: 'a la Provenza', it: 'in Provenza' } },
  'Costa Brava': { country: 'ES', to: { en: 'to the Costa Brava', nl: 'naar de Costa Brava', de: 'an die Costa Brava', fr: 'vers la Costa Brava', es: 'a la Costa Brava', it: 'in Costa Brava' } },
  Tyrol: { country: 'AT', nl: 'Tirol', de: 'Tirol', fr: 'Tyrol', es: 'Tirol', it: 'Tirolo', to: { en: 'to Tyrol', nl: 'naar Tirol', de: 'nach Tirol', fr: 'au Tyrol', es: 'al Tirol', it: 'in Tirolo' } },
  Switzerland: { country: 'CH', nl: 'Zwitserland', de: 'Schweiz', fr: 'Suisse', es: 'Suiza', it: 'Svizzera', to: { en: 'to Switzerland', nl: 'naar Zwitserland', de: 'in die Schweiz', fr: 'en Suisse', es: 'a Suiza', it: 'in Svizzera' } },
  Istria: { country: 'HR', nl: 'Istrië', de: 'Istrien', fr: 'Istrie', es: 'Istria', it: 'Istria', to: { en: 'to Istria', nl: 'naar Istrië', de: 'nach Istrien', fr: 'en Istrie', es: 'a Istria', it: 'in Istria' } },
  Brittany: { country: 'FR', nl: 'Bretagne', de: 'Bretagne', fr: 'Bretagne', es: 'Bretaña', it: 'Bretagna', to: { en: 'to Brittany', nl: 'naar Bretagne', de: 'in die Bretagne', fr: 'en Bretagne', es: 'a Bretaña', it: 'in Bretagna' } },
  Normandy: { country: 'FR', nl: 'Normandië', de: 'Normandie', fr: 'Normandie', es: 'Normandía', it: 'Normandia', to: { en: 'to Normandy', nl: 'naar Normandië', de: 'in die Normandie', fr: 'en Normandie', es: 'a Normandía', it: 'in Normandia' } },
  Norway: { country: 'NO', nl: 'Noorwegen', de: 'Norwegen', fr: 'Norvège', es: 'Noruega', it: 'Norvegia', to: { en: 'to Norway', nl: 'naar Noorwegen', de: 'nach Norwegen', fr: 'en Norvège', es: 'a Noruega', it: 'in Norvegia' } },
  // 19 Dec: the regions, towns and British cities of the second set of routes.
  London: { country: 'GB', nl: 'Londen', fr: 'Londres', es: 'Londres', it: 'Londra' }, Manchester: { country: 'GB' }, Birmingham: { country: 'GB' },
  Bolzano: { country: 'IT', de: 'Bozen' }, Como: { country: 'IT', fr: 'Côme' }, Freiburg: { country: 'DE', fr: 'Fribourg-en-Brisgau', es: 'Friburgo', it: 'Friburgo' },
  Inverness: { country: 'GB' }, Bergen: { country: 'NO' },
  Dolomites: { country: 'IT', nl: 'Dolomieten', de: 'Dolomiten', fr: 'Dolomites', es: 'Dolomitas', it: 'Dolomiti', to: { en: 'to the Dolomites', nl: 'naar de Dolomieten', de: 'in die Dolomiten', fr: 'dans les Dolomites', es: 'a los Dolomitas', it: 'sulle Dolomiti' } },
  'Lake Como': { country: 'IT', nl: 'Comomeer', de: 'Comer See', fr: 'Lac de Côme', es: 'Lago de Como', it: 'Lago di Como', to: { en: 'to Lake Como', nl: 'naar het Comomeer', de: 'an den Comer See', fr: 'au lac de Côme', es: 'al lago de Como', it: 'al lago di Como' } },
  'Black Forest': { country: 'DE', nl: 'Zwarte Woud', de: 'Schwarzwald', fr: 'Forêt-Noire', es: 'Selva Negra', it: 'Foresta Nera', to: { en: 'to the Black Forest', nl: 'naar het Zwarte Woud', de: 'in den Schwarzwald', fr: 'en Forêt-Noire', es: 'a la Selva Negra', it: 'nella Foresta Nera' } },
  'Norwegian fjords': { country: 'NO', nl: 'Noorse fjorden', de: 'Norwegische Fjorde', fr: 'Fjords de Norvège', es: 'Fiordos noruegos', it: 'Fiordi norvegesi', to: { en: 'to the Norwegian fjords', nl: 'naar de Noorse fjorden', de: 'zu den norwegischen Fjorden', fr: 'vers les fjords de Norvège', es: 'a los fiordos noruegos', it: 'ai fiordi norvegesi' } },
  'Scottish Highlands': { country: 'GB', nl: 'Schotse Hooglanden', de: 'Schottische Highlands', fr: 'Highlands écossais', es: 'Tierras Altas de Escocia', it: 'Highlands scozzesi', to: { en: 'to the Scottish Highlands', nl: 'naar de Schotse Hooglanden', de: 'in die schottischen Highlands', fr: 'dans les Highlands écossais', es: 'a las Tierras Altas de Escocia', it: 'nelle Highlands scozzesi' } },
  // 21 Dec: the cities of the city-to-city routes.
  Paris: { country: 'FR', nl: 'Parijs', es: 'París', it: 'Parigi' },
  Venice: { country: 'IT', nl: 'Venetië', de: 'Venedig', fr: 'Venise', es: 'Venecia', it: 'Venezia' },
  Rome: { country: 'IT', de: 'Rom', es: 'Roma', it: 'Roma' },
  Vienna: { country: 'AT', nl: 'Wenen', de: 'Wien', fr: 'Vienne', es: 'Viena', it: 'Vienna' },
  // 31 Dec: the three searched routes.
  Neuschwanstein: { country: 'DE' }, Hohenschwangau: { country: 'DE' }, Grindelwald: { country: 'CH' },
  Zurich: { country: 'CH', nl: 'Zürich', de: 'Zürich', es: 'Zúrich', it: 'Zurigo' },
  Hallstatt: { country: 'AT' }, Dubrovnik: { country: 'HR' }, Zagreb: { country: 'HR', it: 'Zagabria', to: { it: 'a Zagabria' } },
  Edinburgh: { country: 'GB', fr: 'Édimbourg', es: 'Edimburgo', it: 'Edimburgo' },
  Slovenia: { country: 'SI', nl: 'Slovenië', de: 'Slowenien', fr: 'Slovénie', es: 'Eslovenia', it: 'Slovenia', to: { en: 'to Slovenia', nl: 'naar Slovenië', de: 'nach Slowenien', fr: 'en Slovénie', es: 'a Eslovenia', it: 'in Slovenia' } },
};

/** A place's name in the language (the English name where the language has none of its own). */
export const placeName = (name: string, lang: CostLang): string => (lang === 'en' ? name : PLACES[name]?.[lang] ?? name);
const toPhrase = (name: string, lang: CostLang) => PLACES[name]?.to?.[lang] ?? `${{ en: 'to', nl: 'naar', de: 'nach', fr: 'à', es: 'a', it: 'a' }[lang]} ${placeName(name, lang)}`;
/** "from" with a place: French elides "de" before a vowel or a mute h (d'Utrecht, d'Anvers, d'Hambourg). */
const fromPhrase = (name: string, lang: 'fr' | 'es' | 'it') => {
  const n = placeName(name, lang);
  if (lang === 'fr') return /^[AEIOUYÂÉÈÊÎÔH]/.test(n) ? `d'${n}` : `de ${n}`;
  return `${lang === 'es' ? 'de' : 'da'} ${n}`;
};
/** "as far as" the town a region's route ends in. */
const untilTown = (name: string, lang: CostLang) => {
  const n = placeName(name, lang);
  return {
    en: `to ${n}`, nl: `tot ${n}`, de: `bis ${n}`,
    fr: `jusqu'à ${n}`,
    es: `hasta ${n}`,
    it: /^[Aa]/.test(n) ? `fino ad ${n}` : `fino a ${n}`,
  }[lang];
};
const LOCALE: Record<CostLang, string> = { en: 'en-GB', nl: 'nl-NL', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT' };
export const countryName = (code: string, lang: CostLang | Lang): string => {
  try {
    return new Intl.DisplayNames([LOCALE[lang as CostLang] ?? lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
};
/** "in" with a country's name, with the article some names need ("in der Schweiz", "in the Netherlands"). */
const IN_ARTICLE: Partial<Record<CostLang, Record<string, string>>> = {
  en: { NL: 'in the Netherlands', CZ: 'in Czechia', GB: 'in the United Kingdom' },
  nl: { GB: 'in het Verenigd Koninkrijk' },
  de: { CH: 'in der Schweiz', NL: 'in den Niederlanden', SK: 'in der Slowakei', GB: 'im Vereinigten Königreich' },
  // French: "au" for the masculine names, "aux" for the plural, "en" for the rest.
  fr: { PT: 'au Portugal', DK: 'au Danemark', NL: 'aux Pays-Bas', LU: 'au Luxembourg', GB: 'au Royaume-Uni' },
  es: { NL: 'en los Países Bajos', GB: 'en el Reino Unido' },
  it: { NL: 'nei Paesi Bassi', GB: 'nel Regno Unito' },
};
const IN: Record<CostLang, string> = { en: 'in', nl: 'in', de: 'in', fr: 'en', es: 'en', it: 'in' };
export const inCountry = (code: string, lang: CostLang) => IN_ARTICLE[lang]?.[code] ?? `${IN[lang]} ${countryName(code, lang)}`;
/** The planner's name for a place: "Utrecht, Netherlands", so it finds the right one. */
export const planName = (name: string) => (PLACES[name] ? `${name}, ${countryName(PLACES[name].country, 'en')}` : name);

// ---------- numbers ----------

const eur = (n: number, lang: CostLang) => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
const eur2 = (n: number, lang: CostLang) => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const num = (n: number, lang: CostLang) => new Intl.NumberFormat(LOCALE[lang]).format(n);
const date = (iso: string, lang: CostLang) => new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const list = (parts: string[], lang: CostLang) => {
  const and = { en: 'and', nl: 'en', de: 'und', fr: 'et', es: 'y', it: 'e' }[lang];
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}`;
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- route pages ----------

const WITH: Record<CostLang, Record<Vehicle, string>> = {
  en: { car: 'by car', ev: 'by electric car', campervan: 'by campervan', caravan: 'with a caravan' },
  nl: { car: 'met de auto', ev: 'met de elektrische auto', campervan: 'met de camper', caravan: 'met de caravan' },
  de: { car: 'mit dem Auto', ev: 'mit dem Elektroauto', campervan: 'mit dem Wohnmobil', caravan: 'mit dem Wohnwagen' },
  fr: { car: 'en voiture', ev: 'en voiture électrique', campervan: 'en camping-car', caravan: 'avec une caravane' },
  es: { car: 'en coche', ev: 'en coche eléctrico', campervan: 'en autocaravana', caravan: 'con caravana' },
  it: { car: 'in auto', ev: 'in auto elettrica', campervan: 'in camper', caravan: 'con la roulotte' },
};
const ENERGY: Record<CostLang, Record<Vehicle, string>> = {
  en: { car: 'petrol', ev: 'charging', campervan: 'diesel', caravan: 'diesel' },
  nl: { car: 'benzine', ev: 'laden', campervan: 'diesel', caravan: 'diesel' },
  de: { car: 'Benzin', ev: 'Strom', campervan: 'Diesel', caravan: 'Diesel' },
  fr: { car: 'essence', ev: 'recharge', campervan: 'diesel', caravan: 'diesel' },
  es: { car: 'gasolina', ev: 'recarga', campervan: 'diésel', caravan: 'diésel' },
  it: { car: 'benzina', ev: 'ricarica', campervan: 'gasolio', caravan: 'gasolio' },
};
/** "€80 of petrol" in French, Spanish and Italian. */
const ENERGY_OF: Record<'fr' | 'es' | 'it', Record<Vehicle, string>> = {
  fr: { car: "d'essence", ev: 'de recharge', campervan: 'de diesel', caravan: 'de diesel' },
  es: { car: 'de gasolina', ev: 'de recarga', campervan: 'de diésel', caravan: 'de diésel' },
  it: { car: 'di benzina', ev: 'di ricarica', campervan: 'di gasolio', caravan: 'di gasolio' },
};

/** Short title words, longest first (17 Dec: titles of at most 65 characters). */
const COST_WORDS: Record<CostLang, [string, string, string]> = {
  en: ['drive cost, tolls & vignettes', 'drive cost and tolls', 'drive cost'],
  nl: ['kosten, tol en vignetten', 'kosten en tol', 'kosten'],
  de: ['Kosten, Maut und Vignetten', 'Kosten und Maut', 'Kosten'],
  fr: ['coût, péages et vignettes', 'coût et péages', 'coût'],
  es: ['coste, peajes y viñetas', 'coste y peajes', 'coste'],
  it: ['costi, pedaggi e vignette', 'costi e pedaggi', 'costi'],
};
const colon = (lang: CostLang) => (lang === 'fr' ? `${NB}: ` : ': ');

/** "Utrecht to Lake Garda", "D'Utrecht au lac de Garde". */
function routeName(r: CostRoute, lang: CostLang): string {
  const from = placeName(r.from, lang);
  const to = toPhrase(r.to, lang);
  return { en: `${from} ${to}`, nl: `${from} ${to}`, de: `${from} ${to}`, fr: cap(`${fromPhrase(r.from, 'fr')} ${to}`), es: cap(`${fromPhrase(r.from, 'es')} ${to}`), it: cap(`${fromPhrase(r.from, 'it')} ${to}`) }[lang];
}
/** The km per country of the usual route (19 Dec): the line that makes each route's page its own, straight from the
 * route's data ("On the usual route: 200 km in the Netherlands, 650 km in Germany and 110 km in Austria."). */
function wayLine(r: CostRoute, lang: CostLang): string {
  const parts = list(r.leg.countries.map((c) => `${num(c.km, lang)} km ${inCountry(c.code, lang)}`), lang);
  return {
    en: `On the usual route: ${parts}.`, nl: `Over de gebruikelijke route: ${parts}.`, de: `Auf der üblichen Route: ${parts}.`,
    fr: `Sur l'itinéraire habituel${NB}: ${parts}.`, es: `En la ruta habitual: ${parts}.`, it: `Sul percorso abituale: ${parts}.`,
  }[lang];
}
/** A description that starts with the route, so no two routes with the same numbers read the same. */
const withRoute = (r: CostRoute, lang: CostLang, text: string) => `${routeName(r, lang)}. ${text}`;

/** "Utrecht to Lake Garda: drive cost, tolls & vignettes", shortened step by step until it fits. */
function routeTitle(r: CostRoute, vehicle: Vehicle | null, lang: CostLang): string {
  const from = placeName(r.from, lang);
  const named = routeName(r, lang);
  const dash = `${from} – ${placeName(r.to, lang)}`;
  const by = vehicle ? ` ${WITH[lang][vehicle]}` : '';
  const words = COST_WORDS[lang];
  return fitTitle([named, dash].flatMap((route) => words.map((w) => `${route}${by}${colon(lang)}${w}`)).sort((a, b) => {
    // Keep the natural phrase before the dashed one at the same length of cost words.
    const rank = (x: string) => words.findIndex((w) => x.endsWith(w)) * 2 + (x.includes(' – ') ? 1 : 0);
    return rank(a) - rank(b);
  }));
}

export interface PageText { title: string; h1: string; description: string; intro: string[] }

/** What the drive costs, in the language: for one vehicle, or (vehicle null) the overview of all four. */
export function costRouteText(r: CostRoute, vehicle: Vehicle | null, lang: CostLang): PageText {
  const v = costRouteView(r);
  const from = placeName(r.from, lang);
  const to = toPhrase(r.to, lang);
  const town = r.town ? ` (${untilTown(r.town, lang)})` : '';
  const km = num(r.leg.km, lang);
  const hours = num(r.leg.hours, lang);
  const day = date(v.updated, lang);
  // "de Bruxelles", "d'Utrecht", "da Monaco di Baviera".
  const fromFr = fromPhrase(r.from, 'fr');
  const fromEs = fromPhrase(r.from, 'es');
  const fromIt = fromPhrase(r.from, 'it');
  const estimate = {
    en: `An estimate for the usual route, with prices from ${day}.`,
    nl: `Een schatting voor de gebruikelijke route, met prijzen van ${day}.`,
    de: `Eine Schätzung für die übliche Route, mit Preisen vom ${day}.`,
    fr: `Une estimation pour l'itinéraire habituel, avec les prix du ${day}.`,
    es: `Una estimación para la ruta habitual, con precios del ${day}.`,
    it: `Una stima per il percorso abituale, con i prezzi del ${day}.`,
  }[lang];
  const q = vehicle
    ? {
      en: `What does the drive from ${from} ${to} cost ${WITH.en[vehicle]}?`, nl: `Wat kost de rit van ${from} ${to} ${WITH.nl[vehicle]}?`, de: `Was kostet die Fahrt von ${from} ${to} ${WITH.de[vehicle]}?`,
      fr: `Combien coûte le trajet ${fromFr} ${to} ${WITH.fr[vehicle]}${NB}?`, es: `¿Cuánto cuesta el trayecto ${fromEs} ${to} ${WITH.es[vehicle]}?`, it: `Quanto costa il viaggio ${fromIt} ${to} ${WITH.it[vehicle]}?`,
    }[lang]
    : {
      en: `What does the drive from ${from} ${to} cost?`, nl: `Wat kost de rit van ${from} ${to}?`, de: `Was kostet die Fahrt von ${from} ${to}?`,
      fr: `Combien coûte le trajet ${fromFr} ${to}${NB}?`, es: `¿Cuánto cuesta el trayecto ${fromEs} ${to}?`, it: `Quanto costa il viaggio ${fromIt} ${to}?`,
    }[lang];
  const c = vehicle ? v.byVehicle[vehicle] : v.byVehicle.car;
  const where = list(c.tollsNotIncluded.map((k) => countryName(k, lang)), lang);
  const notIncluded = c.tollsNotIncluded.length
    ? {
      en: `Tolls in ${where} are not included.`, nl: `Tol in ${where} is niet meegerekend.`, de: `Maut in ${where} ist nicht eingerechnet.`,
      fr: `Les péages ${list(c.tollsNotIncluded.map((k) => inCountry(k, 'fr')), lang)} ne sont pas compris.`,
      es: `No se incluyen los peajes de ${where}.`,
      it: `Non sono compresi i pedaggi ${list(c.tollsNotIncluded.map((k) => inCountry(k, 'it')), lang)}.`,
    }[lang]
    : '';

  if (!vehicle) {
    const b = v.byVehicle;
    const all = VEHICLES.map((x) => `${WITH[lang][x]} ${eur(b[x].total, lang)}`);
    const DESC_ALL = (parts: string[], d: string | null) => ({
      en: `Estimate for ${km} km one way: ${list(parts, lang)}. Fuel, tolls and vignettes${d ? `; prices from ${d}` : ''}.`,
      nl: `Schatting voor ${km} km enkele reis: ${list(parts, lang)}. Brandstof, tol en vignetten${d ? `; prijzen van ${d}` : ''}.`,
      de: `Schätzung für ${km} km einfache Strecke: ${list(parts, lang)}. Sprit, Maut und Vignetten${d ? `; Preise vom ${d}` : ''}.`,
      fr: `Estimation pour ${km} km en aller simple${NB}: ${list(parts, lang)}. Carburant, péages et vignettes${d ? `${NB}; prix du ${d}` : ''}.`,
      es: `Estimación para ${km} km solo ida: ${list(parts, lang)}. Combustible, peajes y viñetas${d ? `; precios del ${d}` : ''}.`,
      it: `Stima per ${km} km di sola andata: ${list(parts, lang)}. Carburante, pedaggi e vignette${d ? `; prezzi del ${d}` : ''}.`,
    }[lang]);
    return {
      title: routeTitle(r, null, lang),
      h1: q,
      // Too long with all four vehicles and the date (17 Dec): then without the date, then car and campervan only.
      description: fitDescription([
        DESC_ALL(all, day),
        DESC_ALL(all, null),
        DESC_ALL([all[0], all[2]], day),
        DESC_ALL([all[0], all[2]], null),
      ].map((d) => withRoute(r, lang, d))),
      intro: [
        {
          en: `From ${from} ${to}${town} is about ${km} km one way, some ${hours} hours at the wheel. ${cap(WITH.en.car)} the drive costs about ${eur(b.car.total, lang)}, ${WITH.en.campervan} about ${eur(b.campervan.total, lang)}: fuel, tolls and vignettes together.`,
          nl: `Van ${from} ${to}${town} is het ongeveer ${km} km enkele reis, zo'n ${hours} uur rijden. ${cap(WITH.nl.car)} kost de rit naar schatting ${eur(b.car.total, lang)}, ${WITH.nl.campervan} ${eur(b.campervan.total, lang)}: brandstof, tol en vignetten samen.`,
          de: `Von ${from} ${to}${town} sind es einfach rund ${km} km, etwa ${hours} Stunden Fahrzeit. ${cap(WITH.de.car)} kostet die Fahrt geschätzt ${eur(b.car.total, lang)}, ${WITH.de.campervan} ${eur(b.campervan.total, lang)}: Sprit, Maut und Vignetten zusammen.`,
          fr: `${cap(fromFr)} ${to}${town}, il y a environ ${km} km en aller simple, soit quelque ${hours} heures de route. ${cap(WITH.fr.car)}, le trajet coûte environ ${eur(b.car.total, lang)}, ${WITH.fr.campervan} environ ${eur(b.campervan.total, lang)}${NB}: carburant, péages et vignettes compris.`,
          es: `${cap(fromEs)} ${to}${town} hay unos ${km} km solo ida, unas ${hours} horas al volante. ${cap(WITH.es.car)}, el trayecto cuesta unos ${eur(b.car.total, lang)}; ${WITH.es.campervan}, unos ${eur(b.campervan.total, lang)}: combustible, peajes y viñetas incluidos.`,
          it: `${cap(fromIt)} ${to}${town} sono circa ${km} km di sola andata, più o meno ${hours} ore di guida. ${cap(WITH.it.car)} il viaggio costa circa ${eur(b.car.total, lang)}, ${WITH.it.campervan} circa ${eur(b.campervan.total, lang)}: carburante, pedaggi e vignette compresi.`,
        }[lang],
        [wayLine(r, lang), notIncluded, estimate].filter(Boolean).join(' '),
      ],
    };
  }

  const energy = ENERGY[lang][vehicle];
  const vignettes = c.vignettes.map((x) => ({
    en: `${eur2(x.price, lang)} for the vignette ${inCountry(x.country, lang)}`,
    nl: `${eur2(x.price, lang)} voor het vignet ${inCountry(x.country, lang)}`,
    de: `${eur2(x.price, lang)} für die Vignette ${inCountry(x.country, lang)}`,
    fr: `${eur2(x.price, lang)} de vignette ${inCountry(x.country, lang)}`,
    es: `${eur2(x.price, lang)} de viñeta ${inCountry(x.country, lang)}`,
    it: `${eur2(x.price, lang)} per la vignetta ${inCountry(x.country, lang)}`,
  }[lang]));
  const fuelPart = lang === 'fr' || lang === 'es' || lang === 'it'
    ? `${eur(c.fuel, lang)} ${ENERGY_OF[lang][vehicle]}`
    : { en: `${eur(c.fuel, lang)} of ${energy}`, nl: `${eur(c.fuel, lang)} aan ${energy}`, de: `${eur(c.fuel, lang)} für ${energy}` }[lang];
  const parts = [
    fuelPart,
    // No toll per km on this route (Germany, Austria): no "€0 in tolls"; vignettes and tolls not included are named.
    ...(c.tolls > 0 ? [{
      en: `${eur(c.tolls, lang)} in tolls`, nl: `${eur(c.tolls, lang)} tol`, de: `${eur(c.tolls, lang)} Maut`,
      fr: `${eur(c.tolls, lang)} de péages`, es: `${eur(c.tolls, lang)} de peajes`, it: `${eur(c.tolls, lang)} di pedaggi`,
    }[lang]] : []),
    ...vignettes,
  ];
  const use = num(TABLES.use[vehicle], lang);
  const factor = num(TABLES.tollFactor[vehicle], lang);
  const basis = {
    en: { car: `Based on ${use} litres of petrol per 100 km.`, ev: `Based on ${use} kWh per 100 km at public chargers.`, campervan: `Based on ${use} litres of diesel per 100 km; on toll roads ${factor} times the car rate.`, caravan: `Based on ${use} litres of diesel per 100 km for the car with its caravan; on toll roads ${factor} times the car rate.` },
    nl: { car: `We rekenen met ${use} liter benzine per 100 km.`, ev: `We rekenen met ${use} kWh per 100 km aan openbare laadpalen.`, campervan: `We rekenen met ${use} liter diesel per 100 km; op tolwegen ${factor} keer het tarief van een auto.`, caravan: `We rekenen met ${use} liter diesel per 100 km voor auto en caravan; op tolwegen ${factor} keer het tarief van een auto.` },
    de: { car: `Gerechnet mit ${use} Litern Benzin pro 100 km.`, ev: `Gerechnet mit ${use} kWh pro 100 km an öffentlichen Ladesäulen.`, campervan: `Gerechnet mit ${use} Litern Diesel pro 100 km; auf Mautstrecken das ${factor}-Fache des Pkw-Tarifs.`, caravan: `Gerechnet mit ${use} Litern Diesel pro 100 km für das Gespann; auf Mautstrecken das ${factor}-Fache des Pkw-Tarifs.` },
    fr: { car: `Calculé avec ${use} litres d'essence aux 100 km.`, ev: `Calculé avec ${use} kWh aux 100 km sur des bornes publiques.`, campervan: `Calculé avec ${use} litres de diesel aux 100 km${NB}; sur autoroute à péage, ${factor} fois le tarif d'une voiture.`, caravan: `Calculé avec ${use} litres de diesel aux 100 km pour la voiture et sa caravane${NB}; sur autoroute à péage, ${factor} fois le tarif d'une voiture.` },
    es: { car: `Calculado con ${use} litros de gasolina cada 100 km.`, ev: `Calculado con ${use} kWh cada 100 km en cargadores públicos.`, campervan: `Calculado con ${use} litros de diésel cada 100 km; en autopistas de peaje, ${factor} veces la tarifa de un coche.`, caravan: `Calculado con ${use} litros de diésel cada 100 km para el coche con la caravana; en autopistas de peaje, ${factor} veces la tarifa de un coche.` },
    it: { car: `Calcolato con ${use} litri di benzina ogni 100 km.`, ev: `Calcolato con ${use} kWh ogni 100 km alle colonnine pubbliche.`, campervan: `Calcolato con ${use} litri di gasolio ogni 100 km; in autostrada ${factor} volte la tariffa di un'auto.`, caravan: `Calcolato con ${use} litri di gasolio ogni 100 km per l'auto con la roulotte; in autostrada ${factor} volte la tariffa di un'auto.` },
  }[lang][vehicle];
  const vignetteWord = (c.vignettes.length > 1
    ? { en: 'vignettes', nl: 'vignetten', de: 'Vignetten', fr: 'vignettes', es: 'viñetas', it: 'vignette' }
    : { en: 'vignette', nl: 'vignet', de: 'Vignette', fr: 'vignette', es: 'viñeta', it: 'vignetta' })[lang];
  const breakdown = [
    { en: `${energy} ${eur(c.fuel, lang)}`, nl: `${energy} ${eur(c.fuel, lang)}`, de: `${cap(energy)} ${eur(c.fuel, lang)}`, fr: `${energy} ${eur(c.fuel, lang)}`, es: `${energy} ${eur(c.fuel, lang)}`, it: `${energy} ${eur(c.fuel, lang)}` }[lang],
    ...(c.tolls > 0 ? [{ en: `tolls ${eur(c.tolls, lang)}`, nl: `tol ${eur(c.tolls, lang)}`, de: `Maut ${eur(c.tolls, lang)}`, fr: `péages ${eur(c.tolls, lang)}`, es: `peajes ${eur(c.tolls, lang)}`, it: `pedaggi ${eur(c.tolls, lang)}` }[lang]] : []),
    ...(c.vignettes.length ? [vignetteWord + ` ${eur2(c.vignettes.reduce((n, x) => n + x.price, 0), lang)}`] : []),
  ].join(', ');
  return {
    title: routeTitle(r, vehicle, lang),
    h1: q,
    // Without the price date when it does not fit (17 Dec).
    description: fitDescription([0, 1].map((short) => withRoute(r, lang, (() => {
      const d = short ? '' : ` ${{ en: 'Prices from', nl: 'Prijzen van', de: 'Preise vom', fr: 'Prix du', es: 'Precios del', it: 'Prezzi del' }[lang]} ${day}.`;
      return {
        en: `Estimate ${WITH.en[vehicle]}: about ${eur(c.total, lang)} one way for ${km} km (${breakdown}).${d}`,
        nl: `Schatting ${WITH.nl[vehicle]}: ca. ${eur(c.total, lang)} enkele reis voor ${km} km (${breakdown}).${d}`,
        de: `Schätzung ${WITH.de[vehicle]}: ca. ${eur(c.total, lang)} für ${km} km einfache Strecke (${breakdown}).${d}`,
        fr: `Estimation ${WITH.fr[vehicle]}${NB}: environ ${eur(c.total, lang)} l'aller simple pour ${km} km (${breakdown}).${d}`,
        es: `Estimación ${WITH.es[vehicle]}: unos ${eur(c.total, lang)} solo ida para ${km} km (${breakdown}).${d}`,
        it: `Stima ${WITH.it[vehicle]}: circa ${eur(c.total, lang)} di sola andata per ${km} km (${breakdown}).${d}`,
      }[lang];
    })()))),
    intro: [
      {
        en: `${cap(WITH.en[vehicle])}, ${from} ${to}${town} is about ${km} km one way, some ${hours} hours at the wheel. Count on about ${list(parts, lang)}: together about ${eur(c.total, lang)}.`,
        nl: `${cap(WITH.nl[vehicle])} rijd je van ${from} ${to}${town} ongeveer ${km} km enkele reis, zo'n ${hours} uur sturen. Reken op ongeveer ${list(parts, lang)}: samen naar schatting ${eur(c.total, lang)}.`,
        de: `${cap(WITH.de[vehicle])} sind es von ${from} ${to}${town} einfach rund ${km} km, etwa ${hours} Stunden Fahrzeit. Rechne mit etwa ${list(parts, lang)}: zusammen geschätzt ${eur(c.total, lang)}.`,
        fr: `${cap(WITH.fr[vehicle])}, le trajet ${fromFr} ${to}${town} fait environ ${km} km en aller simple, soit quelque ${hours} heures de route. Compte à peu près ${list(parts, lang)}, soit environ ${eur(c.total, lang)} au total.`,
        es: `${cap(WITH.es[vehicle])}, ${fromEs} ${to}${town} hay unos ${km} km solo ida, unas ${hours} horas al volante. Cuenta con unos ${list(parts, lang)}: en total, unos ${eur(c.total, lang)}.`,
        it: `${cap(WITH.it[vehicle])}, ${fromIt} ${to}${town} sono circa ${km} km di sola andata, più o meno ${hours} ore di guida. Metti in conto circa ${list(parts, lang)}: in tutto circa ${eur(c.total, lang)}.`,
      }[lang],
      [wayLine(r, lang), basis, notIncluded, estimate].filter(Boolean).join(' '),
    ],
  };
}

// ---------- country pages ----------

const COUNTRY_SLUGS: Record<string, string> = {
  AT: 'austria', CH: 'switzerland', CZ: 'czechia', SK: 'slovakia', SI: 'slovenia', HU: 'hungary', FR: 'france', IT: 'italy', ES: 'spain',
  PT: 'portugal', HR: 'croatia', PL: 'poland', GR: 'greece', DE: 'germany', BE: 'belgium', NL: 'netherlands', NO: 'norway', DK: 'denmark',
};
/** Every country the price tables know a vignette, a toll or a rule for. */
export const COST_COUNTRIES = [...new Set([
  ...Object.keys(TABLES.vignettes), ...Object.keys(TABLES.tollPerKm), ...Object.keys(TABLES.warnings), ...Object.keys(TABLES.tollsNotIncluded),
])].map((code) => {
  const slug = COUNTRY_SLUGS[code];
  if (!slug) throw new Error(`No page address for country ${code}`);
  return { code, slug };
});
export const findCostCountry = (slug: string) => COST_COUNTRIES.find((c) => c.slug === slug);

/** The tables' vignette labels in the other languages (the same vignette, the same duration). */
const VIGNETTE_LABELS: Record<string, Record<Exclude<CostLang, 'en'>, string>> = {
  AT: { nl: 'Oostenrijks vignet 2027 voor 10 dagen', de: '10-Tages-Vignette Österreich 2027', fr: 'Vignette autrichienne 2027, 10 jours', es: 'Viñeta austriaca 2027 de 10 días', it: 'Vignetta austriaca 2027 da 10 giorni' },
  CH: { nl: 'Zwitsers jaarvignet 2027', de: 'Jahresvignette Schweiz 2027', fr: 'Vignette suisse annuelle 2027', es: 'Viñeta suiza anual 2027', it: 'Vignetta svizzera annuale 2027' },
  CZ: { nl: 'Tsjechisch vignet voor 10 dagen', de: '10-Tages-Vignette Tschechien', fr: 'Vignette tchèque 10 jours', es: 'Viñeta checa de 10 días', it: 'Vignetta ceca da 10 giorni' },
  SK: { nl: 'Slowaaks vignet voor 10 dagen', de: '10-Tages-Vignette Slowakei', fr: 'Vignette slovaque 10 jours', es: 'Viñeta eslovaca de 10 días', it: 'Vignetta slovacca da 10 giorni' },
  SI: { nl: 'Sloveens vignet voor 7 dagen', de: '7-Tages-Vignette Slowenien', fr: 'Vignette slovène 7 jours', es: 'Viñeta eslovena de 7 días', it: 'Vignetta slovena da 7 giorni' },
  HU: { nl: 'Hongaars vignet voor 10 dagen', de: '10-Tages-Vignette Ungarn', fr: 'Vignette hongroise 10 jours', es: 'Viñeta húngara de 10 días', it: 'Vignetta ungherese da 10 giorni' },
};
/** Countries whose rule in the tables is a zone in towns (low-emission zones, Italy's ZTL). */
const ZONES = new Set(['DE', 'FR', 'BE', 'NL', 'IT']);

/** A country's prices and rules, straight from the tables, with what 100 km there costs per vehicle (the engine). */
export function countryView(code: string, lang: CostLang | Lang) {
  const v = TABLES.vignettes[code];
  const l = lang !== 'en' && isCostLang(lang) ? lang : null;
  const per100 = Object.fromEntries(VEHICLES.map((x) => [x, sumCosts(x, [{ km: 100, hours: 0, countries: [{ code, km: 100 }] }])])) as Record<Vehicle, ReturnType<typeof sumCosts>>;
  return {
    code,
    slug: COUNTRY_SLUGS[code],
    vignette: v ? { label: l ? VIGNETTE_LABELS[code]?.[l] ?? v.label : v.label, price: v.price } : null,
    tollPerKm: TABLES.tollPerKm[code] ?? 0,
    tollFactor: TABLES.tollFactor,
    tollsNotIncluded: Boolean(TABLES.tollsNotIncluded[code]),
    warning: Boolean(TABLES.warnings[code]),
    fuel: TABLES.fuel[code] ?? null,
    per100,
    routes: COST_ROUTES.filter((r) => r.leg.countries.some((c) => c.code === code)).map((r) => ({ slug: r.slug, from: r.from, to: r.to })),
    updated: TABLES.updated,
  };
}

/** The vignette and toll sentences of a country page, as the page shows them (also its FAQ answers). */
function countryFacts(code: string, lang: CostLang): { vignette?: string; tolls?: string } {
  const view = countryView(code, lang);
  const tolls = (): string => {
    const car = eur2(view.per100.car.tolls, lang);
    const camper = eur2(view.per100.campervan.tolls, lang);
    return {
      en: `Motorway tolls: about ${car} per 100 km by car, ${camper} by campervan or with a caravan.`,
      nl: `Tol op de snelweg: gemiddeld ca. ${car} per 100 km met de auto, ${camper} met camper of caravan.`,
      de: `Autobahnmaut: im Schnitt ca. ${car} pro 100 km mit dem Auto, ${camper} mit Wohnmobil oder Wohnwagen.`,
      fr: `Péages d'autoroute${NB}: en moyenne environ ${car} aux 100 km en voiture, ${camper} en camping-car ou avec une caravane.`,
      es: `Peajes de autopista: de media unos ${car} cada 100 km en coche, ${camper} en autocaravana o con caravana.`,
      it: `Pedaggi autostradali: in media circa ${car} ogni 100 km in auto, ${camper} in camper o con la roulotte.`,
    }[lang];
  };
  return {
    ...(view.vignette ? { vignette: `${view.vignette.label}${lang === 'fr' ? NB : ''}: ${eur2(view.vignette.price, lang)}.` } : {}),
    ...(view.tollPerKm ? { tolls: tolls() } : {}),
  };
}

/** 20 Dec: the questions people ask ("Do you need a vignette in Slovakia?"), answered only where the tables have them. */
export function countryFaq(code: string, lang: CostLang): { question: string; answer: string }[] {
  const f = countryFacts(code, lang);
  const where = inCountry(code, lang);
  const yes = { en: 'Yes.', nl: 'Ja.', de: 'Ja.', fr: 'Oui.', es: 'Sí.', it: 'Sì.' }[lang];
  const out: { question: string; answer: string }[] = [];
  if (f.vignette) out.push({ question: { en: `Do you need a vignette ${where}?`, nl: `Heb je een vignet nodig ${where}?`, de: `Braucht man ${where} eine Vignette?`, fr: `Faut-il une vignette ${where}${NB}?`, es: `¿Hace falta una viñeta ${where}?`, it: `Serve una vignetta ${where}?` }[lang], answer: `${yes} ${f.vignette}` });
  if (f.tolls) out.push({ question: { en: `Do you pay tolls ${where}?`, nl: `Betaal je tol ${where}?`, de: `Zahlt man ${where} Maut?`, fr: `Y a-t-il des péages ${where}${NB}?`, es: `¿Se pagan peajes ${where}?`, it: `Si pagano pedaggi ${where}?` }[lang], answer: `${yes} ${f.tolls}` });
  return out;
}

export function countryText(code: string, lang: CostLang): PageText {
  const name = countryName(code, lang);
  const view = countryView(code, lang);
  const day = date(TABLES.updated, lang);
  const topics = [
    ...(view.vignette ? [{ en: 'vignette', nl: 'vignet', de: 'Vignette', fr: 'vignette', es: 'viñeta', it: 'vignetta' }[lang]] : []),
    ...(view.tollPerKm || view.tollsNotIncluded ? [{ en: 'tolls', nl: 'tol', de: 'Maut', fr: 'péages', es: 'peajes', it: 'pedaggi' }[lang]] : []),
    ...(ZONES.has(code) ? [code === 'IT'
      ? { en: 'ZTL zones', nl: 'ZTL-zones', de: 'ZTL-Zonen', fr: 'zones ZTL', es: 'zonas ZTL', it: 'zone ZTL' }[lang]
      : { en: 'low-emission zones', nl: 'milieuzones', de: 'Umweltzonen', fr: 'zones à faibles émissions', es: 'zonas de bajas emisiones', it: 'zone a basse emissioni' }[lang]] : []),
    ...(view.fuel ? [{ en: 'fuel prices', nl: 'brandstofprijzen', de: 'Spritpreise', fr: 'prix des carburants', es: 'precios del combustible', it: 'prezzi del carburante' }[lang]] : []),
  ];
  const t = cap(list(topics, lang));
  const where = inCountry(code, lang);
  const h1 = {
    en: `${t} ${where}: what driving costs`, nl: `${t} ${where}: wat kost rijden?`, de: `${t} ${where}: was kostet das Autofahren?`,
    fr: `${t} ${where}${NB}: combien coûte la route${NB}?`, es: `${t} ${where}: ¿cuánto cuesta conducir?`, it: `${t} ${where}: quanto costa guidare?`,
  }[lang];
  const facts: string[] = [];
  const known = countryFacts(code, lang);
  if (known.vignette) facts.push(known.vignette);
  if (known.tolls) facts.push(known.tolls);
  if (view.fuel) {
    const f = view.fuel;
    facts.push({
      en: `Petrol ${eur2(f.petrol, lang)}, diesel ${eur2(f.diesel, lang)} a litre; charging ${eur2(f.kwh, lang)} a kWh.`,
      nl: `Benzine ${eur2(f.petrol, lang)}, diesel ${eur2(f.diesel, lang)} per liter; laden ${eur2(f.kwh, lang)} per kWh.`,
      de: `Benzin ${eur2(f.petrol, lang)}, Diesel ${eur2(f.diesel, lang)} pro Liter; Laden ${eur2(f.kwh, lang)} pro kWh.`,
      fr: `Essence ${eur2(f.petrol, lang)}, diesel ${eur2(f.diesel, lang)} le litre${NB}; recharge ${eur2(f.kwh, lang)} le kWh.`,
      es: `Gasolina ${eur2(f.petrol, lang)}, diésel ${eur2(f.diesel, lang)} el litro; recarga ${eur2(f.kwh, lang)} el kWh.`,
      it: `Benzina ${eur2(f.petrol, lang)}, gasolio ${eur2(f.diesel, lang)} al litro; ricarica ${eur2(f.kwh, lang)} al kWh.`,
    }[lang]);
  }
  facts.push({
    en: `Estimates, prices from ${day}.`, nl: `Schattingen, prijzen van ${day}.`, de: `Schätzungen, Preise vom ${day}.`,
    fr: `Estimations, prix du ${day}.`, es: `Estimaciones, precios del ${day}.`, it: `Stime, prezzi del ${day}.`,
  }[lang]);
  const short = cap(list(topics.slice(0, 2), lang));
  return {
    // At most 65 characters (17 Dec): the topics and the country first, the question only when it fits.
    title: fitTitle([h1, `${t} ${where}`, `${short} ${where}`, `${cap(topics[0] ?? '')} ${where}`]),
    h1,
    // At most 160 characters: the facts in order of weight, the fuel prices dropped first when it is too long.
    // Starts with the topics and the country, so two countries with the same prices never read the same.
    description: fitDescription([
      facts, facts.filter((_, i) => i !== facts.length - 2 || !view.fuel), facts.slice(0, 1).concat(facts.slice(-1)), facts.slice(0, 1),
    ].map((f) => `${t} ${where}. ${f.join(' ')}`)),
    intro: [{
      en: `What a road trip pays ${where}, from the price tables RoamGem estimates every trip with: averages, rounded. Prices from ${day}; plan your trip for the exact route.`,
      nl: `Wat je op een roadtrip ${where} betaalt, uit de prijstabellen waarmee RoamGem elke trip schat: gemiddelden, afgerond. Prijzen van ${day}; plan je trip voor de precieze route.`,
      de: `Was ein Roadtrip ${where} kostet, aus den Preistabellen, mit denen RoamGem jede Reise schätzt: Durchschnittswerte, gerundet. Preise vom ${day}; plane deine Reise für die genaue Route.`,
      fr: `Ce que coûte un road trip ${where}, d'après les tableaux de prix avec lesquels RoamGem estime chaque voyage${NB}: des moyennes, arrondies. Prix du ${day}${NB}; planifie ton voyage pour l'itinéraire exact.`,
      es: `Lo que cuesta un road trip ${where}, según las tablas de precios con las que RoamGem calcula cada viaje: promedios, redondeados. Precios del ${day}; planifica tu viaje para la ruta exacta.`,
      it: `Quanto costa un road trip ${where}, secondo le tabelle dei prezzi con cui RoamGem stima ogni viaggio: medie, arrotondate. Prezzi del ${day}; pianifica il tuo viaggio per il percorso esatto.`,
    }[lang]],
  };
}

// ---------- the pages, for the sitemap ----------

/** Every cost page's address: the calculator, each route, each route per vehicle, each country. */
export function costPagePaths(): string[] {
  return [
    CALC_PATH,
    ...COST_ROUTES.flatMap((r) => [`/costs/${r.slug}`, ...VEHICLES.map((v) => `/costs/${r.slug}/${VEHICLE_SLUGS[v]}`)]),
    ...COST_COUNTRIES.map((c) => `/costs/country/${c.slug}`),
  ];
}

/** The ones the sitemap asks search engines to read: one page per route, not one per vehicle. */
export const sitemapCostPaths = (): string[] => costPagePaths().filter((p) => p.startsWith('/costs/country/') || p.split('/').length === 3);

/** The text of a cost page at a path in a language, or null when no such page exists. */
export function costPageText(path: string, lang: CostLang): PageText | null {
  if (path === CALC_PATH) return CALC_TEXT[lang];
  const country = path.match(/^\/costs\/country\/([a-z0-9-]+)$/);
  if (country) {
    const c = findCostCountry(country[1]);
    return c ? countryText(c.code, lang) : null;
  }
  const m = path.match(/^\/costs\/([a-z0-9-]+)(?:\/([a-z-]+))?$/);
  if (!m) return null;
  const r = COST_ROUTES.find((x) => x.slug === m[1]);
  if (!r) return null;
  const vehicle = m[2] ? vehicleFromSlug(m[2]) : null;
  if (m[2] && !vehicle) return null;
  return costRouteText(r, vehicle, lang);
}
