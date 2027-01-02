// The day texts against the real road (25 Dec, found on real trips): text over another road than the route, days that
// repeat each other, kilometres that do not match the page.
import { describe, expect, it } from 'vitest';
import type { PlannedDay } from './dayByDay';
import { dayPrompt } from './dayByDay';
import { dayRoad, dayProblems, dropWrongDistances, roadsFromSteps, stayChains, tidyPlan, wrongDistance, dropForbidden } from './dayRoute';
import type { LatLng } from './routeGems';

const slot = (activity: string, location = '', description = '', notes = '') => ({ time: '9:00', activity, location, description, estimatedCost: 0, notes });
const day = (n: number, overnight: string, m: ReturnType<typeof slot>, a?: ReturnType<typeof slot>, places?: PlannedDay['places']): PlannedDay => ({ day: n, overnight, morning: m, ...(a ? { afternoon: a } : {}), ...(places ? { places } : {}) });

const encode = (pts: LatLng[]) => {
  let out = '', pLat = 0, pLng = 0;
  const one = (v: number) => { let n = v < 0 ? ~(v << 1) : v << 1; while (n >= 0x20) { out += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; } out += String.fromCharCode(n + 63); };
  for (const p of pts) { const la = Math.round(p.lat * 1e5), ln = Math.round(p.lng * 1e5); one(la - pLat); one(ln - pLng); pLat = la; pLng = ln; }
  return out;
};
// Sibiu → Curtea de Argeș through the Olt valley (trip cmy2gcixv00wc11ahkz47tdwt).
const SIBIU = { location: 'Sibiu, Romania', latitude: 45.7983, longitude: 24.1256 };
const ARGES = { location: 'Curtea de Argeș, Romania', latitude: 45.1333, longitude: 24.6833 };
const OLT = [{ lat: 45.7983, lng: 24.1256 }, { lat: 45.65, lng: 24.27 }, { lat: 45.36, lng: 24.3 }, { lat: 45.1, lng: 24.37 }, { lat: 45.1333, lng: 24.6833 }];
const oltTrip = { route: encode(OLT), legs: [{ km: 137, hours: 2.5, countries: [], roads: ['DN7', 'E81', 'DN73C'] }], overnights: Array(3).fill(ARGES.location) };
const oltDay1 = dayRoad(oltTrip, [SIBIU, ARGES], 3, 1)!;

describe('roadsFromSteps: the road numbers a leg really drives', () => {
  it('reads the numbers after "onto" and "on", with at least 2 km, never a sign or exit', () => {
    expect(roadsFromSteps([
      { distanceKm: 0.4, instruction: 'Head south on Strada X' },
      { distanceKm: 80, instruction: 'Continue onto <b>DN7/E81</b>' },
      { distanceKm: 1, instruction: 'Take exit 5 onto A1' },
      { distanceKm: 30, instruction: 'At the roundabout, take the 2nd exit onto DN73C toward A3' },
    ])).toEqual(['DN7', 'E81', 'DN73C']);
  });
});

describe('dayRoad: what a day drives', () => {
  it('gives the km, hours, road numbers and line of a driving day, null for a day that stays', () => {
    expect(oltDay1).toMatchObject({ km: 137, hours: 2.5, roads: ['DN7', 'E81', 'DN73C'] });
    expect(oltDay1.line.length).toBeGreaterThan(3);
    expect(dayRoad(oltTrip, [SIBIU, ARGES], 3, 2)).toBeNull();
    expect(dayRoad({ overnights: [ARGES.location] }, [SIBIU, ARGES], 1, 1)).toBeNull();
  });

  it('takes the way back, not the way out, on a round trip', () => {
    const a = { location: 'A', latitude: 50, longitude: 5 }, b = { location: 'B', latitude: 50, longitude: 6 };
    const line = [{ lat: 50, lng: 5 }, { lat: 50.3, lng: 5.5 }, { lat: 50, lng: 6 }, { lat: 49.7, lng: 5.5 }, { lat: 50, lng: 5 }];
    const back = dayRoad({ route: encode(line), legs: [{ km: 100, hours: 1, countries: [] }, { km: 100, hours: 1, countries: [] }], overnights: ['B', 'C'] }, [a, b, { ...a, location: 'C' }], 2, 2)!;
    expect(back.km).toBe(100);
    expect(back.line.every((p) => p.lat <= 50.01)).toBe(true);
  });
});

