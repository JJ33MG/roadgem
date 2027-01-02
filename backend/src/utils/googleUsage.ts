// What this server's Google calls cost this month (2 Jan, after a first Google Cloud bill of 41 euro that nobody saw
// coming: the preview filled its gem library with the same key and used up the free searches). googleWatch.ts counts
// the calls, this file keeps them per day and prices them; /api/stats shows it as `google` and the Brain warns in time.
// Not counted here: map loads in the visitor's browser and calls by another server with the same key.
import type { PrismaClient } from '@prisma/client';

/** Free calls a month and USD per 1,000 above that (Google's global price list, read 2 Jan 2027; first tier). */
const PRICES: Record<string, { free: number; per1000: number }> = {
  // Our field list holds rating and price level, so both searches are billed as "Enterprise".
  searchNearby: { free: 1000, per1000: 35 },
  searchText: { free: 1000, per1000: 35 },
  placePhoto: { free: 1000, per1000: 7 },
  'place/photo': { free: 1000, per1000: 7 },
  // Only the `photos` field is asked: "Place Details Essentials (IDs Only)", free without a limit.
  placeDetails: { free: Infinity, per1000: 0 },
  autocomplete: { free: 10_000, per1000: 2.83 },
  computeRoutes: { free: 10_000, per1000: 5 },
  staticmap: { free: 10_000, per1000: 2 },
};
const UNKNOWN = { free: 1000, per1000: 35 };
const priceOf = (kind: string) => PRICES[kind] ?? UNKNOWN;

export const googleCost = (kind: string, calls: number): number => {
  const p = priceOf(kind);
  return p.per1000 ? (Math.max(0, calls - p.free) * p.per1000) / 1000 : 0;
};

/** The day in Google's time zone (its free use starts again at midnight Pacific time on the first). */
export const googleDay = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export async function storeCounts(db: PrismaClient, counts: [string, number][], now = new Date()): Promise<void> {
  const day = googleDay(now);
  // All or nothing: after a failure the caller counts the whole list again.
  await db.$transaction(
    counts.map(([kind, calls]) => db.googleUsageDay.upsert({ where: { day_kind: { day, kind } }, create: { day, kind, calls }, update: { calls: { increment: calls } } })),
  );
}

export interface GoogleBlock {
  month: string;
  /** The first day that was counted; calls before it are not in here. */
  since: string | null;
  costUsd: number;
  /** `free` is null for a kind without a limit. */
  kinds: { kind: string; calls: number; free: number | null; costUsd: number }[];
}

export async function googleBlock(db: PrismaClient, now: Date): Promise<GoogleBlock> {
  const month = googleDay(now).slice(0, 7);
  const [rows, first] = await Promise.all([
    db.googleUsageDay.groupBy({ by: ['kind'], where: { day: { startsWith: month } }, _sum: { calls: true } }),
    db.googleUsageDay.findFirst({ orderBy: { day: 'asc' }, select: { day: true } }),
  ]);
  const cents = (n: number) => Math.round(n * 100) / 100;
  const kinds = rows
    .map((r) => {
      const calls = r._sum.calls ?? 0;
      const free = priceOf(r.kind).free;
      return { kind: r.kind, calls, free: Number.isFinite(free) ? free : null, costUsd: cents(googleCost(r.kind, calls)) };
    })
    .sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls);
  return { month, since: first?.day ?? null, costUsd: cents(kinds.reduce((s, k) => s + k.costUsd, 0)), kinds };
}
