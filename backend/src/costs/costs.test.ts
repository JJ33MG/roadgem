import { describe, expect, it } from 'vitest';
import { costsForLegs, costsOfPlanner } from './costs';
import { tripCostOf } from './costs';
import { TABLES } from './tables';

const cents = (n: number) => Math.round(n * 100) / 100;

const leg = (countries: { code: string; km: number }[]) => ({ km: countries.reduce((n, c) => n + c.km, 0), hours: 4, countries });

describe('costsForLegs', () => {
  it('prices diesel for a campervan by the litre, per country', () => {
    const c = costsForLegs({ vehicle: 'campervan', legs: [leg([{ code: 'FR', km: 300 }])], stayTypes: ['campsite'] });
    expect(c.legs[0].fuel).toBe(cents(300 * 0.11 * TABLES.fuel.FR.diesel));
  });

  it('adds motorway tolls in toll countries, bigger for a campervan', () => {
    const car = costsForLegs({ vehicle: 'car', legs: [leg([{ code: 'FR', km: 300 }])], stayTypes: ['hotel'] });
    const van = costsForLegs({ vehicle: 'campervan', legs: [leg([{ code: 'FR', km: 300 }])], stayTypes: ['campsite'] });
    expect(car.legs[0].tolls).toBe(cents(300 * TABLES.tollPerKm.FR));
    expect(van.legs[0].tolls).toBeGreaterThan(car.legs[0].tolls);
  });

  it('buys a vignette once per trip, on the first leg that enters the country', () => {
    const c = costsForLegs({ vehicle: 'car', legs: [leg([{ code: 'DE', km: 200 }, { code: 'AT', km: 100 }]), leg([{ code: 'AT', km: 250 }])], stayTypes: ['hotel'] });
    expect(c.legs[0].vignettes).toEqual([{ country: 'AT', label: TABLES.vignettes.AT.label, price: TABLES.vignettes.AT.price }]);
    expect(c.legs[1].vignettes).toEqual([]);
  });

  it('adds the Swiss yearly vignette and warns about German low-emission zones', () => {
    const c = costsForLegs({ vehicle: 'car', legs: [leg([{ code: 'DE', km: 300 }, { code: 'CH', km: 80 }])], stayTypes: ['hotel'] });
    expect(c.legs[0].vignettes.map((v) => v.country)).toEqual(['CH']);
    expect(c.legs[0].warnings.join(' ')).toMatch(/Umweltplakette/);
    expect(c.legs[0].warningCountries).toContain('DE');
  });

  it('still prices a country it has no table for: average fuel, no tolls', () => {
    const c = costsForLegs({ vehicle: 'car', legs: [leg([{ code: 'SE', km: 100 }])], stayTypes: ['hotel'] });
    expect(c.legs[0].tolls).toBe(0);
    expect(c.legs[0].fuel).toBe(cents(100 * 0.065 * TABLES.fuel.default.petrol));
    expect(c.legs[0].tollsNotIncluded).toEqual([]);
  });

  // 8 Dec: Norway's road tolls and fjord ferries (and Denmark's bridges) cannot be averaged per km; the trip must say
  // they are not included instead of showing €0 tolls as if driving there were free.
  it('says tolls are not included in Norway and Denmark, with a warning, instead of €0', () => {
    const c = costsForLegs({ vehicle: 'car', legs: [leg([{ code: 'DK', km: 200 }, { code: 'NO', km: 300 }])], stayTypes: ['hotel'] });
    expect(c.legs[0].tollsNotIncluded).toEqual(['DK', 'NO']);
    expect(c.legs[0].warnings.join(' ')).toMatch(/ferries/);
    expect(c.legs[0].warnings.join(' ')).toMatch(/bridges/);
  });

  it('charges an electric car per kWh and prices the night from the first chosen stay', () => {
    const c = costsForLegs({ vehicle: 'ev', legs: [leg([{ code: 'NL', km: 100 }])], stayTypes: ['holiday_home', 'hotel'] });
    expect(c.legs[0].fuel).toBe(cents(100 * 0.18 * TABLES.fuel.NL.kwh));
    expect(c.overnight).toBe(TABLES.overnight.holiday_home);
    expect(c.updated).toBe('2026-11-22');
  });
});