describe('dayProblems: what is wrong with a written day', () => {
  it('finds a road and a place that are not on the route (Sibiu → Curtea de Argeș over the Transfăgărășan)', () => {
    const d = day(1, ARGES.location, slot('Drive via DN1/E68', 'Sibiu'), slot('Stops along DN7C', 'Vidraru Dam'), [{ name: 'Vidraru Dam', latitude: 45.3667, longitude: 24.6306 }, { name: 'Cozia Monastery', latitude: 45.2714, longitude: 24.3156 }]);
    const p = dayProblems(d, { road: oltDay1, earlier: [], base: ARGES.location }).join(' | ');
    expect(p).toContain('DN7C');
    expect(p).toContain('Vidraru Dam');
    expect(p).not.toContain('Cozia');
  });

  it('is happy with a day over the real road, and does not judge excursions on a day that stays', () => {
    const d = day(1, ARGES.location, slot('Drive down the Olt valley on the DN7', 'Sibiu'), slot('Cozia Monastery', 'Călimănești'), [{ name: 'Cozia Monastery', latitude: 45.2714, longitude: 24.3156 }]);
    expect(dayProblems(d, { road: oltDay1, earlier: [], base: ARGES.location })).toEqual([]);
    expect(dayProblems({ ...d, day: 2, places: [{ name: 'Vidraru Dam', latitude: 45.3667, longitude: 24.6306 }] }, { road: null, earlier: [], base: ARGES.location })).toEqual([]);
  });

  it('finds a ferry the road does not take (2 Jan: "short ferry on the E10", Narvik to Svolvær), in any of our languages', () => {
    const road = (ferries?: number) => ({ km: 221, hours: 3.4, roads: ['E10'], line: [], ...(ferries ? { ferries } : {}) });
    const d = (text: string) => day(1, 'Svolvær', slot('Drive the E10', 'Lødingen', text));
    for (const text of ['Take the short ferry on the E10.', 'Neem de veerboot.', 'Mit der Fähre weiter.', 'Prenez le traversier.', 'Toma el transbordador.', 'Prendi il traghetto.']) {
      expect(dayProblems(d(text), { road: road(), earlier: [], base: 'Svolvær' }).join()).toContain('no ferry');
      expect(dayProblems(d(text), { road: road(1), earlier: [], base: 'Svolvær' })).toEqual([]);
    }
    expect(dayProblems(d('Fahre auf der E10 nach Svolvær.'), { road: road(), earlier: [], base: 'Svolvær' })).toEqual([]); // "drive", no ferry
    expect(dayProblems(d('Cross the bridge by the harbour.'), { road: road(), earlier: [], base: 'Svolvær' })).toEqual([]);
    expect(dayRoad({ legs: [{ km: 10, hours: 1, countries: [], ferries: 1 }], overnights: ['B'] }, [{ location: 'A' }, { location: 'B' }], 1, 1)).toMatchObject({ ferries: 1 });
  });

  it('finds a day that repeats an earlier one (Brașov, trip cmy2gchw600tw11ah3vxx0kyl), never the evening in town', () => {
    const d2 = day(2, 'Brașov, Romania', slot('Visit Bran Castle', 'Bran, Romania'), slot('Explore Râșnov Fortress', 'Râșnov, Romania'));
    const d3 = day(3, 'Brașov, Romania', slot('See the castle of Bran', 'Bran, Brașov County, Romania'), slot('Explore Râșnov Fortress and Old Town', 'Râșnov, Brașov County, Romania'));
    const p = dayProblems(d3, { road: null, earlier: [d2], base: 'Brașov, Romania' });
    expect(p.join(' ')).toMatch(/Bran.*Râșnov/);
    const free = day(3, 'Brașov, Romania', slot('Hike up Tâmpa', 'Brașov, Romania'), slot('Visit Prejmer church', 'Prejmer, Romania'));
    const town2 = day(2, 'Brașov, Romania', slot('Visit the Black Church', 'Brașov, Romania'));
    expect(dayProblems(free, { road: null, earlier: [d2, town2], base: 'Brașov, Romania' })).toEqual([]);
  });

  it('finds kilometres that do not match the day', () => {
    expect(dayProblems(day(1, ARGES.location, slot('Drive', 'Sibiu', 'Roughly 170 km of mountain road.')), { road: oltDay1, earlier: [], base: '' }).join()).toContain('170 km');
  });
});

