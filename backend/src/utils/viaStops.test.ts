// 31 Dec: "Plan my trip to Split" on the ad of Zagreb → Plitvice Lakes → Split gave a trip without a night at Plitvice.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.hoisted(() => vi.fn());
vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = { create }; } }));
vi.mock('./prisma', () => ({ prisma: {} }));
vi.mock('./plannerHealth', () => ({ recordClaudeCall: vi.fn(), classifyPlannerError: () => 'other' }));
import { generateTripSkeleton, type PlannerOptions } from './claude';
import { planNights } from './dayDistance';
import { parseGenerateBody } from './tripRequest';
import { fixedNights, missedStops, viaLine } from './viaStops';

const via = [{ place: 'Plitvice Lakes, Croatia', nights: 1 }];
const stops = (...names: string[]) => names.map((location) => ({ location, latitude: 45, longitude: 15 }));
const good = { stops: stops('Zagreb, Croatia', 'Plitvice Lakes, Croatia', 'Split, Croatia'), overnights: ['Plitvice Lakes, Croatia', 'Split, Croatia', 'Split, Croatia'] };
const without = { stops: stops('Zagreb, Croatia', 'Split, Croatia'), overnights: ['Split, Croatia', 'Split, Croatia', 'Split, Croatia'] };

describe('the stops of the shown trip in the visitor\'s own plan', () => {
  it('sees a chosen stop that was dropped, or lost its night; a stop named as far off the way is fine', () => {
    expect(missedStops(good, via)).toEqual([]);
    expect(missedStops(without, via)).toEqual(['Plitvice Lakes, Croatia']);
    expect(missedStops({ ...good, overnights: without.overnights }, via)).toEqual(['Plitvice Lakes, Croatia']);
    expect(missedStops({ ...without, leftOut: ['Plitvice Lakes'] }, via)).toEqual([]);
    expect(missedStops({ stops: stops('Zagreb', 'Plitvice Lakes National Park, Croatia', 'Split'), overnights: ['Plitvice Lakes National Park, Croatia'] }, via)).toEqual([]);
    expect(missedStops(without, undefined)).toEqual([]);
  });

  it('the daily-distance check moved this night (132 + 262 km at 200 km a day); a chosen night stays', () => {
    const o = { legKm: [132, 262], nights: [1, 2, 2], kmPerDay: 200 };
    expect(planNights(o)?.nights[0]).toEqual({ atKm: 197 }); // the town of Pavlovac Vrebački
    const fixed = fixedNights(good.overnights, via, [132, 262, 0], 200);
    expect(fixed).toEqual([true, true, true]);
    expect(planNights({ ...o, fixed })).toEqual({ nights: [{ stop: 1 }, { stop: 2 }, { stop: 2 }], changed: false });
    // From much farther away only the chosen night stays; the others may move along the road.
    expect(fixedNights(['Graz', 'Plitvice Lakes', 'Split'], via, [500, 250, 262], 200)).toEqual([false, true, false]);
    expect(fixedNights(good.overnights, undefined, [132, 262, 0], 200)).toBeUndefined();
    expect(planNights({ legKm: [100, 500, 100], nights: [1, 2, 3], kmPerDay: 200, fixed: [true, false, false] })?.nights[0]).toEqual({ stop: 1 });
  });

  it('reads the stops from the request: at most 8, clean, never the start or the end', () => {
    const base = { startLocation: 'Zagreb', destination: 'Split, Croatia', startDate: '2027-06-08', endDate: '2027-06-11', budget: 750 };
    const read = (v: unknown) => { const r = parseGenerateBody({ ...base, via: v }); return r.ok ? r.value.via : null; };
    expect(read(via)).toEqual(via);
    expect(read([{ place: ' Plitvice   Lakes ', nights: 99 }, { place: 'plitvice lakes' }, { place: 'Split' }, { place: 'Zagreb, Croatia' }, null, 'x', { nights: 1 }])).toEqual([{ place: 'Plitvice Lakes', nights: 30 }]);
    expect(read(Array.from({ length: 20 }, (_, i) => ({ place: `Town${i}`, nights: 0 })))).toHaveLength(8);
    for (const none of [undefined, [], 'Plitvice', {}]) expect(read(none)).toBeUndefined();
  });
});

describe('the route\'s prompt', () => {
  const options: PlannerOptions = { kmPerDay: 200, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['hotel'], filters: [], via };
  const answer = (o: object) => ({ content: [{ type: 'text', text: JSON.stringify({ totalCost: 1, highlights: [], tips: [], ...o }) }] });
  const plan = (o = options) => generateTripSkeleton('Zagreb, Croatia', 'Split, Croatia', 3, 750, 'culture', [], 'own_car', o);
  const asked = (i: number) => (create.mock.calls[i][0] as { messages: { content: string }[] }).messages[0].content;
  beforeEach(() => create.mockReset());

  it('names the chosen stops and their nights; one call when the plan has them', async () => {
    create.mockResolvedValue(answer(good));
    expect((await plan()).overnights).toEqual(good.overnights);
    expect(create).toHaveBeenCalledTimes(1);
    expect(asked(0)).toContain('the route goes through "Plitvice Lakes, Croatia" (sleep there 1 night)');
  });
  it('asks once more when a chosen stop is missing, and keeps the better plan', async () => {
    create.mockResolvedValueOnce(answer(without)).mockResolvedValueOnce(answer(good));
    expect((await plan()).stops).toHaveLength(3);
    expect(asked(1)).toContain('An earlier plan forgot Plitvice Lakes, Croatia');
    create.mockReset();
    create.mockResolvedValueOnce(answer(without)).mockRejectedValueOnce(new Error('busy'));
    expect((await plan()).stops).toHaveLength(2);
  });
  it('says nothing without chosen stops', async () => {
    create.mockResolvedValue(answer(without));
    await plan({ ...options, via: undefined });
    expect(create).toHaveBeenCalledTimes(1);
    expect(asked(0)).not.toContain('STOPS THE TRAVELLER CHOSE');
    expect(viaLine([])).toBe('');
  });
});