describe('the toll-free route', () => {
  it('pays no motorway tolls on a toll-free route, and says what it saves against the fastest', () => {
    const fast = [{ km: 600, hours: 6, countries: [{ code: 'FR', km: 600 }] }];
    const slow = [{ km: 640, hours: 8, countries: [{ code: 'FR', km: 640 }] }];
    expect(costsForLegs({ vehicle: 'car', legs: slow, stayTypes: ['hotel'], tollFree: true }).legs[0].tolls).toBe(0);
    const c = costsOfPlanner({ vehicle: 'car', stayTypes: ['hotel'], legs: fast, alt: { legs: slow, tollFree: true } })!;
    expect(c.cheaper).toMatchObject({ tollFree: true, using: false, extraHours: 2, extraKm: 40 });
    expect(c.cheaper!.saves).toBeGreaterThan(30);
    const switched = costsOfPlanner({ vehicle: 'car', stayTypes: ['hotel'], legs: slow, tollFree: true, alt: { legs: fast, tollFree: false } })!;
    expect(switched.cheaper).toMatchObject({ tollFree: true, using: true });
    expect(switched.legs[0].tolls).toBe(0);
  });

  it('offers nothing when the toll-free route is not cheaper', () => {
    const legs = [{ km: 300, hours: 3, countries: [{ code: 'DE', km: 300 }] }];
    expect(costsOfPlanner({ vehicle: 'car', stayTypes: ['hotel'], legs, alt: { legs, tollFree: true } })!.cheaper).toBeNull();
  });
});

describe('costsOfPlanner', () => {
  it('prices a saved trip from its legs, and gives nothing for old trips without legs', () => {
    expect(costsOfPlanner({})).toBeNull();
    const c = costsOfPlanner({ vehicle: 'campervan', stayTypes: ['campsite'], legs: [leg([{ code: 'BE', km: 100 }])] });
    expect(c?.legs).toHaveLength(1);
    expect(costsOfPlanner({ vehicle: 'spaceship', legs: [leg([{ code: 'BE', km: 100 }])] })?.legs[0].fuel).toBe(cents(100 * 0.065 * TABLES.fuel.BE.petrol));
  });
});

describe('one trip cost everywhere', () => {
  const legs = [{ km: 300, hours: 3, countries: ['FR'] }, { km: 200, hours: 2, countries: ['FR'] }];
  it('is the computed costs (driving and nights), not the AI guess', () => {
    const planner = { vehicle: 'car', stayTypes: ['campsite'], legs };
    const c = costsOfPlanner(planner)!;
    const driving = c.legs.reduce((n, l) => n + l.total, 0);
    expect(tripCostOf(JSON.stringify(planner), 3, 950)).toBe(Math.round(driving + 2 * TABLES.overnight.campsite));
  });
  it('falls back to the stored total for trips made before costs existed', () => {
    expect(tripCostOf('{}', 3, 950)).toBe(950);
    expect(tripCostOf('not json', 3, 950)).toBe(950);
  });
});

describe('Norway, Denmark and ferries (QA 9 Dec)', () => {
  it('says tolls are not included on a trip that only drives in Norway', () => {
    const c = costsForLegs({ vehicle: 'ev', legs: [{ km: 180, hours: 2.5, countries: [{ code: 'NO', km: 180 }] }], stayTypes: ['hotel'] });
    expect(c.legs[0].tollsNotIncluded).toEqual(['NO']);
  });
  it('names a ferry crossing as a cost that is not included', () => {
    const c = costsForLegs({ vehicle: 'car', legs: [{ km: 300, hours: 6, countries: [{ code: 'DK', km: 150 }, { code: 'NO', km: 150 }], ferries: 1 }], stayTypes: ['hotel'] });
    expect(c.legs[0].ferries).toBe(1);
    expect(c.legs[0].warnings.some((w) => /ferry/i.test(w))).toBe(true);
  });
  it('does not claim a Danish bridge is on the route', () => {
    expect(TABLES.tollsNotIncluded.DK).toMatch(/if your route/i);
  });
});

// 25 Dec: trips to Curtea de Argeș and Brașov showed no vignette and €0 tolls. The price is not in the tables (the
// official site could not be read), so the trip says it is not included, never €0.
describe('Romania: the rovinieta', () => {
  const legs = [{ km: 137, hours: 2.5, countries: [{ code: 'RO', km: 137 }] }, { km: 50, hours: 1, countries: [{ code: 'RO', km: 50 }] }];
  it('names it once as a cost that is not included, also on a toll-free route, and never as a price', () => {
    for (const tollFree of [false, true]) {
      const c = costsForLegs({ vehicle: 'car', legs, stayTypes: ['hotel'], tollFree });
      expect(c.legs[0].tollsNotIncluded).toEqual(['RO']);
      expect(c.legs[0].warningCountries).toEqual(['RO']);
      expect(c.legs[0].warnings[0]).toMatch(/rovinieta.*not included/i);
      expect(c.legs[1].warnings).toEqual([]);
      expect(c.legs[0].vignettes).toEqual([]);
    }
  });
});
