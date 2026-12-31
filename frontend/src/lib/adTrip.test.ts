import { describe, expect, it } from 'vitest';
import { AD_TRIPS, adLandingTarget, fromAdOf, ownVersionLink } from './adTrip';
import { planFromQuery, toGenerateRequest } from './tripPlan';

describe('the ad lands on its own trip (24 Dec)', () => {
  it('/go/<slug> opens the trip of the video, and keeps every utm parameter', () => {
    const to = adLandingTarget('story-dolomites', '?utm_source=instagram&utm_medium=paid&utm_campaign=roamgem-test-jan&utm_content=story-dolomites&fbclid=abc');
    expect(to).toBe('/trips/cmxz1n6hf00wyb39s6rgpbxe9?utm_source=instagram&utm_medium=paid&utm_campaign=roamgem-test-jan&utm_content=story-dolomites&fbclid=abc&from_ad=story-dolomites');
  });
  it('every ad name has a trip id; an unknown or odd slug has no landing', () => {
    expect(Object.keys(AD_TRIPS).sort()).toEqual(['story-bohinj', 'story-braies', 'story-dolomites', 'story-gordes', 'story-grindelwald', 'story-hallstatt', 'story-lagos', 'story-split', 'story-split-sorted']);
    for (const id of Object.values(AD_TRIPS)) expect(id).toMatch(/^c[a-z0-9]{24}$/);
    expect(adLandingTarget('nope', '')).toBeNull();
    expect(adLandingTarget('../admin', '')).toBeNull();
    expect(adLandingTarget(undefined, '')).toBeNull();
    expect(adLandingTarget('STORY-SPLIT', '')).toBe('/trips/cmxxgbyzl0004jjh8e0vmgscx?from_ad=story-split');
  });
  it('reads from_ad from the trip page address', () => {
    expect(fromAdOf('?from_ad=story-lagos&utm_source=facebook')).toBe('story-lagos');
    expect(fromAdOf('?utm_source=facebook')).toBeNull();
    expect(fromAdOf('?from_ad=<script>')).toBeNull();
  });
  it('"Plan your own version" opens the planner with the same route, days and vehicle', () => {
    const trip = { destination: 'Ortisei, Italy', days: 3, stops: [{ location: 'Munich, Germany' }, { location: 'Innsbruck, Austria' }, { location: 'Ortisei, Italy' }], planner: { vehicle: 'car' } };
    const link = ownVersionLink(trip);
    expect(link).toBe('/plan?from=Munich%2C+Germany&to=Ortisei%2C+Italy&via=Innsbruck%2C+Austria&nights=0&days=3&vehicle=car');
    const plan = planFromQuery(link.slice('/plan'.length));
    expect(plan).toMatchObject({ from: 'Munich, Germany', to: 'Ortisei, Italy', days: 3 });
    expect(ownVersionLink({ ...trip, planner: { vehicle: 'car', rental: 'campervan' } })).toContain('vehicle=rental_campervan');
    // 28 Dec: the tap on the ad's page must plan the trip it shows, not one in January at campsites.
    const same = planFromQuery(ownVersionLink({ ...trip, startDate: '2099-06-08', planner: { vehicle: 'car', stayTypes: ['hotel'], kmPerDay: 200 } }).slice('/plan'.length));
    expect(same).toMatchObject({ stayTypes: ['hotel'], kmPerDay: 200, startDate: '2099-06-08' });
    expect(planFromQuery('?to=Split&start=2020-06-08&stay=tent&km=9999')).toMatchObject({ startDate: '', kmPerDay: 350, stayTypes: ['campsite', 'hotel'] });
    // 31 Dec: the stops and nights in between come along ("Plan my trip to Split" had dropped Plitvice Lakes).
    const split = ownVersionLink({ days: 3, stops: [{ location: 'Zagreb, Croatia' }, { location: 'Plitvice Lakes, Croatia' }, { location: 'Zadar', overnightOnRoad: true }, { location: 'Split, Croatia' }], planner: { overnights: ['Plitvice Lakes, Croatia', 'Split, Croatia', 'Split, Croatia'] } });
    const own = planFromQuery(split.slice('/plan'.length))!;
    expect(own.via).toEqual([{ place: 'Plitvice Lakes, Croatia', nights: 1 }]);
    expect(toGenerateRequest(own, new Date('2099-06-08')).via).toEqual(own.via);
    expect(planFromQuery('?to=Split&via=%7C+%7CKnin&nights=x,,99')!.via).toEqual([{ place: 'Knin', nights: 0 }]);
    expect(planFromQuery('?to=Split')).not.toHaveProperty('via');
    expect(ownVersionLink({ destination: 'Lagos', days: 99 })).toBe('/plan?to=Lagos&vehicle=car');
  });
});
