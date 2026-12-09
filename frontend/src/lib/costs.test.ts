import { describe, expect, it } from 'vitest';
import { dayCost, tripTotal } from './costs';

const costs = {
  updated: '2026-11-22',
  overnight: 35,
  legs: [
    { fuel: 30, tolls: 10, vignettes: [], warnings: ['France: many cities need a Crit’Air sticker.'], warningCountries: ['FR'], total: 40 },
    { fuel: 20, tolls: 0, vignettes: [{ country: 'AT', label: 'Austrian 10-day vignette', price: 12.8 }], warnings: [], total: 32.8 },
  ],
};

describe('day costs', () => {
  it('adds up the legs of a day and the night', () => {
    expect(dayCost(costs, 0, 2, true)).toEqual({
      fuel: 50, tolls: 10, tollsNotIncluded: [], vignettes: costs.legs[1].vignettes, warnings: [{ text: 'France: many cities need a Crit’Air sticker.', country: 'FR' }], overnight: 35, total: 107.8,
    });
  });

  it('a rest day costs only the night, the last day has no night', () => {
    expect(dayCost(costs, 2, 2, true).total).toBe(35);
    expect(dayCost(costs, 1, 2, false).overnight).toBe(0);
  });

  it('totals the trip: every leg once and a night for each day but the last', () => {
    expect(tripTotal(costs, 3)).toBe(40 + 32.8 + 2 * 35);
  });

  it('the stay the traveller picked sets the price of that night', () => {
    expect(dayCost(costs, 2, 2, true, 89).overnight).toBe(89);
    expect(dayCost(costs, 2, 2, true, null).overnight).toBe(35);
  });

  it('the trip total uses the picked stays and the usual night for the rest', () => {
    expect(tripTotal(costs, 3, { 1: 89 })).toBe(40 + 32.8 + 89 + 35);
  });

  it('lists the countries whose tolls are not in the estimate, once each', () => {
    const no = { ...costs, legs: [{ ...costs.legs[0], tollsNotIncluded: ['NO'] }, { ...costs.legs[1], tollsNotIncluded: ['NO', 'DK'] }] };
    expect(dayCost(no as never, 0, 2, true).tollsNotIncluded).toEqual(['NO', 'DK']);
    expect(dayCost(costs, 0, 2, true).tollsNotIncluded).toEqual([]);
  });
});
