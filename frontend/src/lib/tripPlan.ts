// The RoamGem trip planner's state and how it becomes a trip request. Defaults come from the
// approved design (docs/superpowers/specs/2026-11-19-routify-redesign-design.md).
import type { AccommodationType, Priority, TravelStyle, TripSearchParams } from '@/types';

export type StayType = 'campsite' | 'hotel' | 'holiday_home';
export type Vehicle = 'car' | 'ev' | 'campervan' | 'caravan';
export type Rental = 'car' | 'campervan';
/** What the planner offers: an own vehicle, or "I'll rent" a car or campervan. */
export type VehicleChoice = Vehicle | 'rental_car' | 'rental_campervan';

export interface TripPlan {
  from: string;
  to: string;
  days: number;
  kmPerDay: number;
  gemsPerDay: number;
  gemsEnabled: boolean;
  stayTypes: StayType[];
  filters: string[];
  vehicle: Vehicle;
  /** The car or campervan is rented for the trip (10 Dec): the trip page then helps to book it. */
  rental?: Rental;
  /** Leaving day, yyyy-mm-dd ('' until the planner fills in its default). */
  startDate: string;
  /** Stops of the shown trip this plan started from, with the nights at each (31 Dec): the plan goes through them. */
  via?: { place: string; nights: number }[];
  /** People travelling together (1 to 9): stays and rental cars are booked for all of them. */
  travellers: number;
}

export const TRAVELLERS = { min: 1, max: 9 } as const;

const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** Two weeks from today: a sensible first guess for the leaving day. */
export const defaultStartDate = (now = new Date()) => ymd(new Date(now.getTime() + 14 * 86_400_000));
/** True for today or later (compared as calendar days). */
export const notInPast = (day: string, now = new Date()) => day >= ymd(now);

export const KM_PER_DAY = { min: 100, max: 800, step: 10 } as const;
export const GEMS_PER_DAY = { min: 1, max: 6 } as const;

export const DEFAULT_PLAN: TripPlan = {
  from: '',
  to: '',
  days: 5,
  kmPerDay: 350,
  gemsPerDay: 3,
  gemsEnabled: true,
  stayTypes: ['campsite', 'hotel'],
  filters: [],
  vehicle: 'car',
  startDate: '',
  travellers: 2,
};

/** What each vehicle starts with (spec: km a day 350 / 300 / 280 / 250; campers sleep at campsites). */
export const VEHICLE_DEFAULTS: Record<Vehicle, { label: string; kmPerDay: number; stayTypes: StayType[] }> = {
  car: { label: 'Car', kmPerDay: 350, stayTypes: ['campsite', 'hotel'] },
  ev: { label: 'Electric car', kmPerDay: 300, stayTypes: ['hotel', 'holiday_home'] },
  campervan: { label: 'Campervan', kmPerDay: 280, stayTypes: ['campsite'] },
  caravan: { label: 'Caravan', kmPerDay: 250, stayTypes: ['campsite'] },
};

export const VEHICLES: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];
export const RENTAL_CHOICES = ['rental_car', 'rental_campervan'] as const satisfies readonly VehicleChoice[];
export const VEHICLE_CHOICES: VehicleChoice[] = [...VEHICLES, ...RENTAL_CHOICES];

/** The plan with a new (own) vehicle and that vehicle's distance and stays. */
export const withVehicle = (plan: TripPlan, vehicle: Vehicle): TripPlan => {
  const { rental: _own, ...rest } = plan;
  return { ...rest, vehicle, kmPerDay: VEHICLE_DEFAULTS[vehicle].kmPerDay, stayTypes: [...VEHICLE_DEFAULTS[vehicle].stayTypes] };
};

/** The plan with a planner choice: a rental car drives (and costs fuel) like a car, a rental campervan like a campervan. */
export const withChoice = (plan: TripPlan, choice: VehicleChoice): TripPlan => {
  if (choice === 'rental_car') return { ...withVehicle(plan, 'car'), rental: 'car' };
  if (choice === 'rental_campervan') return { ...withVehicle(plan, 'campervan'), rental: 'campervan' };
  return withVehicle(plan, choice);
};

/** The planner choice a plan stands for. */
export const choiceOf = (plan: Pick<TripPlan, 'vehicle' | 'rental'>): VehicleChoice => (plan.rental ? `rental_${plan.rental}` : plan.vehicle);

export const STAY_LABELS: Record<StayType, string> = {
  campsite: 'Campsites',
  hotel: 'Hotels',
  holiday_home: 'Holiday homes',
};

export const FILTER_GROUPS: { id: string; label: string; options: { id: string; label: string }[] }[] = [
  { id: 'who', label: 'Who is going', options: [
    { id: 'family', label: 'Family' }, { id: 'friends', label: 'Friends' }, { id: 'couple', label: 'Couple' },
    { id: 'solo', label: 'On my own' }, { id: 'pets', label: 'With a dog' },
  ] },
  { id: 'pace', label: 'Pace and budget', options: [
    { id: 'relaxed', label: 'Relaxed pace' }, { id: 'active', label: 'Active days' },
    { id: 'budget_tight', label: 'Tight budget' }, { id: 'budget_comfort', label: 'Comfort' }, { id: 'budget_luxury', label: 'Luxury' },
  ] },
  { id: 'interests', label: 'Interests', options: [
    { id: 'old_towns', label: 'Old towns' }, { id: 'nature', label: 'Nature' }, { id: 'food', label: 'Food and markets' },
    { id: 'castles', label: 'Castles' }, { id: 'beaches', label: 'Beaches and lakes' }, { id: 'viewpoints', label: 'Viewpoints' },
    { id: 'kids', label: 'Things for kids' },
  ] },
  { id: 'access', label: 'Access', options: [
    { id: 'step_free', label: 'Step-free' }, { id: 'short_walks', label: 'Short walks only' }, { id: 'quiet', label: 'Away from crowds' },
  ] },
  { id: 'car', label: 'Car', options: [
    { id: 'rental_car', label: 'I need a rental car' }, { id: 'ev_charging', label: 'Electric car charging' }, { id: 'no_tolls', label: 'Avoid toll roads' },
    { id: 'no_motorways', label: 'Scenic roads, no motorways' },
  ] },
];

