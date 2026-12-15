// Ten sample books for popular family routes (15 Dec), to show what the book looks like. Tuscany and the Norwegian
// fjords are RoamGem's own ready-made road trips; the long drive of the others is the route of the cost pages
// (src/seo/costRoutes.ts, km per country of the usual motorway), split where the family sleeps on the way. The stops
// at the destination and their sights are well-known places; the km between them are estimates of the usual road.
import { findRoadTrip, type Stop } from '../seo/roadTrips';
import { localizeRoadTrip } from '../seo/roadTripsI18n';
import type { Lang } from '../i18n/lang';
import { findCostRoute, leg } from '../seo/costRoutes';
import type { LegInput } from '../costs/costs';
import { fromRoadTrip, type BookInput } from './model';

type Km = [string, number][];
interface SampleDef { title: string; costRoute?: string; /** How many of the first legs make up the cost route's drive. */ driveLegs?: number; stops: [string, string, number, [string, string][]][]; legs: Km[] }

const def = (d: SampleDef): Sample => ({ title: d.title, costRoute: d.costRoute, driveLegs: d.driveLegs, input: build(d) });
export interface Sample { title: string; costRoute?: string; driveLegs?: number; slug?: string; input: BookInput }

function build(d: SampleDef): BookInput {
  const stops: Stop[] = d.stops.map(([name, country, nights, gems]) => ({ name, country, nights, gems: gems.map(([n, why]) => ({ name: n, why })) }));
  const legs: LegInput[] = d.legs.map((k) => leg(k));
  return fromRoadTrip({ slug: `sample-${d.title}`, stops, legs }, { sample: true });
}

const fromTrip = (slug: string) => {
  const t = findRoadTrip(slug)!;
  return { title: t.title, input: fromRoadTrip(t, { sample: true }), slug };
};

