// Ready-made road trips and cost pages (30 Nov): public pages that bring travellers in from Google.
// The trips are open to everyone, with a button that plans them as the traveller's own trip. The driving costs come
// from the same tables as the planner (src/costs); the kilometres per country are estimates of the usual route, so
// every page says so and points to the planner for the exact route.
import { costsForLegs, type LegInput, type Vehicle } from '../costs/costs';
import { TABLES } from '../costs/tables';
import { localizeRoadTrip } from './roadTripsI18n';

export interface Stop { name: string; country: string; nights: number; gems: { name: string; why: string }[] }
export interface RoadTrip {
  slug: string;
  title: string;
  tagline: string;
  intro: string;
  vehicle: Vehicle;
  season: string;
  days: number;
  stops: Stop[];
  /** One leg between each pair of stops; km per country of the usual route. */
  legs: LegInput[];
  tips: string[];
  /** Costs these tables do not cover (ferries, Norwegian toll roads). */
  notCovered?: string;
}

const leg = (countries: [string, number][]): LegInput => {
  const km = countries.reduce((n, [, k]) => n + k, 0);
  return { km, hours: Math.round((km / 75) * 10) / 10, countries: countries.map(([code, k]) => ({ code, km: k })) };
};

export const ROAD_TRIPS: RoadTrip[] = [
  {
    slug: 'christmas-markets-cologne-strasbourg',
    title: 'Christmas markets road trip: Cologne to Strasbourg',
    tagline: 'Six days, six towns, from the cathedral market in Cologne to the oldest Christmas market in France.',
    intro:
      'The Rhine valley and Alsace have the most famous Christmas markets in Europe, and they sit close together: never more than two hours of driving between two stops. Most markets open in the last week of November and close on 23 or 24 December; check each town\'s dates before you go.',
    vehicle: 'car',
    season: 'Late November to 23 December',
    days: 6,
    stops: [
      { name: 'Cologne', country: 'DE', nights: 1, gems: [
        { name: 'Christmas market at the Cathedral', why: 'Under the twin spires, the biggest of the city\'s markets.' },
        { name: 'Angels\' Market on the Neumarkt', why: 'Smaller and calmer, with angels walking through the crowd in the evening.' },
      ] },
      { name: 'Rüdesheim am Rhein', country: 'DE', nights: 1, gems: [
        { name: 'Christmas Market of the Nations', why: 'Stalls from a dozen countries in the old lanes by the Rhine.' },
        { name: 'Niederwald cable car', why: 'Floats over the vineyards to a view of the whole Rhine bend.' },
      ] },
      { name: 'Heidelberg', country: 'DE', nights: 1, gems: [
        { name: 'Markets of the old town', why: 'Several small markets, each on its own square, with the castle lit up above.' },
        { name: 'Philosophers\' Walk', why: 'The classic view of the old bridge and the castle, best at dusk.' },
      ] },
      { name: 'Gengenbach', country: 'DE', nights: 1, gems: [
        { name: 'The Advent calendar town hall', why: 'The 24 windows of the town hall open one by one, every evening at six.' },
      ] },
      { name: 'Colmar and Kaysersberg', country: 'FR', nights: 1, gems: [
        { name: 'Little Venice in Colmar', why: 'Half-timbered houses over the canal, with a market for children.' },
        { name: 'Kaysersberg market', why: 'A small market in medieval lanes under a ruined castle.' },
      ] },
      { name: 'Strasbourg', country: 'FR', nights: 1, gems: [
        { name: 'Christkindelsmärik', why: 'Held since 1570: the oldest Christmas market in France.' },
        { name: 'Petite France', why: 'The old tanners\' quarter, quieter than the main squares.' },
      ] },
    ],
    legs: [leg([['DE', 160]]), leg([['DE', 130]]), leg([['DE', 140]]), leg([['DE', 50], ['FR', 40]]), leg([['FR', 75]])],
    tips: [
      'Book the nights early: market towns fill up on weekends in December.',
      'Park outside the centres; Strasbourg and Colmar run park-and-ride on market days.',
      'Bring a deposit for the mugs: most markets charge a few euro and give it back.',
    ],
  },
  {
    slug: 'norway-fjords-campervan',
    title: 'Norway\'s fjords by campervan: Bergen to Ålesund',
    tagline: 'A week of fjords, mountain roads and stave churches, from Bergen to the Art Nouveau town of Ålesund.',
    intro:
      'The west of Norway is made for a campervan: short drives, long views, and campsites at the water. The mountain roads (Sognefjellet, the Eagle Road and Trollstigen) are only open from about May or June to October, so this is a summer trip.',
    vehicle: 'campervan',
    season: 'June to September',
    days: 7,
    stops: [
      { name: 'Bergen', country: 'NO', nights: 1, gems: [
        { name: 'Bryggen', why: 'The wooden Hanseatic wharf, on the UNESCO list.' },
        { name: 'Mount Fløyen', why: 'The funicular up for the view over the city and the islands.' },
      ] },
      { name: 'Voss', country: 'NO', nights: 1, gems: [
        { name: 'Tvindefossen', why: 'A wide waterfall right next to the road, with a campsite at its foot.' },
      ] },
      { name: 'Flåm', country: 'NO', nights: 1, gems: [
        { name: 'Stegastein viewpoint', why: 'A platform 650 m above the Aurlandsfjord.' },
        { name: 'Flåm Railway', why: 'One of the steepest railways in the world, a round trip from the campsite.' },
      ] },
      { name: 'Borgund and Lærdal', country: 'NO', nights: 1, gems: [
        { name: 'Lærdal tunnel', why: 'At 24.5 km the longest road tunnel in the world, with lit caves inside.' },
        { name: 'Borgund stave church', why: 'The best kept stave church in Norway, from about 1200.' },
      ] },
      { name: 'Lom', country: 'NO', nights: 1, gems: [
        { name: 'Sognefjellet road', why: 'The highest mountain pass in Northern Europe, between glaciers.' },
      ] },
      { name: 'Geiranger', country: 'NO', nights: 1, gems: [
        { name: 'Eagle Road', why: 'Eleven hairpins with a view down the Geirangerfjord.' },
        { name: 'Seven Sisters waterfall', why: 'Best seen from the ferry or a kayak on the fjord.' },
      ] },
      { name: 'Ålesund', country: 'NO', nights: 1, gems: [
        { name: 'Trollstigen', why: 'The famous ladder of hairpins on the way, with a viewing platform at the top.' },
        { name: 'Aksla viewpoint', why: '418 steps up for the view over the Art Nouveau town.' },
      ] },
    ],
    legs: [leg([['NO', 100]]), leg([['NO', 65]]), leg([['NO', 60]]), leg([['NO', 180]]), leg([['NO', 90]]), leg([['NO', 205]])],
    tips: [
      'Register the campervan with AutoPASS before you go: toll roads and many ferries charge it automatically.',
      'Check the road status (vegvesen.no) before Sognefjellet and Trollstigen: snow can close them into June.',
      'Supermarkets close early on Saturday and stay shut on Sunday; shop on Friday.',
    ],
    notCovered: 'Norway\'s toll roads and the Geirangerfjord ferry are not in this estimate: they are charged through AutoPASS and depend on the length of the vehicle.',
  },
  {
    slug: 'tuscany-with-kids',
    title: 'Tuscany with kids: Florence to the hot springs of Saturnia',
    tagline: 'Six days of short drives, Pinocchio, a bike ride on the city walls and free hot springs at the end.',
    intro:
      'Tuscany works well with children when the drives stay short: no leg on this trip is longer than two hours. Leave the old town centres to your feet: most are ZTL zones, where driving in brings a fine.',
    vehicle: 'car',
    season: 'April to October',
    days: 6,
    stops: [
      { name: 'Florence', country: 'IT', nights: 1, gems: [
        { name: 'Boboli Gardens', why: 'Room to run behind the Pitti Palace, with grottoes and statues to find.' },
      ] },
      { name: 'Vinci', country: 'IT', nights: 1, gems: [
        { name: 'Museo Leonardiano', why: 'Working models of Leonardo\'s machines that children may touch.' },
      ] },
      { name: 'Collodi', country: 'IT', nights: 0, gems: [
        { name: 'Parco di Pinocchio', why: 'A park full of scenes from the story, in the village that gave Collodi his name.' },
      ] },
      { name: 'Lucca', country: 'IT', nights: 1, gems: [
        { name: 'Cycling the city walls', why: 'A 4 km car-free loop on top of the walls; bikes for children for hire at the gates.' },
      ] },
      { name: 'San Gimignano', country: 'IT', nights: 1, gems: [
        { name: 'The towers and the Piazza della Cisterna', why: 'A medieval skyline, and famous gelato on the square.' },
      ] },
      { name: 'Siena', country: 'IT', nights: 1, gems: [
        { name: 'Piazza del Campo', why: 'The shell-shaped square where children can roll down the slope.' },
      ] },
      { name: 'Saturnia', country: 'IT', nights: 1, gems: [
        { name: 'Cascate del Mulino', why: 'Free natural hot springs in white terraces, open day and night.' },
      ] },
    ],
    legs: [leg([['IT', 40]]), leg([['IT', 30]]), leg([['IT', 20]]), leg([['IT', 90]]), leg([['IT', 40]]), leg([['IT', 130]])],
    tips: [
      'Look for the ZTL signs at every old town and park outside the walls.',
      'Children under 8 may not climb the Leaning Tower in Pisa, a short detour from Lucca.',
      'Bring old swimwear to Saturnia: the sulphur smell stays in the fabric.',
    ],
  },
];

