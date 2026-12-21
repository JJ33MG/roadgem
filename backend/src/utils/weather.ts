import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

// A trip day's weather. `date` (YYYY-MM-DD, the place's local date) is the day the forecast is for;
// entries saved before 21 Dec have none.
export interface WeatherDay {
  day: number;
  date?: string;
  temp: number;
  condition: string;
}

// OpenWeather /data/2.5/forecast covers today plus the next 5 days (3-hourly). Outside that range there is
// no forecast, and we show none rather than today's weather or invented values (bug 21 Dec: a June 2027 trip
// showed "-5°, Snow").
export const FORECAST_DAYS = 6;

interface CacheEntry {
  expires: number;
  data: WeatherDay[];
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, CacheEntry>();
const DAY_MS = 24 * 60 * 60 * 1000;

function dayOf(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ''));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
}
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

interface ForecastEntry { dt: number; main?: { temp?: number }; weather?: { main?: string }[] }

/** Forecast entries (UTC seconds + the city's UTC offset in seconds) grouped onto the trip days with the same local date. */
export function forecastForTripDays(list: ForecastEntry[], tzOffsetSec: number, startDate: string, days: number): WeatherDay[] {
  const start = dayOf(startDate);
  if (start === null) return [];
  const byDay = new Map<number, { temps: number[]; conditions: string[] }>();
  for (const entry of list) {
    if (typeof entry?.dt !== 'number' || typeof entry.main?.temp !== 'number') continue;
    const local = iso(entry.dt * 1000 + tzOffsetSec * 1000);
    const day = Math.round((dayOf(local)! - start) / DAY_MS) + 1;
    if (day < 1 || day > days) continue;
    if (!byDay.has(day)) byDay.set(day, { temps: [], conditions: [] });
    const b = byDay.get(day)!;
    b.temps.push(entry.main.temp);
    b.conditions.push(entry.weather?.[0]?.main || 'Clear');
  }
  const out: WeatherDay[] = [];
  for (const day of [...byDay.keys()].sort((a, b) => a - b)) {
    const b = byDay.get(day)!;
    const counts = new Map<string, number>();
    for (const c of b.conditions) counts.set(c, (counts.get(c) || 0) + 1);
    const condition = [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0];
    out.push({ day, date: iso(start + (day - 1) * DAY_MS), temp: Math.round(b.temps.reduce((a, t) => a + t, 0) / b.temps.length), condition });
  }
  return out;
}

/**
 * The stored weather a trip page may show: dated entries only for the trip day they are for; undated (pre-21 Dec)
 * entries were keyed from the day the trip was planned, so they are right only when the trip started that day.
 */
export function weatherForTrip(stored: unknown, startDate: string, createdAt: Date): WeatherDay[] {
  const start = dayOf(startDate);
  if (start === null || !Array.isArray(stored)) return [];
  const planned = dayOf(createdAt instanceof Date && !isNaN(createdAt.getTime()) ? createdAt.toISOString() : '');
  const out: WeatherDay[] = [];
  for (const w of stored as Partial<WeatherDay>[]) {
    if (!w || typeof w.day !== 'number' || typeof w.temp !== 'number' || typeof w.condition !== 'string') continue;
    const date = iso(start + (w.day - 1) * DAY_MS);
    if (w.date !== undefined) {
      if (w.date === date) out.push({ day: w.day, date, temp: w.temp, condition: w.condition });
    } else if (planned === start && w.day >= 1 && w.day <= FORECAST_DAYS) {
      out.push({ day: w.day, date, temp: w.temp, condition: w.condition });
    }
  }
  return out;
}

export async function getWeather(destination: string, startDate: string, endDate: string): Promise<WeatherDay[]> {
  const apiKey = process.env.OPENWEATHER_API_KEY;
  const start = dayOf(startDate);
  const end = dayOf(endDate);
  if (start === null) return [];
  const days = Math.max(1, end === null ? 1 : Math.round((end - start) / DAY_MS) + 1);

  // No key, or a trip that starts after the forecast range: nothing to show (never made-up weather).
  if (!apiKey || apiKey === 'your_openweather_key_here') return [];
  const today = dayOf(new Date().toISOString())!;
  if (start > today + FORECAST_DAYS * DAY_MS || start + days * DAY_MS < today) return [];

  const cacheKey = `${destination.toLowerCase()}|${startDate}|${endDate}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.data;

  try {
    const response = await axios.get('https://api.openweathermap.org/data/2.5/forecast', {
      params: { q: destination, appid: apiKey, units: 'metric' },
    });
    const list: ForecastEntry[] = response.data?.list || [];
    const tz = Number(response.data?.city?.timezone) || 0;
    const weather = forecastForTripDays(list, tz, startDate, days);
    if (weather.length) cache.set(cacheKey, { data: weather, expires: Date.now() + CACHE_TTL_MS });
    return weather;
  } catch {
    return [];
  }
}
