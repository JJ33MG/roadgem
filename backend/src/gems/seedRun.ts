// Fills the gem library in the background, a little every month, within Google's free usage (Jarne, 30 Nov:
// "if it can be done without paying"). Our nearby search is Google's "Nearby Search Enterprise": 1,000 free per
// month. Seeding uses at most GEM_SEED_MONTHLY (default 600) and stops when all searches this month reach 800,
// so real trips keep their share. Progress lives in the database (GemSearch rows), so restarts never repeat.
import { prisma } from '../utils/prisma';
import { geocode } from '../routes/route';
import { kmBetween, routeLine, type LatLng } from '../utils/routeGems';
import { CITIES } from './cities';
import { libraryDeps, seedGems } from './library';

/** Each city to its `n` nearest neighbours within `maxKm`, every pair once. */
export function cityPairs(points: LatLng[], n = 3, maxKm = 700): [LatLng, LatLng][] {
  const seen = new Set<string>();
  const out: [LatLng, LatLng][] = [];
  points.forEach((a, i) => {
    points
      .map((b, j) => ({ j, km: kmBetween(a, b) }))
      .filter((x) => x.j !== i && x.km <= maxKm)
      .sort((x, y) => x.km - y.km)
      .slice(0, n)
      .forEach(({ j }) => {
        const k = [i, j].sort((x, y) => x - y).join('-');
        if (!seen.has(k)) {
          seen.add(k);
          out.push([a, points[j]]);
        }
      });
  });
  return out;
}

/** Google's free Nearby Search Enterprise calls per month, minus a margin for the other place searches. */
export const FREE_MONTHLY_CAP = 800;

/** How many seed searches may run now: within the monthly seed budget and under the free cap for all searches. */
export function seedAllowance(o: { seedThisMonth: number; allThisMonth: number; monthly: number }): number {
  return Math.max(0, Math.min(o.monthly - o.seedThisMonth, FREE_MONTHLY_CAP - o.allThisMonth));
}

export const seedMonthly = () => {
  const raw = process.env.GEM_SEED_MONTHLY;
  const n = raw === undefined || raw === '' ? 600 : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export async function runGemSeed(): Promise<void> {
  const monthly = seedMonthly();
  if (!(monthly > 0) || !process.env.GOOGLE_MAPS_API_KEY) return;
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [seedThisMonth, allThisMonth] = await Promise.all([
    prisma.gemSearch.count({ where: { source: 'seed', at: { gte: monthStart } } }),
    prisma.gemSearch.count({ where: { at: { gte: monthStart } } }),
  ]);
  const allowed = seedAllowance({ seedThisMonth, allThisMonth, monthly });
  if (allowed <= 0) return console.log(`[gems] seed: free allowance for this month used (${allThisMonth} searches)`);
  console.log(`[gems] seeding up to ${allowed} searches this run (${allThisMonth} this month)`);
  const points: LatLng[] = [];
  for (const city of CITIES) {
    const p = await geocode(city).catch(() => null);
    if (p) points.push(p);
  }
  const out = await seedGems(libraryDeps(prisma), {
    budget: allowed,
    alreadySpent: 0,
    pairs: cityPairs(points),
    road: async (a, b) => (await routeLine([a, b])).points,
    log: (m) => console.log(m),
  });
  console.log(`[gems] seed run finished: ${out.calls} searches, ${await prisma.placeGem.count()} gems in the library`);
}

/** Runs the seed now and then once a day, so each month's free allowance is used. */
export function startGemSeed(log: (m: string) => void = console.error): void {
  const run = () => runGemSeed().catch((err) => log(`[gems] seed failed: ${err instanceof Error ? err.message : String(err)}`));
  void run();
  setInterval(run, 24 * 3600_000).unref();
}