export interface CostRoute { slug: string; from: 'Brussels' | 'Amsterdam' | 'Cologne'; to: string; leg: LegInput; note?: string }
const route = (from: CostRoute['from'], to: string, slug: string, countries: [string, number][], note?: string): CostRoute => ({ slug, from, to, leg: leg(countries), note });

export const COST_ROUTES: CostRoute[] = [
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

const VEHICLES: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];
const round = (n: number) => Math.round(n * 100) / 100;

function sumCosts(vehicle: Vehicle, legs: LegInput[]) {
  const c = costsForLegs({ vehicle, legs, stayTypes: ['hotel'] });
  const fuel = round(c.legs.reduce((n, l) => n + l.fuel, 0));
  const tolls = round(c.legs.reduce((n, l) => n + l.tolls, 0));
  const vignettes = c.legs.flatMap((l) => l.vignettes);
  const warnings = c.legs.flatMap((l) => l.warnings);
  // The country of each warning, so the page can show it in the traveller's language (costWarning.<code>).
  const warningCountries = c.legs.flatMap((l) => l.warningCountries);
  const tollsNotIncluded = [...new Set(c.legs.flatMap((l) => l.tollsNotIncluded))];
  return { fuel, tolls, tollsNotIncluded, vignettes, warnings, warningCountries, total: round(fuel + tolls + vignettes.reduce((n, v) => n + v.price, 0)) };
}

