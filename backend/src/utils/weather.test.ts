import { describe, it, expect } from 'vitest';
import { forecastForTripDays, weatherForTrip, FORECAST_DAYS } from './weather';

// OpenWeather /data/2.5/forecast: 3-hourly entries for the next 5 days, dt in UTC seconds.
const at = (iso: string, temp: number, main: string) => ({ dt: Date.parse(iso) / 1000, main: { temp }, weather: [{ main }] });

describe('forecastForTripDays', () => {
  const list = [
    at('2026-12-21T12:00:00Z', -5, 'Snow'),
    at('2026-12-22T09:00:00Z', 2, 'Clouds'),
    at('2026-12-22T15:00:00Z', 4, 'Clouds'),
    at('2026-12-23T12:00:00Z', 6, 'Rain'),
  ];

  it('gives a trip far in the future no weather at all (not today\'s)', () => {
    expect(forecastForTripDays(list, 0, '2027-06-10', 7)).toEqual([]);
  });

  it('maps each forecast to the trip day with the same date', () => {
    // Trip starts tomorrow: day 1 is 22 Dec, day 2 is 23 Dec; today's snow belongs to no trip day.
    expect(forecastForTripDays(list, 0, '2026-12-22', 5)).toEqual([
      { day: 1, date: '2026-12-22', temp: 3, condition: 'Clouds' },
      { day: 2, date: '2026-12-23', temp: 6, condition: 'Rain' },
    ]);
  });

  it('shows today\'s weather only on a trip day that is today', () => {
    expect(forecastForTripDays(list, 0, '2026-12-21', 1)).toEqual([
      { day: 1, date: '2026-12-21', temp: -5, condition: 'Snow' },
    ]);
  });

  it('uses the place\'s local date (city timezone offset)', () => {
    // 23:00 UTC on 21 Dec is 22 Dec in Tokyo (+9h).
    expect(forecastForTripDays([at('2026-12-21T23:00:00Z', 8, 'Clear')], 9 * 3600, '2026-12-22', 1)).toEqual([
      { day: 1, date: '2026-12-22', temp: 8, condition: 'Clear' },
    ]);
  });

  it('fills days outside the forecast with nothing (no invented values)', () => {
    const out = forecastForTripDays(list, 0, '2026-12-21', 10);
    expect(out.map((w) => w.day)).toEqual([1, 2, 3]);
  });
});

describe('weatherForTrip (stored trips)', () => {
  it('keeps dated entries that match the trip day', () => {
    const stored = [{ day: 1, date: '2026-12-22', temp: 3, condition: 'Clouds' }];
    expect(weatherForTrip(stored, '2026-12-22', new Date('2026-12-21T10:00:00Z'))).toEqual(stored);
  });

  it('drops a dated entry whose date is not that trip day', () => {
    expect(weatherForTrip([{ day: 2, date: '2026-12-21', temp: -5, condition: 'Snow' }], '2027-06-10', new Date('2026-12-21T10:00:00Z'))).toEqual([]);
  });

  it('drops old undated entries of a trip that did not start on the day it was planned (they were today\'s weather)', () => {
    const legacy = [{ day: 1, temp: -2, condition: 'Snow' }, { day: 2, temp: -5, condition: 'Snow' }];
    expect(weatherForTrip(legacy, '2027-06-10', new Date('2026-12-20T10:00:00Z'))).toEqual([]);
  });

  it('keeps old undated entries of a trip planned on its start day, within the forecast range', () => {
    const legacy = Array.from({ length: 8 }, (_, i) => ({ day: i + 1, temp: 10 + i, condition: 'Clear' }));
    const out = weatherForTrip(legacy, '2026-12-20', new Date('2026-12-20T10:00:00Z'));
    expect(out.map((w) => w.day)).toEqual(Array.from({ length: FORECAST_DAYS }, (_, i) => i + 1));
    expect(out[0]).toEqual({ day: 1, date: '2026-12-20', temp: 10, condition: 'Clear' });
  });

  it('survives garbage', () => {
    expect(weatherForTrip(null, '2026-12-20', new Date())).toEqual([]);
    expect(weatherForTrip([{ day: 'x' }], 'not a date', new Date())).toEqual([]);
  });
});