/** The filters shown as one row under the planner; the rest live in the All filters sheet. */
export const QUICK_FILTERS = ['family', 'friends', 'old_towns', 'nature', 'step_free'];

/** Days needed to drive a route at a daily distance: never fewer than one. */
export function suggestedDays(routeKm: number, kmPerDay: number): number {
  return Math.max(1, Math.ceil(routeKm / kmPerDay));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

function travelStyleOf(filters: string[]): TravelStyle {
  if (filters.includes('family') || filters.includes('kids')) return 'family';
  if (filters.includes('food')) return 'food';
  if (filters.includes('active') || filters.includes('nature')) return 'adventure';
  if (filters.includes('relaxed')) return 'relaxation';
  if (filters.includes('solo')) return 'solo';
  return 'culture';
}

function budgetOf(filters: string[], days: number): number {
  const perDay = filters.includes('budget_luxury') ? 450 : filters.includes('budget_tight') ? 120 : 250;
  return perDay * days;
}

function prioritiesOf(plan: TripPlan): Priority[] {
  const p: Priority[] = [];
  if (plan.gemsEnabled) p.push('hidden_gems');
  if (plan.filters.includes('budget_tight')) p.push('budget_friendly');
  if (plan.filters.includes('viewpoints') || plan.filters.includes('no_motorways')) p.push('scenic');
  return p;
}

const STAY_TO_ACCOMMODATION: Record<StayType, AccommodationType> = { campsite: 'campsite', hotel: 'hotel', holiday_home: 'airbnb' };

export function toGenerateRequest(plan: TripPlan, startDate: Date): TripSearchParams {
  const end = new Date(startDate.getTime() + plan.days * 86_400_000);
  return {
    startLocation: plan.from.trim(),
    destination: plan.to.trim(),
    startDate: iso(startDate),
    endDate: iso(end),
    days: plan.days,
    budget: budgetOf(plan.filters, plan.days),
    travelStyle: travelStyleOf(plan.filters),
    priorities: prioritiesOf(plan),
    accommodationTypes: plan.stayTypes.map((s) => STAY_TO_ACCOMMODATION[s]),
    transportType: plan.rental === 'car' || plan.filters.includes('rental_car') ? 'rental_car' : 'own_car',
    kmPerDay: plan.kmPerDay,
    gemsPerDay: plan.gemsPerDay,
    gemsEnabled: plan.gemsEnabled,
    stayTypes: plan.stayTypes,
    filters: plan.filters,
    vehicle: plan.vehicle,
    ...(plan.rental ? { rental: plan.rental } : {}),
    travellers: plan.travellers,
    ...(plan.via?.length ? { via: plan.via } : {}),
  };
}

/** A plan from a link (/plan?from=…&to=…&days=…&vehicle=…), used by the ready-made trips and the cost pages.
 * `destination=` is read as `to` too: destination pages linked with it (launch review, 16 Dec). */
export function planFromQuery(search: string): TripPlan | undefined {
  const q = new URLSearchParams(search);
  const to = (q.get('to')?.trim() || q.get('destination')?.trim())?.slice(0, 120);
  if (!to) return undefined;
  let plan: TripPlan = { ...DEFAULT_PLAN, to, from: q.get('from')?.trim().slice(0, 120) ?? '' };
  const nights = (q.get('nights') ?? '').split(',').map(Number);
  const via = (q.get('via') ?? '').split('|').map((p) => p.trim().slice(0, 80)).slice(0, 8)
    .map((place, i) => ({ place, nights: Number.isInteger(nights[i]) && nights[i] >= 0 && nights[i] <= 30 ? nights[i] : 0 }))
    .filter((v) => v.place);
  if (via.length) plan = { ...plan, via };
  const days = Number(q.get('days'));
  if (Number.isInteger(days) && days >= 1 && days <= 30) plan = { ...plan, days };
  const vehicle = q.get('vehicle');
  if (VEHICLE_CHOICES.includes(vehicle as VehicleChoice)) plan = withChoice(plan, vehicle as VehicleChoice);
  // The shown trip's own choices (28 Dec): without them an ad's trip in June with hotels was planned in January at campsites.
  const stays = (q.get('stay') ?? '').split(',').filter((s): s is StayType => Object.keys(STAY_LABELS).includes(s));
  if (stays.length) plan = { ...plan, stayTypes: [...new Set(stays)] };
  const km = Number(q.get('km'));
  if (Number.isInteger(km) && km >= KM_PER_DAY.min && km <= KM_PER_DAY.max) plan = { ...plan, kmPerDay: km };
  const start = q.get('start') ?? '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(start) && !Number.isNaN(Date.parse(start)) && start > new Date().toISOString().slice(0, 10)) plan = { ...plan, startDate: start };
  return plan;
}
