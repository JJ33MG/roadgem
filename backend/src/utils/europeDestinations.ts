// The famous European road-trip destinations that are no town: lakes, coasts, regions, mountains and parks.
// 22 Dec (while recording a video): the planner's suggestions only knew towns, so "Lake Como" offered only
// "Lake Como, NJ" and "Lake Bled" or "Cinque Terre" nothing at all. These are suggested first, and each has a
// real town the road goes to (the same town as its cost page where there is one: Dolomites → Bolzano).
// No Google call: the list is local, so it costs nothing per keystroke.

export interface EuropeArea {
  /** The English name, as suggested ("Lake Como"). */
  name: string;
  /** The country, in English, shown after the name. */
  country: string;
  /** ISO code, for the weather lookup. */
  cc: string;
  /** The town the road goes to. */
  town: string;
  lat: number;
  lng: number;
  /** Other names people type: local names, other languages, short forms. */
  aliases?: string[];
}

// Most-searched first: when several match, the first ones are suggested.
export const EUROPE_AREAS: EuropeArea[] = [
  { name: 'Lake Como', country: 'Italy', cc: 'IT', town: 'Como', lat: 45.8081, lng: 9.0852, aliases: ['Lago di Como', 'Comer See', 'Comomeer', 'Lac de Côme', 'Lago de Como'] },
  { name: 'Lake Garda', country: 'Italy', cc: 'IT', town: 'Peschiera del Garda', lat: 45.4392, lng: 10.6918, aliases: ['Lago di Garda', 'Gardasee', 'Gardameer', 'Lac de Garde', 'Lago de Garda'] },
  { name: 'Dolomites', country: 'Italy', cc: 'IT', town: 'Bolzano', lat: 46.4983, lng: 11.3548, aliases: ['Dolomiti', 'Dolomiten', 'Dolomieten', 'Dolomitas', 'The Dolomites'] },
  { name: 'Tuscany', country: 'Italy', cc: 'IT', town: 'Florence', lat: 43.7696, lng: 11.2558, aliases: ['Toscana', 'Toskana', 'Toscane'] },
  { name: 'Cinque Terre', country: 'Italy', cc: 'IT', town: 'La Spezia', lat: 44.1025, lng: 9.8241, aliases: ['5 Terre'] },
  { name: 'Amalfi Coast', country: 'Italy', cc: 'IT', town: 'Sorrento', lat: 40.6263, lng: 14.3758, aliases: ['Costiera Amalfitana', 'Amalfiküste', 'Amalfikust', 'Côte amalfitaine', 'Costa Amalfitana'] },
  { name: 'Lake Bled', country: 'Slovenia', cc: 'SI', town: 'Bled', lat: 46.3683, lng: 14.1146, aliases: ['Blejsko jezero', 'Bleder See', 'Meer van Bled', 'Lac de Bled', 'Lago di Bled'] },
  { name: 'Plitvice Lakes', country: 'Croatia', cc: 'HR', town: 'Plitvička Jezera', lat: 44.8804, lng: 15.6161, aliases: ['Plitvice', 'Plitvička jezera', 'Plitvicer Seen', 'Plitvicemeren', 'Lacs de Plitvice', 'Laghi di Plitvice', 'Plitvice Lakes National Park'] },
  { name: 'Provence', country: 'France', cc: 'FR', town: 'Avignon', lat: 43.9493, lng: 4.8055, aliases: ['Provenza'] },
  { name: "Côte d'Azur", country: 'France', cc: 'FR', town: 'Nice', lat: 43.7102, lng: 7.262, aliases: ['French Riviera', 'Franse Rivièra', 'Riviera francese', 'Costa Azul'] },
  { name: 'Black Forest', country: 'Germany', cc: 'DE', town: 'Freiburg', lat: 47.999, lng: 7.8421, aliases: ['Schwarzwald', 'Zwarte Woud', 'Forêt-Noire', 'Foresta Nera', 'Selva Negra'] },
  { name: 'Swiss Alps', country: 'Switzerland', cc: 'CH', town: 'Interlaken', lat: 46.6863, lng: 7.8632, aliases: ['Schweizer Alpen', 'Zwitserse Alpen', 'Alpes suisses', 'Alpi svizzere', 'Bernese Oberland', 'Berner Oberland'] },
  { name: 'Norwegian fjords', country: 'Norway', cc: 'NO', town: 'Bergen', lat: 60.3913, lng: 5.3221, aliases: ['Fjords', 'Norway fjords', 'Noorse fjorden', 'Norwegische Fjorde', 'Fjords de Norvège', 'Fiordi norvegesi', 'Geirangerfjord', 'Sognefjord'] },
  { name: 'Scottish Highlands', country: 'United Kingdom', cc: 'GB', town: 'Inverness', lat: 57.4778, lng: -4.2247, aliases: ['Highlands', 'Schotse Hooglanden', 'Schottische Highlands', 'North Coast 500', 'NC500'] },
  { name: 'Lake District', country: 'United Kingdom', cc: 'GB', town: 'Keswick', lat: 54.6013, lng: -3.1347 },
  { name: 'Algarve', country: 'Portugal', cc: 'PT', town: 'Faro', lat: 37.0194, lng: -7.9322 },
  { name: 'Costa Brava', country: 'Spain', cc: 'ES', town: 'Lloret de Mar', lat: 41.6995, lng: 2.8456 },
  { name: 'Andalusia', country: 'Spain', cc: 'ES', town: 'Seville', lat: 37.3891, lng: -5.9845, aliases: ['Andalucía', 'Andalusien', 'Andalusië', 'Andalousie', 'Andalusia'] },
  { name: 'Istria', country: 'Croatia', cc: 'HR', town: 'Poreč', lat: 45.2269, lng: 13.5947, aliases: ['Istra', 'Istrien', 'Istrië', 'Istrie'] },
  { name: 'Dalmatian Coast', country: 'Croatia', cc: 'HR', town: 'Split', lat: 43.5081, lng: 16.4402, aliases: ['Dalmatia', 'Dalmacija', 'Dalmatien', 'Dalmatië', 'Dalmatie', 'Dalmazia'] },
  { name: 'Tyrol', country: 'Austria', cc: 'AT', town: 'Innsbruck', lat: 47.2692, lng: 11.4041, aliases: ['Tirol', 'Tirolo'] },
  { name: 'Salzkammergut', country: 'Austria', cc: 'AT', town: 'Hallstatt', lat: 47.5622, lng: 13.6493, aliases: ['Lake Hallstatt', 'Hallstätter See'] },
  { name: 'Normandy', country: 'France', cc: 'FR', town: 'Bayeux', lat: 49.2764, lng: -0.7024, aliases: ['Normandie', 'Normandië', 'Normandia', 'Normandía'] },
  { name: 'Brittany', country: 'France', cc: 'FR', town: 'Saint-Malo', lat: 48.6493, lng: -2.0257, aliases: ['Bretagne', 'Bretagna', 'Bretaña'] },
  { name: 'Loire Valley', country: 'France', cc: 'FR', town: 'Tours', lat: 47.3941, lng: 0.6848, aliases: ['Vallée de la Loire', 'Loirevallei', 'Loiretal', 'Valle della Loira', 'Loire castles'] },
  { name: 'Dordogne', country: 'France', cc: 'FR', town: 'Sarlat-la-Canéda', lat: 44.889, lng: 1.2166, aliases: ['Périgord'] },
  { name: 'Alsace', country: 'France', cc: 'FR', town: 'Colmar', lat: 48.0794, lng: 7.3585, aliases: ['Elzas', 'Elsass', 'Alsazia', 'Alsacia'] },
  { name: 'Verdon Gorge', country: 'France', cc: 'FR', town: 'Moustiers-Sainte-Marie', lat: 43.8466, lng: 6.2216, aliases: ['Gorges du Verdon', 'Verdonschlucht', 'Verdonkloof'] },
  { name: 'Mont Blanc', country: 'France', cc: 'FR', town: 'Chamonix', lat: 45.9237, lng: 6.8694, aliases: ['Chamonix-Mont-Blanc', 'Monte Bianco'] },
  { name: 'Lake Annecy', country: 'France', cc: 'FR', town: 'Annecy', lat: 45.8992, lng: 6.1294, aliases: ["Lac d'Annecy", 'Meer van Annecy', 'Lago di Annecy'] },
  { name: 'Lake Geneva', country: 'Switzerland', cc: 'CH', town: 'Lausanne', lat: 46.5197, lng: 6.6323, aliases: ['Lac Léman', 'Lac de Genève', 'Genfersee', 'Meer van Genève', 'Lago di Ginevra'] },
  { name: 'Lake Lucerne', country: 'Switzerland', cc: 'CH', town: 'Lucerne', lat: 47.0502, lng: 8.3093, aliases: ['Vierwaldstättersee', 'Vierwoudstrekenmeer', 'Lac des Quatre-Cantons'] },
  { name: 'Lake Constance', country: 'Germany', cc: 'DE', town: 'Konstanz', lat: 47.6603, lng: 9.1758, aliases: ['Bodensee', 'Bodenmeer', 'Lac de Constance', 'Lago di Costanza'] },
  { name: 'Lake Maggiore', country: 'Italy', cc: 'IT', town: 'Stresa', lat: 45.8847, lng: 8.5333, aliases: ['Lago Maggiore', 'Lac Majeur', 'Langensee'] },
  { name: 'Bavarian Alps', country: 'Germany', cc: 'DE', town: 'Garmisch-Partenkirchen', lat: 47.4917, lng: 11.0955, aliases: ['Bayerische Alpen', 'Beierse Alpen', 'Alpes bavaroises'] },
  { name: 'Moselle Valley', country: 'Germany', cc: 'DE', town: 'Cochem', lat: 50.1469, lng: 7.1667, aliases: ['Moseltal', 'Moezelvallei', 'Mosel', 'Moezel', 'Vallée de la Moselle'] },
  { name: 'Saxon Switzerland', country: 'Germany', cc: 'DE', town: 'Bad Schandau', lat: 50.9177, lng: 14.155, aliases: ['Sächsische Schweiz', 'Saksisch Zwitserland', 'Bastei'] },
  { name: 'Julian Alps', country: 'Slovenia', cc: 'SI', town: 'Kranjska Gora', lat: 46.4845, lng: 13.7857, aliases: ['Julijske Alpe', 'Julische Alpen', 'Triglav National Park', 'Vršič Pass'] },
  { name: 'Krka National Park', country: 'Croatia', cc: 'HR', town: 'Skradin', lat: 43.8168, lng: 15.9227, aliases: ['Krka waterfalls', 'Krka'] },
  { name: 'Bay of Kotor', country: 'Montenegro', cc: 'ME', town: 'Kotor', lat: 42.4247, lng: 18.7712, aliases: ['Kotor Bay', 'Boka Kotorska', 'Bucht von Kotor', 'Baai van Kotor'] },
  { name: 'Puglia', country: 'Italy', cc: 'IT', town: 'Bari', lat: 41.1171, lng: 16.8719, aliases: ['Apulia', 'Apulien', 'Pouilles'] },
  { name: 'Sicily', country: 'Italy', cc: 'IT', town: 'Palermo', lat: 38.1157, lng: 13.3615, aliases: ['Sicilia', 'Sizilien', 'Sicilië', 'Sicile'] },
  { name: 'Lofoten', country: 'Norway', cc: 'NO', town: 'Svolvær', lat: 68.2342, lng: 14.5683, aliases: ['Lofoten Islands'] },
  { name: 'Picos de Europa', country: 'Spain', cc: 'ES', town: 'Cangas de Onís', lat: 43.3507, lng: -5.1294 },
  { name: 'Cotswolds', country: 'United Kingdom', cc: 'GB', town: 'Bourton-on-the-Water', lat: 51.8854, lng: -1.7586, aliases: ['The Cotswolds'] },
  { name: 'Cornwall', country: 'United Kingdom', cc: 'GB', town: 'Truro', lat: 50.2632, lng: -5.051, aliases: ['Cornouailles'] },
  { name: 'Ring of Kerry', country: 'Ireland', cc: 'IE', town: 'Killarney', lat: 52.0599, lng: -9.5044 },
  { name: 'Wild Atlantic Way', country: 'Ireland', cc: 'IE', town: 'Galway', lat: 53.2707, lng: -9.0568 },
  { name: 'Ardennes', country: 'Belgium', cc: 'BE', town: 'Durbuy', lat: 50.3527, lng: 5.4566, aliases: ['Ardennen'] },
  { name: 'Champagne', country: 'France', cc: 'FR', town: 'Reims', lat: 49.2583, lng: 4.0317 },
];

