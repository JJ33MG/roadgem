// The rental block on the trip page (10 Dec): which car or campervan to rent, where and when,
// and the partner links to book it. No prices: no partner offers RoamGem a price source yet
// (DiscoverCars and Rentalcars.com have no public price API; Booking.com's Demand API for cars
// needs a Demand API partner account), so every class says "price on the rental site for your dates".
import type { Vehicle } from './tripPlan';

export type RentalKind = 'car' | 'campervan';

export interface RentalPlan {
  kind: RentalKind;
  /** The trip was planned with this vehicle rented (planner.rental); else the block only suggests one. */
  rented: boolean;
  pickup: string;
  dropoff: string;
  /** Dropped off in another town than the pickup: rental firms add a one-way fee. */
  oneWay: boolean;
  /** yyyy-mm-dd */
  pickupDate: string;
  /** yyyy-mm-dd: the leaving day plus the trip's days (the trip's end date). */
  dropoffDate: string;
  travellers: number;
}

const DAY = 86_400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Where and when to pick up and drop off; null when the trip has no leaving day. */
export function rentalPlan(o: { from: string; to: string; startDate?: string; days: number; travellers: number; vehicle?: Vehicle; rental?: RentalKind }): RentalPlan | null {
  const day = (o.startDate ?? '').slice(0, 10);
  const start = new Date(`${day}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(start.getTime())) return null;
  const kind: RentalKind = o.rental ?? (o.vehicle === 'campervan' || o.vehicle === 'caravan' ? 'campervan' : 'car');
  const oneWay = !same(o.from, o.to);
  return {
    kind,
    rented: !!o.rental,
    pickup: o.from.trim(),
    dropoff: oneWay ? o.to.trim() : o.from.trim(),
    oneWay,
    pickupDate: day,
    dropoffDate: ymd(new Date(start.getTime() + Math.max(1, o.days) * DAY)),
    travellers: o.travellers,
  };
}

const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { day: String(d), month: String(m), year: String(y) };
};

/**
 * A Rentalcars.com search with the places and dates filled in (10:00 pick up and drop off).
 * The SearchResults.do parameters (locationName, dropLocationName, puDay/puMonth/puYear, puHour/puMinute,
 * doDay/…) are the ones in Rentalcars' own public search-result links (as shared on forums and in scraper
 * docs); Rentalcars publishes no deep-link documentation, so the format is known from those links, not a spec. The affiliateCode is added by the server
 * (RENTALCARS_AFFILIATE_ID, backend/src/utils/partners.ts); without it the link is a plain search.
 */
export function rentalcarsSearchUrl(p: RentalPlan): string {
  const pu = parts(p.pickupDate);
  const dr = parts(p.dropoffDate);
  const q = new URLSearchParams({
    locationName: p.pickup,
    dropLocationName: p.dropoff,
    puDay: pu.day, puMonth: pu.month, puYear: pu.year, puHour: '10', puMinute: '0',
    doDay: dr.day, doMonth: dr.month, doYear: dr.year, doHour: '10', doMinute: '0',
  });
  return `https://www.rentalcars.com/SearchResults.do?${q}`;
}

/** DiscoverCars has no documented search deep link, so its home page (the server adds a_aid). */
export const DISCOVERCARS_URL = 'https://www.discovercars.com/';
/** Localrent: local rental firms (Travelpayouts deep link, added by the server). */
export const LOCALRENT_URL = 'https://localrent.com/en';

/** Campervan rentals: no public search deep links, so their home pages (ROADSURFER_DEEPLINK / INDIECAMPERS_DEEPLINK on the server). */
export const CAMPER_PARTNERS = [
  { id: 'roadsurfer', name: 'Roadsurfer', url: 'https://roadsurfer.com/' },
  { id: 'indiecampers', name: 'Indie Campers', url: 'https://indiecampers.com/' },
] as const;

export type RentalClass = { id: string; seats: number; fits: boolean };

/** Small, compact and SUV or estate; the one that fits the group is marked. */
export function carClasses(travellers: number): RentalClass[] {
  const fit = travellers <= 2 ? 'small' : travellers <= 4 ? 'compact' : 'suv';
  return [
    { id: 'small', seats: 4 },
    { id: 'compact', seats: 5 },
    { id: 'suv', seats: 5 },
  ].map((c) => ({ ...c, fits: c.id === fit }));
}

/** Campervans by berths: a camper van for two, a family camper van for four, a motorhome for five or six. */
export function camperSizes(travellers: number): RentalClass[] {
  const fit = travellers <= 2 ? 'van' : travellers <= 4 ? 'camper' : 'motorhome';
  return [
    { id: 'van', seats: 2 },
    { id: 'camper', seats: 4 },
    { id: 'motorhome', seats: 6 },
  ].map((c) => ({ ...c, fits: c.id === fit }));
}
