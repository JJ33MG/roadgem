// Validates the body of POST /api/trips/generate, including the RoamGem planner fields
// (kilometres a day, gems a day, the gems switch, sleep types, filters), with safe defaults.

import { town, type ViaStop } from './viaStops';

export type StayType = 'campsite' | 'hotel' | 'holiday_home';
export type Vehicle = 'car' | 'ev' | 'campervan' | 'caravan';
const VEHICLES: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];
/** A vehicle the traveller rents for the trip (10 Dec): costed like their own car or campervan. */
export type Rental = 'car' | 'campervan';
const RENTALS: Rental[] = ['car', 'campervan'];

/** The vehicle and rental from the body: "rental_car" / "rental_campervan", or a vehicle with rental: 'car' | 'campervan'. */
function vehicleOf(b: Record<string, unknown>): { vehicle: Vehicle; rental?: Rental } {
  const alias = typeof b.vehicle === 'string' && b.vehicle.startsWith('rental_') ? b.vehicle.slice('rental_'.length) : null;
  const rental = RENTALS.find((r) => r === alias || r === b.rental);
  if (rental) return { vehicle: rental, rental };
  return { vehicle: VEHICLES.includes(b.vehicle as Vehicle) ? (b.vehicle as Vehicle) : 'car' };
}

export interface GenerateRequest {
  startLocation: string;
  destination: string;
  startDate: string;
  endDate: string;
  days?: number;
  budget: number;
  travelStyle: string;
  priorities: string[];
  transportType: 'own_car' | 'rental_car' | 'public';
  kmPerDay: number;
  gemsPerDay: number;
  gemsEnabled: boolean;
  stayTypes: StayType[];
  filters: string[];
  vehicle: Vehicle;
  /** Set when the car or campervan is rented for the trip; absent for the traveller's own vehicle. */
  rental?: Rental;
  /** People travelling together (1 to 9). */
  travellers: number;
  /** Stops the route goes through, with the nights at each: those of the trip an ad showed (31 Dec). */
  via?: ViaStop[];
}

/** At most 8 stops; the same names twice, the start and the end are left out. */
function viaOf(raw: unknown, ends: string[]): ViaStop[] {
  const seen = new Set(ends.map(town));
  return (Array.isArray(raw) ? raw.slice(0, 8) : [])
    .map((v) => ({ place: text((v as { place?: unknown } | null)?.place, 80), nights: clampNumber((v as { nights?: unknown } | null)?.nights, 0, 30, 0) }))
    .filter((v) => v.place && !seen.has(town(v.place)) && seen.add(town(v.place)));
}

const STAY_TYPES: StayType[] = ['campsite', 'hotel', 'holiday_home'];
const DEFAULT_STAYS: StayType[] = ['campsite', 'hotel'];

function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const text = (raw: unknown, max = 120) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');

// The planner writes one text per day, so the dates bound what a plan costs (29 Dec). The site offers 30 days.
const MAX_DAYS = 60;
const DAY_MS = 86_400_000;
/** The start of a plain date or an ISO date-time ("2027-06-04", "2027-06-04T22:00:00.000Z"), or NaN. */
const dayTime = (s: string) => (/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(s) ? new Date(s).getTime() : NaN);

export function parseGenerateBody(body: unknown): { ok: true; value: GenerateRequest } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const startLocation = text(b.startLocation);
  const destination = text(b.destination);
  const startDate = text(b.startDate);
  const endDate = text(b.endDate);
  const budget = Number(b.budget);
  if (!startLocation || !destination || !startDate || !endDate || !(budget > 0) || !Number.isFinite(budget)) {
    return { ok: false, error: 'startLocation, destination, startDate, endDate, and budget are required' };
  }
  const span = (dayTime(endDate) - dayTime(startDate)) / DAY_MS;
  if (!Number.isFinite(span)) return { ok: false, error: 'startDate and endDate must be dates (YYYY-MM-DD)' };
  if (Math.round(span) > MAX_DAYS) return { ok: false, error: `A trip can be at most ${MAX_DAYS} days` };

  const stays = Array.isArray(b.stayTypes) ? (b.stayTypes.filter((s) => STAY_TYPES.includes(s as StayType)) as StayType[]) : [];
  const filters = Array.isArray(b.filters)
    ? b.filters.filter((f): f is string => typeof f === 'string' && f.length > 0 && f.length <= 40).slice(0, 30)
    : [];
  const { vehicle, rental } = vehicleOf(b);
  const via = viaOf(b.via, [startLocation, destination]);
  // A rented car uses the existing rental_car prompt; a rented campervan has its own line (claude.ts).
  const transport = rental === 'car' ? 'rental_car' : b.transportType === 'rental_car' || b.transportType === 'public' ? b.transportType : 'own_car';

  return {
    ok: true,
    value: {
      startLocation,
      destination,
      startDate,
      endDate,
      days: b.days === undefined ? undefined : clampNumber(b.days, 1, MAX_DAYS, 1),
      budget,
      travelStyle: text(b.travelStyle, 40) || 'balanced',
      priorities: Array.isArray(b.priorities) ? b.priorities.filter((p): p is string => typeof p === 'string' && p.length > 0 && p.length <= 40).slice(0, 10) : [],
      transportType: transport,
      kmPerDay: clampNumber(b.kmPerDay, 100, 800, 350),
      gemsPerDay: clampNumber(b.gemsPerDay, 1, 6, 3),
      gemsEnabled: b.gemsEnabled !== false,
      stayTypes: stays.length ? [...new Set(stays)] : DEFAULT_STAYS,
      filters,
      vehicle,
      ...(rental ? { rental } : {}),
      travellers: b.travellers === undefined ? 2 : clampNumber(b.travellers, 1, 9, 2),
      ...(via.length ? { via } : {}),
    },
  };
}