export const SAMPLE_BOOKS: Record<string, Sample> = {
  'lake-garda': def({
    title: 'Amsterdam to Lake Garda',
    costRoute: 'amsterdam-to-lake-garda',
    driveLegs: 1,
    stops: [
      ['Amsterdam', 'NL', 0, []],
      ['Riva del Garda', 'IT', 2, [['Cascata del Varone', 'A waterfall that falls through a deep gorge.'], ['Bastione', 'An old round lookout tower on the hill above the town.']]],
      ['Malcesine', 'IT', 1, [['Castello Scaligero', 'A castle on a rock right at the water.'], ['Monte Baldo cable car', 'Its cabins turn round as they go up the mountain.']]],
      ['Lazise', 'IT', 1, [['Gardaland', 'A big theme park near the lake.']]],
      ['Sirmione', 'IT', 1, [['Rocca Scaligera', 'A castle with a moat and towers on the lake.'], ['Grotte di Catullo', 'The ruins of a Roman villa at the tip of the peninsula.']]],
    ],
    legs: [[['NL', 200], ['DE', 650], ['AT', 110], ['IT', 190]], [['IT', 18]], [['IT', 45]], [['IT', 25]]],
  }),
  tuscany: fromTrip('tuscany-with-kids'),
  istria: def({
    title: 'Utrecht to Istria',
    costRoute: 'utrecht-to-istria',
    driveLegs: 2,
    stops: [
      ['Utrecht', 'NL', 0, []],
      ['Munich', 'DE', 1, [['Deutsches Museum', 'A huge science museum with planes, boats and mines.']]],
      ['Poreč', 'HR', 2, [['Euphrasian Basilica', 'A very old church with golden mosaics, on the UNESCO list.'], ['Baredine Cave', 'A cave full of dripstones near Poreč.']]],
      ['Rovinj', 'HR', 1, [['St Euphemia\'s Church', 'Its tall bell tower stands over the old town by the sea.']]],
      ['Pula', 'HR', 1, [['Pula Arena', 'A Roman amphitheatre, one of the best kept in the world.']]],
    ],
    legs: [[['NL', 100], ['DE', 715]], [['DE', 130], ['AT', 220], ['SI', 180], ['HR', 60]], [['HR', 35]], [['HR', 40]]],
  }),
  provence: def({
    title: 'Amsterdam to Provence',
    costRoute: 'amsterdam-to-provence',
    driveLegs: 2,
    stops: [
      ['Amsterdam', 'NL', 0, []],
      ['Lyon', 'FR', 1, [['Parc de la Tête d\'Or', 'A big park with a lake and a free zoo.']]],
      ['Avignon', 'FR', 2, [['Palais des Papes', 'The huge palace where popes once lived.'], ['Pont Saint-Bénézet', 'The broken bridge from the song "Sur le pont d\'Avignon".'], ['Pont du Gard', 'A Roman aqueduct bridge with three rows of arches.']]],
      ['Gordes', 'FR', 1, [['Abbaye de Sénanque', 'An old abbey with lavender fields in front, purple in summer.']]],
      ['Arles', 'FR', 1, [['Arles Amphitheatre', 'A Roman arena in the middle of the town.']]],
    ],
    legs: [[['NL', 210], ['BE', 150], ['LU', 30], ['FR', 520]], [['FR', 230]], [['FR', 40]], [['FR', 75]]],
  }),
  'black-forest': def({
    title: 'Cologne to the Black Forest',
    stops: [
      ['Cologne', 'DE', 0, []],
      ['Freiburg', 'DE', 2, [['Freiburg Minster', 'A cathedral of red sandstone with a tall lacy tower.'], ['Schauinsland cable car', 'A long cable car up a Black Forest mountain.']]],
      ['Titisee', 'DE', 1, [['Lake Titisee', 'A forest lake where you can hire a pedal boat.']]],
      ['Triberg', 'DE', 1, [['Triberg Waterfalls', 'Waterfalls that tumble down through the forest in seven steps.']]],
      ['Gengenbach', 'DE', 1, [['Gengenbach old town', 'Half-timbered houses; in December the town hall becomes a giant Advent calendar.']]],
    ],
    legs: [[['DE', 430]], [['DE', 30]], [['DE', 60]], [['DE', 50]]],
  }),
  tyrol: def({
    title: 'Utrecht to Tyrol',
    costRoute: 'utrecht-to-tyrol',
    driveLegs: 2,
    stops: [
      ['Utrecht', 'NL', 0, []],
      ['Munich', 'DE', 1, [['English Garden', 'A huge city park where people surf on a river wave.']]],
      ['Innsbruck', 'AT', 2, [['Golden Roof', 'A balcony with a roof of 2,657 golden tiles.'], ['Nordkette cable car', 'From the city centre up to the mountains in one trip.']]],
      ['Pertisau', 'AT', 1, [['Achensee', 'The largest lake in Tyrol, with boats to the other side.']]],
      ['Mayrhofen', 'AT', 1, [['Ahorn cable car', 'A big cable car up to mountain meadows and playgrounds.']]],
      ['Krimml', 'AT', 1, [['Krimml Waterfalls', 'The highest waterfalls in Austria, 380 m from top to bottom.']]],
    ],
    legs: [[['NL', 100], ['DE', 715]], [['DE', 90], ['AT', 75]], [['AT', 50]], [['AT', 45]], [['AT', 50]]],
  }),
  normandy: def({
    title: 'Brussels to Normandy',
    costRoute: 'brussels-to-normandy',
    stops: [
      ['Brussels', 'BE', 0, []],
      ['Rouen', 'FR', 1, [['Rouen Cathedral', 'A cathedral with the tallest spire in France.'], ['Gros-Horloge', 'A big golden clock on an arch over a street.']]],
      ['Étretat', 'FR', 1, [['Étretat cliffs', 'White cliffs with a stone arch standing in the sea.']]],
      ['Honfleur', 'FR', 1, [['Vieux Bassin', 'The old harbour with tall, narrow houses around it.']]],
      ['Bayeux', 'FR', 1, [['Bayeux Tapestry', 'A 70 m long embroidered story from almost 1,000 years ago.']]],
      ['Mont-Saint-Michel', 'FR', 1, [['Mont-Saint-Michel Abbey', 'An abbey on a rocky island where the tide comes in fast.']]],
    ],
    legs: [[['BE', 110], ['FR', 230]], [['FR', 90]], [['FR', 45]], [['FR', 95]], [['FR', 125]]],
  }),
  'bavaria-castles': def({
    title: 'Munich and the castles of Bavaria',
    stops: [
      ['Munich', 'DE', 1, [['Deutsches Museum', 'A huge science museum with planes, boats and mines.']]],
      ['Füssen', 'DE', 2, [['Neuschwanstein Castle', 'The fairy-tale castle of King Ludwig II on a rock.'], ['Hohenschwangau Castle', 'The yellow castle where Ludwig II grew up.']]],
      ['Oberammergau', 'DE', 1, [['Linderhof Palace', 'A small palace of Ludwig II with a grotto inside a hill.']]],
      ['Garmisch-Partenkirchen', 'DE', 1, [['Zugspitze', 'The highest mountain in Germany, 2,962 m.'], ['Partnach Gorge', 'A path through a deep, narrow gorge with a wild river.']]],
    ],
    legs: [[['DE', 120]], [['DE', 60]], [['DE', 30]]],
  }),
  'lake-bled': def({
    title: 'Munich to Lake Bled',
    costRoute: 'munich-to-slovenia',
    driveLegs: 1,
    stops: [
      ['Munich', 'DE', 0, []],
      ['Bled', 'SI', 2, [['Bled Castle', 'A castle on a cliff high above the lake.'], ['Bled Island', 'A tiny island with a church, reached by a wooden pletna boat.'], ['Vintgar Gorge', 'Wooden walkways along a green river in a gorge.']]],
      ['Bohinj', 'SI', 1, [['Savica waterfall', 'A waterfall in the shape of the letter A.'], ['Vogel cable car', 'Up to a mountain with a view over Lake Bohinj.']]],
      ['Ljubljana', 'SI', 1, [['Ljubljana Castle', 'A castle on a hill, with a funicular up.'], ['Dragon Bridge', 'A bridge guarded by four dragon statues.']]],
      ['Postojna', 'SI', 1, [['Postojna Cave', 'A cave so big that a little train drives into it.'], ['Predjama Castle', 'A castle built into the mouth of a cave in a cliff.']]],
    ],
    legs: [[['DE', 130], ['AT', 220], ['SI', 35]], [['SI', 30]], [['SI', 85]], [['SI', 55]]],
  }),
  'norway-fjords': fromTrip('norway-fjords-campervan'),
};

/** A sample in a language: RoamGem's own road trips have their stops and gems translated. */
export function sampleInput(key: string, lang: Lang): BookInput {
  const s = SAMPLE_BOOKS[key];
  const trip = s.slug ? findRoadTrip(s.slug) : undefined;
  return trip ? fromRoadTrip(localizeRoadTrip(trip, lang), { sample: true }) : s.input;
}

/** The km per country of a sample's long drive equal its cost route (checked by the tests). */
export function costRouteKm(slug: string): number | undefined {
  return findCostRoute(slug)?.leg.km;
}
