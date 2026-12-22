import { describe, expect, it } from 'vitest';
import { SEASONAL_ROADS, closedRoadsBetween, closedRoadsOnTrip, dropClosedRoadGems, planTexts, roadsIn, seasonLine } from './seasonalRoads';

// Launch QA 9 Dec (S11): a December trip to Geiranger suggested Gamle Strynefjellsvegen and Lom→Geiranger over Rv63.
describe('the seasonal roads table', () => {
  it('lists the well-known seasonal roads and passes, each with its approximate open months', () => {
    const names = SEASONAL_ROADS.map((r) => r.name).join(' | ');
    for (const n of ['Gamle Strynefjellsvegen', 'Trollstigen', 'Geiranger–Langvatn', 'Sognefjellsvegen', 'Aurlandsfjellet', 'Valdresflye', 'Grossglockner', 'Timmelsjoch', 'Stelvio', 'Gavia', 'Furka', 'Grimsel', 'Susten', 'Nufenen', 'Iseran', 'Galibier', 'Transfăgărășan']) {
      expect(names).toContain(n);
    }
    for (const r of SEASONAL_ROADS) {
      expect(r.open[0]).toBeGreaterThanOrEqual(1);
      expect(r.open[1]).toBeLessThanOrEqual(12);
      expect(r.open[0]).toBeLessThanOrEqual(r.open[1]);
    }
  });
});

describe('closedRoadsBetween', () => {
  it('in December the Norwegian mountain roads and the Alpine passes are closed', () => {
    const closed = closedRoadsBetween('2026-12-12', '2026-12-20').map((r) => r.id);
    expect(closed).toEqual(expect.arrayContaining(['gamle-strynefjellsvegen', 'geirangervegen', 'trollstigen', 'stelvio', 'transfagarasan']));
  });
  it('in July every road in the table is open', () => {
    expect(closedRoadsBetween('2026-07-01', '2026-07-14')).toEqual([]);
  });
  it('a trip that runs into a closed month counts (late October into November)', () => {
    expect(closedRoadsBetween('2026-10-28', '2026-11-04').map((r) => r.id)).toContain('grossglockner');
  });
  it('unreadable dates close nothing', () => {
    expect(closedRoadsBetween('soon', '')).toEqual([]);
  });
});

describe('roadsIn: finding a seasonal road by its name', () => {
  it('finds the QA examples in plan text', () => {
    expect(roadsIn('Scenic road: Gamle Strynefjellsvegen').map((r) => r.id)).toEqual(['gamle-strynefjellsvegen']);
    expect(roadsIn('Drive over Trollstigen to Åndalsnes').map((r) => r.id)).toEqual(['trollstigen']);
    expect(roadsIn('Lunch at Djupvasshytta before descending to Geiranger').map((r) => r.id)).toEqual(['geirangervegen']);
    expect(roadsIn('Cross the Passo dello Stelvio').map((r) => r.id)).toEqual(['stelvio']);
    expect(roadsIn('Transfagarasan highway').map((r) => r.id)).toEqual(['transfagarasan']);
    expect(roadsIn('Lom to Geiranger via Grotli').map((r) => r.id)).toEqual(['geirangervegen']);
  });
  it('does not see a pass in an unrelated word', () => {
    expect(roadsIn('Stryn camping and Lom stave church')).toEqual([]);
    expect(roadsIn('Stelvio National Park visitor centre')).toEqual([]);
  });
});