/** The nights at the app's own average price per kind of stay: a campsite with a campervan or caravan, else a hotel. */
function stays(t: RoadTrip) {
  const nights = t.stops.reduce((n, s) => n + s.nights, 0);
  const kind = t.vehicle === 'campervan' || t.vehicle === 'caravan' ? 'campsite' : 'hotel';
  const perNight = TABLES.overnight[kind];
  return { nights, kind, perNight, total: round(nights * perNight) };
}

/** A trip with its driving costs for its own vehicle, its nights, and the whole-trip price (5 Dec: stays included),
 * its texts in the traveller's language (QA 9 Dec, S13; English where a translation is missing). */
export function roadTripView(t: RoadTrip, lang = 'en') {
  const km = t.legs.reduce((n, l) => n + l.km, 0);
  const hours = Math.round(t.legs.reduce((n, l) => n + l.hours, 0) * 10) / 10;
  const costs = { km, hours, ...sumCosts(t.vehicle, t.legs), updated: TABLES.updated };
  const nights = stays(t);
  return { ...localizeRoadTrip(t, lang), costs, stays: nights, wholeTrip: round(costs.total + nights.total) };
}

/** A route's costs for each kind of vehicle. */
export function costRouteView(r: CostRoute) {
  const byVehicle = Object.fromEntries(VEHICLES.map((v) => [v, sumCosts(v, [r.leg])])) as Record<Vehicle, ReturnType<typeof sumCosts>>;
  return { ...r, km: r.leg.km, hours: r.leg.hours, byVehicle, updated: TABLES.updated };
}

export const findRoadTrip = (slug: string) => ROAD_TRIPS.find((t) => t.slug === slug);
export const findCostRoute = (slug: string) => COST_ROUTES.find((r) => r.slug === slug);