describe('distances in the text', () => {
  it('knows a wrong distance from a right one and from a short walk', () => {
    expect(wrongDistance('Roughly 170 km through the hills', [140])).toBe('170 km');
    expect(wrongDistance('About 60 km a day', [129])).toBe('60 km');
    expect(wrongDistance('Drive about 135 km', [140])).toBeNull();
    expect(wrongDistance('A 5 km hike, 30 km from town', [140])).toBeNull();
    expect(wrongDistance('About 87 miles', [140])).toBeNull();
    expect(wrongDistance('Rund 1.057 Kilometer', [1057])).toBeNull();
  });

  it('takes the sentence with a wrong distance out of a day, and keeps the rest', () => {
    const d = dropWrongDistances(day(1, 'X', slot('Drive', 'A', 'Head north early. Roughly 170 km today.', 'About 170 km')), [140]);
    expect(d.morning.description).toBe('Head north early.');
    expect(d.morning.notes).toBe('');
  });
});

describe('tidyPlan: the route texts were written before the road was known', () => {
  const plan = {
    stops: [{ location: 'Sibiu', latitude: 1, longitude: 1, description: 'Old town. About 60 km a day.' }],
    highlights: ['Drive the spectacular Transfăgărășan highway', 'Curtea de Argeș Monastery'],
    tips: ['Fuel up in Sibiu; stations are sparse on the Transfăgărășan.', 'Expect about 60 km a day.', 'Carry cash.'],
  };
  it('drops a mountain road the route does not take and wrong distances', () => {
    const t = tidyPlan(plan, { points: OLT, legKm: [137], startDate: '2027-07-13', endDate: '2027-07-15' });
    expect(t.highlights).toEqual(['Curtea de Argeș Monastery']);
    expect(t.tips).toEqual(['Carry cash.']);
    expect(t.stops[0].description).toBe('Old town.');
  });
  it('keeps the pass when the route takes it, and the warning that it is closed', () => {
    const over = [{ lat: 45.8, lng: 24.6 }, { lat: 45.6036, lng: 24.6168 }, { lat: 45.36, lng: 24.63 }];
    expect(tidyPlan(plan, { points: over, legKm: [120], startDate: '2027-07-13', endDate: '2027-07-15' }).highlights).toHaveLength(2);
    const june = tidyPlan({ ...plan, tips: ['Transfăgărășan is closed in June — stick to DN1.'] }, { points: OLT, legKm: [137], startDate: '2027-06-15', endDate: '2027-06-17' });
    expect(june.tips).toHaveLength(1);
    expect(june.highlights).toEqual(['Curtea de Argeș Monastery']);
  });
  it('changes nothing about roads when the road is not known', () => {
    expect(tidyPlan(plan, { points: [], legKm: [] })).toEqual(plan);
  });
});

describe('stayChains: days that end in the same town are written after each other', () => {
  it('groups them and keeps other days apart', () => {
    expect(stayChains([1, 2, 3, 4], ['Glencoe', 'Portree', 'Portree', 'Portree'])).toEqual([[1], [2, 3, 4]]);
    expect(stayChains([4], ['Glencoe', 'Portree', 'Portree', 'Portree'])).toEqual([[4]]);
  });
});

describe('dayPrompt with the road and the other days', () => {
  const base = { day: 1, from: 'Sibiu', to: 'Curtea de Argeș', destination: 'Curtea de Argeș', rules: 'R', style: 'balanced', priorities: [] };
  it('names the routed road and asks for no other', () => {
    const p = dayPrompt({ ...base, road: { km: 137, hours: 2.5, roads: ['DN7', 'E81'] } });
    expect(p).toContain('137 km');
    expect(p).toContain('DN7, E81');
    expect(p).toMatch(/no other road/i);
    expect(p).toMatch(/never write a distance/i);
  });
  it('lists what other days already do, and what to fix', () => {
    const p = dayPrompt({ ...base, from: 'Portree', to: 'Portree', already: ['Old Man of Storr Hike (The Storr)'], fix: ['Kilt Rock is already planned'] });
    expect(p).toContain('Old Man of Storr Hike');
    expect(p).toContain('Kilt Rock is already planned');
  });
});