describe('closedRoadsOnTrip: the warning on a winter trip', () => {
  const winter = { startDate: '2026-12-12', endDate: '2026-12-18' };
  it('warns when the plan text names a seasonal road that is closed on the dates', () => {
    const hits = closedRoadsOnTrip({ ...winter, texts: ['Oslo', 'Lom', 'Geiranger', 'Scenic road: Gamle Strynefjellsvegen'] });
    expect(hits.map((h) => h.name)).toEqual(['Gamle Strynefjellsvegen (Fv258)']);
    expect(hits[0].open).toEqual([6, 9]);
  });
  it('warns when the road itself passes over a closed pass (Lom→Geiranger via Grotli: Rv63 at Djupvasshytta)', () => {
    const line = [{ lat: 61.84, lng: 8.57 }, { lat: 62.03, lng: 7.4 }, { lat: 62.0606, lng: 7.2479 }, { lat: 62.1, lng: 7.2 }];
    expect(closedRoadsOnTrip({ ...winter, texts: [], points: line }).map((h) => h.id)).toEqual(['geirangervegen']);
  });
  it('reads the whole plan: stops, nights, every day slot, highlights and tips', () => {
    const texts = planTexts({
      stops: [{ location: 'Lom', latitude: 61.8, activities: ['Stave church'] }],
      overnights: ['Geiranger'],
      itinerary: [{ day: 1, afternoon: { activity: 'Scenic road: Gamle Strynefjellsvegen', estimatedCost: 0 } }],
      highlights: ['Fjords'],
      tips: [],
    });
    expect(texts).toEqual(expect.arrayContaining(['Lom', 'Stave church', 'Geiranger', 'Scenic road: Gamle Strynefjellsvegen', 'Fjords']));
    expect(closedRoadsOnTrip({ ...winter, texts }).map((h) => h.id)).toEqual(['gamle-strynefjellsvegen']);
  });
  it('says nothing in summer, or when the road stays away', () => {
    expect(closedRoadsOnTrip({ startDate: '2026-07-01', endDate: '2026-07-08', texts: ['Scenic road: Gamle Strynefjellsvegen'] })).toEqual([]);
    expect(closedRoadsOnTrip({ ...winter, texts: ['Oslo', 'Bergen'], points: [{ lat: 59.9, lng: 10.7 }, { lat: 60.4, lng: 5.3 }] })).toEqual([]);
  });
});

describe('dropClosedRoadGems', () => {
  const gem = (name: string, latitude = 61, longitude = 7, description = '') => ({ name, description, latitude, longitude });
  it('drops gems on a seasonal road that is closed on the dates, by name or by place', () => {
    const gems = [gem('Gamle Strynefjellsvegen'), gem('Stelvio Pass summit', 46.5286, 10.4531), gem('Briksdalsbreen')];
    expect(dropClosedRoadGems(gems, '2026-12-12', '2026-12-18').map((g) => g.name)).toEqual(['Briksdalsbreen']);
  });
  // Live check 22 Dec: a January trip suggested "Grand Tour of Switzerland - Foto Spot Furka".
  it('drops a photo spot on a closed pass named only by the pass itself, and any gem at a closed summit', () => {
    const gems = [
      gem('Grand Tour of Switzerland - Foto Spot Furka', 46.5763, 8.3809),
      gem('Hotel Belvédère viewpoint', 46.5753, 8.3788),
      gem('Grimsel Hospiz lookout', 46.5614, 8.3378),
      gem('Susten summit view', 46.7297, 8.4469),
      gem('Nufenen pass top', 46.4775, 8.3869),
      gem('Hochtor tunnel view', 47.0835, 12.8423),
      gem('Furka Base Tunnel car train, Realp', 46.5983, 8.5029),
      gem('Lake Lucerne', 47.0, 8.4),
    ];
    expect(dropClosedRoadGems(gems, '2027-01-10', '2027-01-14').map((g) => g.name)).toEqual(['Furka Base Tunnel car train, Realp', 'Lake Lucerne']);
    expect(dropClosedRoadGems(gems, '2027-07-10', '2027-07-14')).toHaveLength(gems.length);
  });
  it('knows every pass of the live check list by its summit, closed in January', () => {
    const closed = closedRoadsBetween('2027-01-10', '2027-01-14').map((r) => r.id);
    for (const id of ['furka', 'grimsel', 'susten', 'nufenen', 'stelvio', 'gavia', 'grossglockner', 'transfagarasan', 'timmelsjoch']) {
      expect(closed).toContain(id);
      const r = SEASONAL_ROADS.find((x) => x.id === id)!;
      expect(r.summits?.length || r.at).toBeTruthy();
    }
  });
  it('keeps them when the road is open', () => {
    const gems = [gem('Gamle Strynefjellsvegen'), gem('Briksdalsbreen')];
    expect(dropClosedRoadGems(gems, '2026-07-12', '2026-07-18')).toHaveLength(2);
  });
});

describe('seasonLine: the planner prompt knows the season', () => {
  it('names the dates, the season and the roads that are closed', () => {
    const line = seasonLine('2026-12-12', '2026-12-18');
    expect(line).toMatch(/2026-12-12/);
    expect(line).toMatch(/winter/i);
    expect(line).toContain('Gamle Strynefjellsvegen');
    expect(line).toContain('Trollstigen');
    expect(line).toMatch(/never route over/i);
  });
  it('in summer names the season without a closed list', () => {
    const line = seasonLine('2026-07-01', '2026-07-08');
    expect(line).toMatch(/summer/i);
    expect(line).not.toMatch(/closed/i);
  });
  it('is empty without readable dates', () => {
    expect(seasonLine(undefined, undefined)).toBe('');
  });
});
