// Shapes of the public road-trip and cost-page data (backend: src/seo/roadTrips.ts).
export type Vehicle = 'car' | 'ev' | 'campervan' | 'caravan';
export interface DriveCosts { fuel: number; tolls: number; vignettes: { country: string; label: string; price: number }[]; warnings: string[]; total: number }
export interface RoadTrip {
  slug: string; title: string; tagline: string; intro: string; vehicle: Vehicle; season: string; days: number;
  stops: { name: string; country: string; nights: number; gems: { name: string; why: string }[] }[];
  legs: { km: number; countries: { code: string; km: number }[] }[];
  tips: string[]; notCovered?: string;
  costs: DriveCosts & { km: number; hours: number; updated: string };
}
export interface RoadTripCard { slug: string; title: string; tagline: string; days: number; vehicle: Vehicle; season: string; km: number; total: number }
export interface CostRoute { slug: string; from: string; to: string; km: number; hours: number; note?: string; byVehicle: Record<Vehicle, DriveCosts>; updated: string }
export interface CostRouteCard { slug: string; from: string; to: string; km: number; car: number }
export const VEHICLE_ORDER: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];

/** The planner link for a trip or route: start, end, days and vehicle filled in. */
export const planLink = (o: { from: string; to: string; days?: number; vehicle?: Vehicle }) =>
  `/plan?${new URLSearchParams({ from: o.from, to: o.to, ...(o.days ? { days: String(o.days) } : {}), ...(o.vehicle ? { vehicle: o.vehicle } : {}) }).toString()}`;
