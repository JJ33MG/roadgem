// Shapes of the public road-trip and cost-page data (backend: src/seo/roadTrips.ts).
export type Vehicle = 'car' | 'ev' | 'campervan' | 'caravan';
export interface DriveCosts { fuel: number; tolls: number; tollsNotIncluded?: string[]; vignettes: { country: string; label: string; price: number }[]; warnings: string[]; warningCountries?: string[]; total: number }
export interface RoadTrip {
  slug: string; title: string; tagline: string; intro: string; vehicle: Vehicle; season: string; days: number;
  /** name in the traveller's language; place is the English name, for the planner. */
  stops: { name: string; place?: string; country: string; nights: number; gems: { name: string; why: string }[] }[];
  legs: { km: number; countries: { code: string; km: number }[] }[];
  tips: string[]; notCovered?: string;
  costs: DriveCosts & { km: number; hours: number; updated: string };
  /** The nights at the app's average price (5 Dec), and the price of the whole trip with them. */
  stays: { nights: number; kind: 'hotel' | 'campsite'; perNight: number; total: number };
  wholeTrip: number;
  /** The cost pages of the drives that end where the trip starts, and of its countries (26 Dec). */
  costLinks?: { town: string; toStart: { slug: string; from: string; to: string }[]; countries: { slug: string; name: string }[] };
}
export interface RoadTripCard { slug: string; title: string; tagline: string; days: number; vehicle: Vehicle; season: string; km: number; total: number; wholeTrip: number }
/** A cost page's own texts (10 Dec), written by the server in each of the six languages (fr/es/it since 12 Dec). */
export interface CostText { title: string; h1: string; description: string; intro: string[] }
export interface CountryLink { code: string; slug: string; name: string }
export interface CostRoute {
  slug: string; from: string; to: string; km: number; hours: number; note?: string; byVehicle: Record<Vehicle, DriveCosts>; updated: string;
  /** The vehicle of a /costs/<route>/<vehicle> page; null on the overview. */
  vehicle?: Vehicle | null;
  fromName?: string; toName?: string; townName?: string;
  plan?: { from: string; to: string };
  countries?: CountryLink[];
  extraTolls?: ('brenner' | 'tauern' | 'karawanken' | 'channel')[];
  /** What to know about this very route (cp.fact.<key>), read on `checked`; trip: one planned on it, open for everyone (31 Dec). */
  facts?: string[]; checked?: string; trip?: string;
  vehicleSlugs?: Record<Vehicle, string>;
  text?: CostText | null;
}
export interface CostRouteCard { slug: string; from: string; to: string; fromName?: string; toName?: string; km: number; car: number }
export interface CostCountry {
  code: string; slug: string; name: string; updated: string;
  /** "in der Schweiz", "aux Pays-Bas", "nei Paesi Bassi": the country with its "in" (all six languages since 12 Dec). */
  inName?: string;
  vignette: { label: string; price: number } | null;
  tollPerKm: number; tollsNotIncluded: boolean; warning: boolean;
  fuel: { petrol: number; diesel: number; kwh: number } | null;
  per100: Record<Vehicle, DriveCosts>;
  routes: { slug: string; from: string; to: string; fromName?: string; toName?: string }[];
  text: CostText | null;
}
/** GET /road-costs/calculator (backend: src/seo/calculator.ts). */
export interface CostCalculator {
  input: { route: string | null; rows: { code: string; km: number }[]; vehicle: Vehicle; use: number | null; back: boolean };
  result: { km: number; costs: DriveCosts } | null;
  extraTolls: string[];
  plan: { from: string; to: string; vehicle: Vehicle } | null;
  routes: { slug: string; from: string; to: string }[];
  countries: { code: string; name: string; slug: string | null; petrol: number | null; diesel: number | null; toll100: number; tollKnown: boolean; vignette: number | null; vignetteKnown: boolean }[];
  use: Record<Vehicle, number>; tollFactor: number; example: { use: number; price: number; total: number }; updated: string; text: CostText;
}
export const VEHICLE_ORDER: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];

/** The planner link for a trip or route: start, end, days and vehicle filled in. */
export const planLink = (o: { from: string; to: string; days?: number; vehicle?: Vehicle | 'rental_car' | 'rental_campervan' }) =>
  `/plan?${new URLSearchParams({ from: o.from, to: o.to, ...(o.days ? { days: String(o.days) } : {}), ...(o.vehicle ? { vehicle: o.vehicle } : {}) }).toString()}`;
