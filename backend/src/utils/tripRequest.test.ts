import { describe, expect, it } from 'vitest';
import { parseGenerateBody } from './tripRequest';

const base = { startLocation: 'Madrid', destination: 'Brussels', startDate: '2026-06-04', endDate: '2026-06-09', budget: 1250 };

describe('travellers', () => {
  it('keeps 1 to 9 travellers, 2 when missing', async () => {
    const { parseGenerateBody } = await import('./tripRequest');
    const base = { startLocation: 'A', destination: 'B', startDate: '2027-05-01', endDate: '2027-05-04', budget: 900 };
    const many = parseGenerateBody({ ...base, travellers: 12 });
    const none = parseGenerateBody(base);
    const four = parseGenerateBody({ ...base, travellers: 4 });
    expect(many.ok && many.value.travellers).toBe(9);
    expect(none.ok && none.value.travellers).toBe(2);
    expect(four.ok && four.value.travellers).toBe(4);
  });
});

describe('vehicle', () => {
  it('keeps a known vehicle and falls back to car', async () => {
    const { parseGenerateBody } = await import('./tripRequest');
    const base = { startLocation: 'A', destination: 'B', startDate: '2026-12-01', endDate: '2026-12-03', budget: 500 };
    const ok = parseGenerateBody({ ...base, vehicle: 'ev' });
    const bad = parseGenerateBody({ ...base, vehicle: 'bus' });
    expect(ok.ok && ok.value.vehicle).toBe('ev');
    expect(bad.ok && bad.value.vehicle).toBe('car');
  });
});

describe('parseGenerateBody', () => {
  it('refuses a request without a start', () => {
    const r = parseGenerateBody({ ...base, startLocation: '' });
    expect(r.ok).toBe(false);
  });

  it('fills the planner defaults', () => {
    const r = parseGenerateBody(base);
    expect(r).toMatchObject({ ok: true, value: { kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['campsite', 'hotel'], filters: [] } });
  });

  it('clamps kilometres a day and ignores nonsense', () => {
    expect(parseGenerateBody({ ...base, kmPerDay: 5000 })).toMatchObject({ value: { kmPerDay: 800 } });
    expect(parseGenerateBody({ ...base, kmPerDay: 20 })).toMatchObject({ value: { kmPerDay: 100 } });
    expect(parseGenerateBody({ ...base, kmPerDay: 'abc' })).toMatchObject({ value: { kmPerDay: 350 } });
    expect(parseGenerateBody({ ...base, gemsPerDay: 9 })).toMatchObject({ value: { gemsPerDay: 6 } });
  });

  it('keeps gems switched off and drops unknown stay types', () => {
    expect(parseGenerateBody({ ...base, gemsEnabled: false })).toMatchObject({ value: { gemsEnabled: false } });
    expect(parseGenerateBody({ ...base, stayTypes: ['castle'] })).toMatchObject({ value: { stayTypes: ['campsite', 'hotel'] } });
    expect(parseGenerateBody({ ...base, stayTypes: ['holiday_home', 'castle'] })).toMatchObject({ value: { stayTypes: ['holiday_home'] } });
  });

  it('keeps at most 30 short filters', () => {
    const filters = Array.from({ length: 40 }, (_, i) => `f${i}`).concat(['x'.repeat(41)]);
    const r = parseGenerateBody({ ...base, filters });
    expect(r.ok && r.value.filters).toHaveLength(30);
  });
});

describe('plannerPrompt', () => {
  it('plans for the vehicle: campervans and caravans avoid narrow old centres and sleep at campsites', async () => {
    const { plannerPrompt } = await import('./claude');
    const t = plannerPrompt({ kmPerDay: 280, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['campsite'], filters: [], vehicle: 'campervan' }, 'own_car');
    expect(t).toContain('VEHICLE: campervan');
    expect(t).toContain('narrow');
    const ev = plannerPrompt({ kmPerDay: 300, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['hotel'], filters: [], vehicle: 'ev' }, 'own_car');
    expect(ev).toContain('VEHICLE: electric car');
  });

  it('ties every day to its own overnight stop and keeps gem labels out of the day text', async () => {
    const { plannerPrompt } = await import('./claude');
    const t = plannerPrompt({ kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['hotel'], filters: [] }, 'own_car');
    expect(t).toContain('Day N drives from stop N to stop N+1');
    expect(t).toContain('the evening of day N is in stop N+1');
    expect(t).toContain('Never call a place a "road gem" or "hidden gem"');
  });

  it('asks for the daily distance and no padding on short routes', async () => {
    const { plannerPrompt } = await import('./claude');
    const t = plannerPrompt({ kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['campsite', 'hotel'], filters: [] }, 'own_car');
    expect(t).toContain('near 350 km');
    expect(t).toContain('never more than 420 km');
    expect(t).toContain('do NOT add extra driving');
    expect(t).toContain('about 3 short stops');
  });

  it('forbids gems when the traveller switched them off', async () => {
    const { plannerPrompt } = await import('./claude');
    const t = plannerPrompt({ kmPerDay: 350, gemsPerDay: 3, gemsEnabled: false, stayTypes: ['holiday_home'], filters: ['family'] }, 'own_car');
    expect(t).toContain('NO GEMS');
    expect(t).not.toContain('short stops');
    expect(t).toContain('holiday homes');
    expect(t).toContain('family');
  });

  // Launch QA 9 Dec (S11): a December plan routed over Rv63 and suggested Gamle Strynefjellsvegen.
  it('tells the model the travel season and not to route over seasonal roads that are closed then', async () => {
    const { plannerPrompt } = await import('./claude');
    const t = plannerPrompt({ kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['hotel'], filters: [], startDate: '2026-12-12', endDate: '2026-12-18' }, 'own_car');
    expect(t).toMatch(/winter/i);
    expect(t).toContain('Gamle Strynefjellsvegen');
    expect(t).toMatch(/never route over/i);
    const noDates = plannerPrompt({ kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['hotel'], filters: [] }, 'own_car');
    expect(noDates).not.toMatch(/TRAVEL DATES/);
  });
});