/** Lower case, no accents, no punctuation: "Côte d'Azur" → "cote d azur". */
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const label = (a: EuropeArea) => `${a.name}, ${a.country}`;
const namesOf = (a: EuropeArea) => [a.name, ...(a.aliases ?? [])].map(norm);

/** The areas matching what the traveller typed so far: a name that starts with it first, then a later word. */
export function matchAreas(query: string, max = 5): string[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const starts: EuropeArea[] = [];
  const words: EuropeArea[] = [];
  for (const a of EUROPE_AREAS) {
    const names = namesOf(a);
    if (names.some((n) => n.startsWith(q) || `${n} ${norm(a.country)}`.startsWith(q))) starts.push(a);
    else if (q.length >= 3 && names.some((n) => n.includes(` ${q}`))) words.push(a);
  }
  return [...starts, ...words].slice(0, max).map(label);
}

/** The area a place name means ("Lake Como, Italy", "Comer See"), or null for a town. */
export function areaOf(place: string): EuropeArea | null {
  const p = norm(place);
  if (!p) return null;
  return EUROPE_AREAS.find((a) => namesOf(a).some((n) => p === n || p === `${n} ${norm(a.country)}`)) ?? null;
}

/** Where the road goes for a stop: an area's town, otherwise the stop's own position and name. */
export function routingStop(stop: { location?: unknown; latitude?: unknown; longitude?: unknown }): { lat: number; lng: number; label: string } {
  const name = String(stop.location ?? '');
  const area = areaOf(name);
  if (area) return { lat: area.lat, lng: area.lng, label: `${area.town}, ${area.country}` };
  return { lat: Number(stop.latitude), lng: Number(stop.longitude), label: name };
}

/** The place the weather is asked for: an area's town ("La Spezia, IT"), otherwise the name itself. */
export function weatherPlace(destination: string): string {
  const area = areaOf(destination);
  return area ? `${area.town}, ${area.cc}` : destination;
}

/** A line for the plan's prompt when the destination is an area, so the stops are real towns. */
export function areaLine(destination: string): string {
  const area = areaOf(destination);
  if (!area) return '';
  return `DESTINATION AREA: "${destination}" is an area, not one town. The road goes to ${area.town} (${area.lat}, ${area.lng}); stops and overnights are real towns in or near ${area.name} (such as ${area.town}), each with its own coordinates, never the area's name as a stop.`;
}
