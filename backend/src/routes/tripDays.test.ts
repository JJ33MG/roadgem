// Writing the day texts (25 Dec): each day gets its routed road, days in one town know each other, and a day that
// repeats another or leaves the road is written once more.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  trip: { findUnique: vi.fn(async (_a: unknown): Promise<unknown> => null), update: vi.fn(async (_a: unknown) => ({})) },
  tripDay: { create: vi.fn(async (_a: unknown) => ({})) },
}));
const claude = vi.hoisted(() => ({ generateTripSkeleton: vi.fn(), generateExperiences: vi.fn(async () => []), generateTripDay: vi.fn() }));
vi.mock('../utils/prisma', () => ({ prisma: db }));
vi.mock('../utils/claude', () => claude);
import { fillDays } from './trips';

type Ask = { day: number; road?: { km: number; roads: string[] } | null; already?: string[]; fix?: string[] };
const slot = (activity: string, location: string, description = '') => ({ time: '', activity, location, description, estimatedCost: 0, notes: '' });
const PORTREE = 'Portree, Isle of Skye, United Kingdom';
const trip = {
  id: 't1', days: 4, destination: PORTREE, startLocation: 'Glasgow', startDate: '2027-06-15', endDate: '2027-06-19', travelStyle: 'balanced', priorities: '[]', hiddenGems: '[]', itineraryDays: [],
  stops: JSON.stringify([{ location: 'Glasgow', latitude: 55.86, longitude: -4.25 }, { location: 'Glencoe', latitude: 56.68, longitude: -5 }, { location: PORTREE, latitude: 57.41, longitude: -6.19 }]),
  planner: JSON.stringify({ gemsEnabled: false, transportType: 'own_car', overnights: ['Glencoe', PORTREE, PORTREE, PORTREE], legs: [{ km: 140, hours: 2.1, countries: [], roads: ['A82'] }, { km: 207, hours: 3.2, countries: [], roads: ['A82', 'A87'] }] }),
};
const saved = () => db.tripDay.create.mock.calls.map((c) => (c[0] as { data: { day: number; activities: { create: { slot: string; activity: string; description: string }[] } } }).data);