describe('the direction of the drive (31 Dec: day 2 of the Zagreb → Split ad trip)', () => {
  const slot = (activity: string, location: string, description = '') => ({ time: '', activity, location, description, estimatedCost: 0, notes: '' });
  const at = (name: string, latitude: number, longitude: number) => ({ name, latitude, longitude });
  const RASTOKE = at('Rastoke', 45.1213, 15.5866), KORENICA = at('Korenica', 44.7453, 15.7076), SKRADIN = at('Skradin', 43.8174, 15.9235);
  const road = (...p: [number, number][]) => ({ km: 262, hours: 2.8, roads: [], line: p.flatMap(([lat, lng], i) => (i === 0 ? [{ lat, lng }] : Array.from({ length: 40 }, (_, k) => ({ lat: p[i - 1][0] + ((lat - p[i - 1][0]) * (k + 1)) / 40, lng: p[i - 1][1] + ((lng - p[i - 1][1]) * (k + 1)) / 40 })))) });
  // Plitvice, Korenica, Skradin, Split
  const south = road([44.8654, 15.582], [44.7453, 15.7076], [43.8174, 15.9235], [43.5081, 16.4402]);
  const day = (morning: ReturnType<typeof slot>, afternoon: ReturnType<typeof slot>, places: ReturnType<typeof at>[]) => ({ day: 2, overnight: 'Split, Croatia', morning, afternoon, evening: slot('Dinner', 'Split'), places });
  const problems = (d: ReturnType<typeof day>, r = south) => dayProblems(d, { road: r, earlier: [], base: d.overnight });

  it('refuses a stop that lies behind the start', () => {
    const p = problems(day(slot('Drive south from Plitvice Lakes, stopping at Rastoke', 'Rastoke, Croatia'), slot('Skradin harbour', 'Skradin'), [RASTOKE, SKRADIN]));
    expect(p.join()).toMatch(/Rastoke is not on the way/);
    // Closer than the 10 km that count as off the road (as Viviers, 9 km past Montélimar).
    expect(problems(day(slot('Stop at Mill village', 'Mill village'), slot('Skradin harbour', 'Skradin'), [at('Mill village', 44.93, 15.56), SKRADIN])).join()).toMatch(/Mill village is not between the start and the end/);
  });
  it('refuses stops in the wrong order, and takes the right one', () => {
    expect(problems(day(slot('Skradin harbour', 'Skradin'), slot('Coffee in Korenica', 'Korenica'), [KORENICA, SKRADIN]))).toEqual([expect.stringMatching(/reaches Korenica before Skradin/)]);
    expect(problems(day(slot('Leave Plitvice for Split, coffee in Korenica', 'Korenica'), slot('Skradin harbour', 'Skradin'), [at('Split', 43.5081, 16.4402), at('Plitvice Lakes', 44.8654, 15.582), KORENICA, SKRADIN]))).toEqual([]);
  });
  it('a road that comes back past a place may visit it on the way back', () => {
    const loop = road([44.8654, 15.582], [44.7453, 15.7076], [43.8174, 15.9235], [44.7453, 15.7076], [44.8654, 15.582]);
    expect(problems(day(slot('Skradin harbour', 'Skradin'), slot('Coffee in Korenica', 'Korenica'), [KORENICA, SKRADIN]), loop)).toEqual([]);
  });
  it('refuses what a place forbids, also on a day without a drive, and leaves it out if it is written again', () => {
    const d = day(slot('Marjan Hill', 'Split'), slot('Swim at Krka', 'Lozovac, Croatia', 'Swim beneath the waterfalls.'), []);
    expect(dayProblems(d, { road: null, earlier: [], base: 'Split' })).toEqual([expect.stringMatching(/may not swim in Krka/)]);
    expect(dropForbidden(d).afternoon).toMatchObject({ activity: 'Lozovac, Croatia', description: '' });
    expect(tidyPlan({ stops: [{ location: 'Plitvice Lakes', activities: ['Swim in the lakes', 'Walk the lower lakes'] }], highlights: ['Swim at Krka', 'Riva'], tips: [] }, { points: [], legKm: [] })).toMatchObject({ stops: [{ activities: ['Walk the lower lakes'] }], highlights: ['Riva'] });
  });
});
