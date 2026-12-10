import { describe, expect, it } from 'vitest';
import { CAMPER_PARTNERS, DISCOVERCARS_URL, camperSizes, carClasses, rentalPlan, rentalcarsSearchUrl } from './rental';

const trip = { from: 'Madrid', to: 'Brussels', startDate: '2026-06-04', days: 5, travellers: 2 };

describe('rentalPlan: where and when the car is picked up and dropped off', () => {
  it('picks up in the start town on the leaving day and drops off in the end town after the trip\'s days', () => {
    const p = rentalPlan({ ...trip, vehicle: 'car', rental: 'car' })!;
    expect(p).toMatchObject({ kind: 'car', rented: true, pickup: 'Madrid', dropoff: 'Brussels', oneWay: true, pickupDate: '2026-06-04', dropoffDate: '2026-06-09' });
  });

  it('treats a trip that ends where it starts as a round trip (no one-way fee)', () => {
    const p = rentalPlan({ ...trip, to: 'madrid ', vehicle: 'car' })!;
    expect(p.oneWay).toBe(false);
    expect(p.dropoff).toBe('Madrid');
  });

  it('offers a campervan to campervan and caravan trips and a car to the rest; rented only with planner.rental', () => {
    expect(rentalPlan({ ...trip, vehicle: 'campervan', rental: 'campervan' })).toMatchObject({ kind: 'campervan', rented: true });
    expect(rentalPlan({ ...trip, vehicle: 'caravan' })).toMatchObject({ kind: 'campervan', rented: false });
    expect(rentalPlan({ ...trip, vehicle: 'ev' })).toMatchObject({ kind: 'car', rented: false });
    expect(rentalPlan({ ...trip })).toMatchObject({ kind: 'car', rented: false });
  });

  it('crosses month ends and keeps old trips without a date out', () => {
    expect(rentalPlan({ ...trip, startDate: '2026-07-29T00:00:00.000Z', days: 4 })!.dropoffDate).toBe('2026-08-02');
    expect(rentalPlan({ ...trip, startDate: '' })).toBeNull();
  });
});

describe('rental links', () => {
  it('fills in the places and dates on Rentalcars.com, one way and round trip', () => {
    const one = new URL(rentalcarsSearchUrl(rentalPlan({ ...trip, rental: 'car' })!));
    expect(one.origin + one.pathname).toBe('https://www.rentalcars.com/SearchResults.do');
    expect(Object.fromEntries(one.searchParams)).toMatchObject({
      locationName: 'Madrid', dropLocationName: 'Brussels',
      puDay: '4', puMonth: '6', puYear: '2026', puHour: '10', puMinute: '0',
      doDay: '9', doMonth: '6', doYear: '2026', doHour: '10', doMinute: '0',
    });
    const round = new URL(rentalcarsSearchUrl(rentalPlan({ ...trip, to: 'Madrid' })!));
    expect(round.searchParams.get('dropLocationName')).toBe('Madrid');
  });

  it('never puts an affiliate id in the page: the server adds it on the way out (/api/track/go)', () => {
    const url = rentalcarsSearchUrl(rentalPlan(trip)!);
    expect(url).not.toMatch(/affiliateCode|a_aid/);
    expect(DISCOVERCARS_URL).toBe('https://www.discovercars.com/');
    expect(CAMPER_PARTNERS.map((p) => p.url)).toEqual(['https://roadsurfer.com/', 'https://indiecampers.com/']);
  });
});

describe('car classes and campervan sizes', () => {
  it('shows small, compact and SUV or estate, marking the one that fits the group', () => {
    expect(carClasses(2).map((c) => c.id)).toEqual(['small', 'compact', 'suv']);
    expect(carClasses(2).find((c) => c.fits)!.id).toBe('small');
    expect(carClasses(4).find((c) => c.fits)!.id).toBe('compact');
    expect(carClasses(5).find((c) => c.fits)!.id).toBe('suv');
  });

  it('shows three campervan sizes by berths, marking the one that sleeps the group', () => {
    expect(camperSizes(2).map((c) => c.id)).toEqual(['van', 'camper', 'motorhome']);
    expect(camperSizes(2).find((c) => c.fits)!.id).toBe('van');
    expect(camperSizes(3).find((c) => c.fits)!.id).toBe('camper');
    expect(camperSizes(6).find((c) => c.fits)!.id).toBe('motorhome');
  });

  it('carries no prices: those come from the rental site for the dates', () => {
    for (const c of [...carClasses(2), ...camperSizes(2)]) expect(Object.keys(c)).not.toContain('price');
  });
});
