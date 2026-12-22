// Live check 22 Dec: trip cmxz19lqy009ob39sfn50aktx (Munich → Como, 15–17 Jun 2027, car). The road Google routed
// (fixtures/munichComo.json, as stored) goes Innsbruck → Arlberg → Rhine valley → Switzerland → Como, with a Swiss
// vignette and the gem Saxer Lücke; day 2's text said "Depart Innsbruck via Brenner Pass (A13/A22)" and "Explore
// Lake Garda viewpoint at Riva del Garda", and two tips named the Brenner.
import { describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/munichComo.json';
import { decodePolyline, type RoadLeg } from './routeGems';
import { nightIndexes } from './dayGems';
import { dayPrompt } from './dayByDay';
import {
  corridorPrompt,
  crossingsOn,
  dayRoads,
  keepOnRoad,
  locateWith,
  offRoadCrossings,
  offRoadPlaces,
  townsAlong,
  writeDayOnRoad,
  type DayRoad,
} from './dayCorridor';

type Slot = { time: string; activity: string; location: string; description: string; estimatedCost: number; notes: string };
type Day = { morning: Slot; afternoon?: Slot; evening?: Slot };

const points = decodePolyline(fixture.route);
const stops = fixture.stops.map((s) => ({ lat: s.latitude, lng: s.longitude }));
const nights = nightIndexes(fixture.stops, fixture.overnights, 2);
const roads = dayRoads({ points, stops, legs: fixture.legs as RoadLeg[], nights });
const [day1, day2] = fixture.itinerary as unknown as Day[];

// Where Google puts the places the texts name (real coordinates).
const PLACES: Record<string, { lat: number; lng: number }> = {
  'riva del garda, italy': { lat: 45.885, lng: 10.8405 },
  'mittenwald, germany': { lat: 47.4425, lng: 11.2617 },
  'trento, italy': { lat: 46.0679, lng: 11.1211 },
  'feldkirch, austria': { lat: 47.2378, lng: 9.5983 },
  'chur, switzerland': { lat: 46.8508, lng: 9.532 },
  'san bernardino, switzerland': { lat: 46.4634, lng: 9.1846 },
  'bellinzona, switzerland': { lat: 46.1946, lng: 9.0244 },
  'lugano, switzerland': { lat: 46.0037, lng: 8.9511 },
};
const locate = async (place: string) => PLACES[place.toLowerCase()] ?? null;
const known = fixture.stops.map((s) => ({ name: s.location, at: { lat: s.latitude, lng: s.longitude } }));

const slot = (activity: string, location: string, description = '', notes = ''): Slot => ({ time: '', activity, location, description, estimatedCost: 0, notes });
/** Day 2 as it should read on the routed road. */
const onRoadDay2: Day = {
  morning: slot('Depart Innsbruck west through the Arlberg tunnel', 'Feldkirch, Austria', 'Coffee in Feldkirch old town before crossing into Switzerland.', 'Swiss vignette needed from the border.'),
  afternoon: slot('Lunch in Chur, then over the San Bernardino Pass', 'Chur, Switzerland', 'The A13 climbs through the Rheinwald to the San Bernardino tunnel.'),
  evening: slot('Arrive in Como for a lakeside walk', 'Como, Italy'),
};

describe('dayRoads: each day gets its part of the routed road', () => {
  it('day 1 drives Germany → Austria, day 2 Austria → Liechtenstein → Switzerland → Italy', () => {
    expect(roads.map((r) => r.countries)).toEqual([['DE', 'AT'], ['AT', 'LI', 'CH', 'IT']]);
    expect(roads.every((r) => !r.stay && r.line.length > 100)).toBe(true);
  });

  it('day 2 crosses the Arlberg and the San Bernardino, not the Brenner', () => {
    const names = crossingsOn(roads[1].line).map((c) => c.name);
    expect(names).toEqual(['Arlberg', 'San Bernardino Pass']);
    expect(crossingsOn(roads[0].line)).toEqual([]);
  });

  it('a day spent where it started is a stay day around that town', () => {
    const [, , stay] = dayRoads({ points, stops, legs: fixture.legs as RoadLeg[], nights: [1, 2, 2] });
    expect(stay).toMatchObject({ day: 3, from: 2, to: 2, stay: true, countries: [] });
    expect(stay.line).toEqual([stops[2]]);
  });
});

describe('corridorPrompt: the day prompt is given the road', () => {
  it('names the countries, the towns along it and its passes, and forbids other roads', async () => {
    const towns = await townsAlong(roads[1].line, async (p) => ({ name: p.lng > 10 ? 'Landeck' : p.lat > 46.7 ? 'Chur' : 'Bellinzona' }), ['Innsbruck, Austria', 'Como, Italy']);
    expect(towns).toEqual(['Landeck', 'Chur', 'Bellinzona']);
    const p = corridorPrompt(roads[1], towns);
    expect(p).toContain('Austria → Liechtenstein → Switzerland → Italy');
    expect(p).toContain('It passes: Landeck, Chur, Bellinzona.');
    expect(p).toContain('It crosses: Arlberg, San Bernardino Pass.');
    expect(p).not.toMatch(/Brenner/);
    expect(corridorPrompt(roads[0], [])).toContain('It crosses no major mountain pass.');
    expect(dayPrompt({ day: 2, from: 'Innsbruck', to: 'Como', destination: 'Como', rules: 'RULES', style: 'balanced', priorities: [], road: p, fix: 'FIX' })).toMatch(/RULES\n\nTHE ROAD[\s\S]*FIX/);
  });
});

describe('offRoadPlaces: the written day is checked against its road', () => {
  it('flags the Brenner Pass and Riva del Garda on day 2 as it was written', async () => {
    const off = await offRoadPlaces({ day: day2, road: roads[1], locate, known });
    expect(off.sort()).toEqual(['Brenner Pass', 'Riva del Garda, Italy']);
  });

  it('passes day 2 written along the routed road, and day 1 (Mittenwald is 22 km off: a fair detour)', async () => {
    expect(await offRoadPlaces({ day: onRoadDay2, road: roads[1], locate, known })).toEqual([]);
    expect(await offRoadPlaces({ day: day1, road: roads[0], locate, known })).toEqual([]);
  });

  it('a stay day may go 60 km out, not further', async () => {
    const stay: DayRoad = { day: 3, from: 2, to: 2, line: [stops[2]], countries: [], stay: true };
    expect(await offRoadPlaces({ day: { morning: slot('Boat to Bellagio', 'Lugano, Switzerland') }, road: stay, locate, known })).toEqual([]);
    expect(await offRoadPlaces({ day: { morning: slot('Day out', 'Trento, Italy') }, road: stay, locate, known })).toEqual(['Trento, Italy']);
  });

  it('places that Google cannot put anywhere are not flagged', async () => {
    expect(await offRoadPlaces({ day: { morning: slot('Drive', 'On the road') }, road: roads[1], locate, known })).toEqual([]);
  });
});

describe('keepOnRoad: highlights and tips written before the road', () => {
  it('drops those naming the Brenner and keeps the rest', () => {
    const highlights = keepOnRoad(fixture.highlights, points);
    const tips = keepOnRoad(fixture.tips, points);
    expect([...highlights, ...tips].join(' ')).not.toMatch(/Brenner/);
    expect(highlights).toContain("Innsbruck's Golden Roof and riverside old town.");
    expect(tips).toContain('Leave Munich early to enjoy Innsbruck without rushing.');
    expect(fixture.highlights.length - highlights.length).toBe(1);
    expect(fixture.tips.length - tips.length).toBe(1);
  });

  it('keeps passes the road does take', () => {
    expect(offRoadCrossings('Cross the San Bernardino Pass into Ticino', points)).toEqual([]);
    expect(offRoadCrossings('Brenner Pass (A13/A22) is open year-round', points)).toEqual(['Brenner Pass']);
  });
});

describe('writeDayOnRoad: a day that leaves the road is written again', () => {
  it('writes day 2 again with the off-road names refused, and keeps the version on the road', async () => {
    const write = vi.fn(async (fix?: string) => (fix ? onRoadDay2 : day2));
    const r = await writeDayOnRoad({ write, road: roads[1], locate, known });
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[1][0]).toMatch(/"Brenner Pass"/);
    expect(write.mock.calls[1][0]).toMatch(/"Riva del Garda, Italy"/);
    expect(r).toEqual({ day: onRoadDay2, offRoad: [], rewritten: true });
  });

  it('writes once when the day is on the road', async () => {
    const write = vi.fn(async () => onRoadDay2);
    expect(await writeDayOnRoad({ write, road: roads[1], locate, known })).toEqual({ day: onRoadDay2, offRoad: [], rewritten: false });
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('keeps the first version and flags it when the second is no better or fails', async () => {
    const worse: Day = { ...day2, evening: slot('Night in Trento', 'Trento, Italy') };
    let r = await writeDayOnRoad({ write: async (fix?: string) => (fix ? worse : day2), road: roads[1], locate, known });
    expect(r.day).toBe(day2);
    expect(r.offRoad.sort()).toEqual(['Brenner Pass', 'Riva del Garda, Italy']);
    r = await writeDayOnRoad({ write: async (fix?: string) => { if (fix) throw new Error('timeout'); return day2; }, road: roads[1], locate, known });
    expect(r).toMatchObject({ day: day2, rewritten: false });
    expect(r.offRoad).toHaveLength(2);
  });
});

describe('locateWith', () => {
  it('trusts Google only when its answer shares a word with the name, and asks once per name', async () => {
    const search = vi.fn(async (q: string) =>
      q.startsWith('Riva') ? [{ name: 'Riva del Garda', address: 'Riva del Garda, Italy', lat: 45.885, lng: 10.84 }] : [{ name: 'Hotel Adler', address: 'Hauptstraße 3, Landeck', lat: 47.1, lng: 10.5 }],
    );
    const at = locateWith(search);
    expect(await at('Riva del Garda, Italy')).toEqual({ lat: 45.885, lng: 10.84 });
    expect(await at('Riva del Garda, Italy')).toEqual({ lat: 45.885, lng: 10.84 });
    expect(await at('A13 motorway')).toBeNull();
    expect(search).toHaveBeenCalledTimes(2);
  });
});
