import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAN, FILTER_GROUPS, QUICK_FILTERS, suggestedDays, toGenerateRequest } from './tripPlan';

describe('trip plan', () => {
  it('turns the default plan into a generate request', () => {
    const req = toGenerateRequest({ ...DEFAULT_PLAN, from: 'Madrid', to: 'Brussels' }, new Date('2026-06-04T00:00:00Z'));
    expect(req).toMatchObject({
      startLocation: 'Madrid',
      destination: 'Brussels',
      kmPerDay: 350,
      gemsPerDay: 3,
      gemsEnabled: true,
      stayTypes: ['campsite', 'hotel'],
      days: 5,
      startDate: '2026-06-04',
      endDate: '2026-06-09',
      travellers: 2,
    });
  });

  it('suggests enough days for the route at the chosen distance', () => {
    expect(suggestedDays(1580, 350)).toBe(5);
    expect(suggestedDays(70, 350)).toBe(1);
  });

  it('has 24 filters with unique ids, and the quick row comes from them', () => {
    const ids = FILTER_GROUPS.flatMap((g) => g.options.map((o) => o.id));
    expect(ids).toHaveLength(24);
    expect(new Set(ids).size).toBe(24);
    for (const q of QUICK_FILTERS) expect(ids).toContain(q);
    expect(QUICK_FILTERS).toEqual(['family', 'friends', 'old_towns', 'nature', 'step_free']);
  });
});

describe('a plan from a link (ready-made trips and cost pages open the planner filled in)', () => {
  it('takes start, destination, days and vehicle from the address, and keeps the defaults for the rest', async () => {
    const { planFromQuery, DEFAULT_PLAN, withVehicle } = await import('./tripPlan');
    const p = planFromQuery('?from=Bergen&to=%C3%85lesund&days=7&vehicle=campervan');
    // The vehicle brings its own distance a day and stays, as when the traveller picks it.
    expect(p).toEqual(withVehicle({ ...DEFAULT_PLAN, from: 'Bergen', to: 'Ålesund', days: 7 }, 'campervan'));
  });
  it('ignores what does not fit and gives nothing without a destination', async () => {
    const { planFromQuery, DEFAULT_PLAN } = await import('./tripPlan');
    expect(planFromQuery('?to=Siena&days=99&vehicle=boat')).toEqual({ ...DEFAULT_PLAN, to: 'Siena' });
    expect(planFromQuery('')).toBeUndefined();
  });
  it('also reads ?destination= (older destination page links, launch review 16 Dec)', async () => {
    const { planFromQuery, DEFAULT_PLAN } = await import('./tripPlan');
    expect(planFromQuery('?destination=Annecy%2C%20France')).toEqual({ ...DEFAULT_PLAN, to: 'Annecy, France' });
    expect(planFromQuery('?to=Lyon&destination=Annecy')!.to).toBe('Lyon');
  });
});

describe('rental vehicles in the planner (10 Dec)', () => {
  it('offers a rental car and a rental campervan after the own vehicles', async () => {
    const { VEHICLE_CHOICES, RENTAL_CHOICES } = await import('./tripPlan');
    expect(RENTAL_CHOICES).toEqual(['rental_car', 'rental_campervan']);
    expect(VEHICLE_CHOICES).toEqual(['car', 'ev', 'campervan', 'caravan', 'rental_car', 'rental_campervan']);
  });

  it('a rental car drives like a car and a rental campervan like a campervan, with rental set', async () => {
    const { DEFAULT_PLAN, withChoice, choiceOf } = await import('./tripPlan');
    const car = withChoice(DEFAULT_PLAN, 'rental_car');
    expect(car).toMatchObject({ vehicle: 'car', rental: 'car', kmPerDay: 350 });
    expect(choiceOf(car)).toBe('rental_car');
    const van = withChoice(DEFAULT_PLAN, 'rental_campervan');
    expect(van).toMatchObject({ vehicle: 'campervan', rental: 'campervan', kmPerDay: 280, stayTypes: ['campsite'] });
    const own = withChoice(van, 'campervan');
    expect(own.rental).toBeUndefined();
    expect(choiceOf(own)).toBe('campervan');
  });

  it('sends rental with the request, and a rental car as transport rental_car', async () => {
    const { DEFAULT_PLAN, withChoice, toGenerateRequest } = await import('./tripPlan');
    const plan = { ...withChoice(DEFAULT_PLAN, 'rental_car'), from: 'Madrid', to: 'Brussels' };
    const req = toGenerateRequest(plan, new Date('2026-06-04T00:00:00Z'));
    expect(req).toMatchObject({ vehicle: 'car', rental: 'car', transportType: 'rental_car' });
    const own = toGenerateRequest({ ...DEFAULT_PLAN, from: 'A', to: 'B' }, new Date('2026-06-04T00:00:00Z'));
    expect(own.rental).toBeUndefined();
  });

  it('opens a link with vehicle=rental_campervan as a rented campervan', async () => {
    const { planFromQuery } = await import('./tripPlan');
    expect(planFromQuery('?to=Annecy&vehicle=rental_campervan')).toMatchObject({ vehicle: 'campervan', rental: 'campervan' });
    expect(planFromQuery('?to=Annecy&vehicle=car')!.rental).toBeUndefined();
  });
});