describe('fillDays', () => {
  beforeEach(() => { vi.clearAllMocks(); db.trip.findUnique.mockResolvedValue(trip); });

  it('gives a driving day its road, and tells later days in the same town what is already planned', async () => {
    claude.generateTripDay.mockImplementation(async (i: Ask) => ({ day: i.day, overnight: '', morning: slot(`Sight ${i.day}`, `Place ${i.day}`) }));
    await fillDays('t1');
    const asks = claude.generateTripDay.mock.calls.map((c) => c[0] as Ask).sort((a, b) => a.day - b.day);
    expect(asks).toHaveLength(4);
    expect(asks[0].road).toMatchObject({ km: 140, roads: ['A82'] });
    expect(asks[1].road).toMatchObject({ km: 207 });
    expect(asks[2].road).toBeNull();
    expect(asks[3].already).toEqual(expect.arrayContaining(['Sight 2 (Place 2)', 'Sight 3 (Place 3)']));
  });

  it('writes a repeated day once more, with the reason (Old Man of Storr on day 3 and day 4)', async () => {
    claude.generateTripDay.mockImplementation(async (i: Ask) => ({
      day: i.day, overnight: '', morning: i.fix ? slot('Fairy Pools walk', 'Glenbrittle, Isle of Skye') : i.day < 3 ? slot(`Drive ${i.day}`, `Place ${i.day}`) : slot('Old Man of Storr Hike', 'The Storr, Isle of Skye'),
    }));
    await fillDays('t1');
    const again = claude.generateTripDay.mock.calls.map((c) => c[0] as Ask).filter((a) => a.fix);
    expect(again.map((a) => a.day)).toEqual([4]);
    expect(again[0].fix!.join()).toContain('Old Man of Storr');
    expect(saved().find((d) => d.day === 4)!.activities.create[0].activity).toBe('Fairy Pools walk');
  });

  it('asks at most twice, keeps the first when the second is no better, and leaves out the wrong distance', async () => {
    claude.generateTripDay.mockImplementation(async (i: Ask) => ({ day: i.day, overnight: '', morning: slot(`Drive ${i.day}`, `Place ${i.day}`, i.day === 1 ? 'Head north. Roughly 170 km today.' : '') }));
    await fillDays('t1');
    expect(claude.generateTripDay.mock.calls.filter((c) => (c[0] as Ask).day === 1)).toHaveLength(2);
    expect(saved().find((d) => d.day === 1)!.activities.create[0].description).toBe('Head north.');
  });

  it('asks once more when an answer is not valid JSON, so the day is not lost (2 Jan: Narvik to Svolvaer)', async () => {
    let first = true;
    claude.generateTripDay.mockImplementation(async (i: Ask) => {
      if (i.day === 1 && first) { first = false; throw new SyntaxError('Expected double-quoted property name in JSON at position 1648'); }
      return { day: i.day, overnight: '', morning: slot(`Sight ${i.day}`, `Place ${i.day}`) };
    });
    await fillDays('t1');
    expect(saved().map((d) => d.day).sort()).toEqual([1, 2, 3, 4]);
  });

  it('does not ask again when the model itself refuses (no credit, outage)', async () => {
    claude.generateTripDay.mockImplementation(async (i: Ask) => {
      if (i.day === 1) throw new Error('400 Your credit balance is too low');
      return { day: i.day, overnight: '', morning: slot(`Sight ${i.day}`, `Place ${i.day}`) };
    });
    await fillDays('t1');
    expect(claude.generateTripDay.mock.calls.filter((c) => (c[0] as Ask).day === 1)).toHaveLength(1);
  });

  it('writes only the missing day on a retry, knowing the days already there', async () => {
    db.trip.findUnique.mockResolvedValue({ ...trip, itineraryDays: [1, 2, 3].map((day) => ({ day, activities: [{ slot: 'morning', activity: `Sight ${day}`, location: `Place ${day}` }] })) });
    claude.generateTripDay.mockImplementation(async (i: Ask) => ({ day: i.day, overnight: '', morning: slot('New', 'Elsewhere') }));
    await fillDays('t1');
    expect(claude.generateTripDay).toHaveBeenCalledTimes(1);
    expect((claude.generateTripDay.mock.calls[0][0] as Ask).already).toContain('Sight 3 (Place 3)');
  });

  it('sends nobody through Bosnia on a road that stays in Croatia: asked again, then cut (31 Dec)', async () => {
    const r = JSON.parse(readFileSync(join(__dirname, '../costs/fixtures/tollRoutes.json'), 'utf8'))['split-dubrovnik'];
    db.trip.findUnique.mockResolvedValue({
      ...trip, days: 1, destination: 'Dubrovnik, Croatia', startLocation: 'Split', stops: JSON.stringify([{ location: 'Split, Croatia', latitude: 43.5081, longitude: 16.4402 }, { location: 'Dubrovnik, Croatia', latitude: 42.6507, longitude: 18.0944 }]),
      planner: JSON.stringify({ gemsEnabled: false, transportType: 'own_car', overnights: ['Dubrovnik, Croatia'], route: r.route, legs: r.legs }),
    });
    claude.generateTripDay.mockImplementation(async (i: Ask) => ({ day: i.day, overnight: '', morning: slot('Leave Split', 'Split, Croatia', 'Follow the coast. Cross briefly into Bosnia at Neum.'), afternoon: slot('Lunch in Neum', 'Neum, Bosnia and Herzegovina', 'Eat by the sea.') }));
    await fillDays('t1');
    const asks = claude.generateTripDay.mock.calls.map((c) => c[0] as Ask & { road: { countries: string[] } });
    expect(asks).toHaveLength(2);
    expect(asks[0].road.countries).toEqual(['HR']);
    expect(asks[1].fix!.join()).toContain('stays in Croatia');
    const [morning, afternoon] = saved()[0].activities.create;
    expect(morning).toMatchObject({ activity: 'Leave Split', description: 'Follow the coast.' });
    expect(afternoon).toMatchObject({ activity: 'Dubrovnik', description: '' });
  });
});
