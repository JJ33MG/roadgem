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
}
export interface RoadTripCard { slug: string; title: string; tagline: string; days: number; vehicle: Vehicle; season: string; km: number; total: number; wholeTrip: number }
export interface CostRoute { slug: string; from: string; to: string; km: number; hours: number; note?: string; byVehicle: Record<Vehicle, DriveCosts>; updated: string }
export interface CostRouteCard { slug: string; from: string; to: string; km: number; car: number }
export const VEHICLE_ORDER: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];

/** The planner link for a trip or route: start, end, days and vehicle filled in. */
export const planLink = (o: { from: string; to: string; days?: number; vehicle?: Vehicle | 'rental_car' | 'rental_campervan' }) =>
  `/plan?${new URLSearchParams({ from: o.from, to: o.to, ...(o.days ? { days: String(o.days) } : {}), ...(o.vehicle ? { vehicle: o.vehicle } : {}) }).toString()}`;