describe('rental vehicles (10 Dec: a rental car or campervan the trip page helps to book)', () => {
  const body = { startLocation: 'A', destination: 'B', startDate: '2027-05-01', endDate: '2027-05-04', budget: 900 };

  it('reads "rental_car" as a car that is rented, costed like a car', () => {
    const r = parseGenerateBody({ ...body, vehicle: 'rental_car' });
    expect(r.ok && r.value.vehicle).toBe('car');
    expect(r.ok && r.value.rental).toBe('car');
    expect(r.ok && r.value.transportType).toBe('rental_car');
  });

  it('reads "rental_campervan" as a campervan that is rented, costed like a campervan', () => {
    const r = parseGenerateBody({ ...body, vehicle: 'rental_campervan' });
    expect(r.ok && r.value.vehicle).toBe('campervan');
    expect(r.ok && r.value.rental).toBe('campervan');
  });

  it('accepts rental next to the vehicle, and makes the vehicle match what is rented', () => {
    const r = parseGenerateBody({ ...body, vehicle: 'caravan', rental: 'campervan' });
    expect(r.ok && r.value.vehicle).toBe('campervan');
    expect(r.ok && r.value.rental).toBe('campervan');
    const c = parseGenerateBody({ ...body, vehicle: 'car', rental: 'car' });
    expect(c.ok && c.value.rental).toBe('car');
  });

  it('leaves own vehicles alone and ignores an unknown rental', () => {
    const own = parseGenerateBody({ ...body, vehicle: 'campervan' });
    expect(own.ok && own.value.rental).toBeUndefined();
    expect(own.ok && own.value.transportType).toBe('own_car');
    const bad = parseGenerateBody({ ...body, vehicle: 'ev', rental: 'boat' });
    expect(bad.ok && bad.value.vehicle).toBe('ev');
    expect(bad.ok && bad.value.rental).toBeUndefined();
  });
});

describe('plannerPrompt with a rented campervan', () => {
  it('tells the plan the campervan is collected at the start, and says nothing for an own campervan', async () => {
    const { plannerPrompt } = await import('./claude');
    const p = { kmPerDay: 280, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['campsite' as const], filters: [], vehicle: 'campervan' as const };
    expect(plannerPrompt({ ...p, rental: 'campervan' }, 'own_car')).toMatch(/campervan is rented/);
    expect(plannerPrompt(p, 'own_car')).not.toMatch(/RENTAL/);
  });
});

describe('a plan of a bounded size (29 Dec)', () => {
  const plan = { startLocation: 'Madrid', destination: 'Brussels', startDate: '2027-06-04', endDate: '2027-06-09', budget: 1250 };

  it('refuses dates that are no dates and a trip of more than 60 days', () => {
    for (const dates of [{ startDate: 'soon' }, { endDate: 'later' }, { startDate: '2027-13-45' }, { endDate: '3027-06-09' }, { endDate: '+123456-01-01' }]) {
      expect(parseGenerateBody({ ...plan, ...dates }).ok).toBe(false);
      expect(parseGenerateBody({ ...plan, ...dates, days: 5 }).ok).toBe(false);
    }
  });

  it('keeps what the site sends: plain dates and ISO date-times, up to 60 days', () => {
    expect(parseGenerateBody({ ...plan, days: 5 })).toMatchObject({ ok: true, value: { days: 5, startDate: '2027-06-04' } });
    expect(parseGenerateBody({ ...plan, startDate: '2027-06-04T22:00:00.000Z', endDate: '2027-06-09T22:00:00.000Z' }).ok).toBe(true);
    expect(parseGenerateBody({ ...plan, endDate: '2027-08-03' }).ok).toBe(true);
    expect(parseGenerateBody({ ...plan, endDate: '2027-08-05' }).ok).toBe(false);
  });

  it('keeps the texts that go into the prompt short, and the budget a real number', () => {
    const r = parseGenerateBody({
      ...plan, startLocation: 'A'.repeat(5000), destination: `B\n\n${'b'.repeat(5000)}`, travelStyle: 'c'.repeat(5000), priorities: Array.from({ length: 500 }, () => 'd'.repeat(500)),
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.value.startLocation).toHaveLength(120);
    expect(r.value.destination.length).toBeLessThanOrEqual(120);
    expect(r.value.destination).not.toContain('\n');
    expect(r.value.travelStyle.length).toBeLessThanOrEqual(40);
    expect(r.value.priorities.join('').length).toBeLessThanOrEqual(400);
    expect(parseGenerateBody({ ...plan, budget: 'Infinity' }).ok).toBe(false);
  });
});
