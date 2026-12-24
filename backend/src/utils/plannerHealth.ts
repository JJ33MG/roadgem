// Planner health (24 Dec, after the Anthropic credit ran out at ~23:00 UTC on 23 Dec and the trip planner answered
// "not available" for ~13 hours while paid ads sent visitors to it; nobody was alerted). Every trip generation leaves
// one small PlannerEvent row (ok or failed, the reason class, whether the visitor came from paid ads), and every
// Claude call of the planner adds its tokens to a ClaudeUsageDay row. /api/stats shows both as `planner`, so the
// Brain sees within minutes when planning fails and why. No personal data: no ip, user, trip or destination.
import type { PrismaClient } from '@prisma/client';
import type { Attribution } from './attribution';

export type PlannerFailReason = 'credit_exhausted' | 'auth' | 'rate_limited' | 'overloaded' | 'timeout' | 'bad_plan' | 'other';

/** The class of a failed Anthropic call. A billing/credit error is `credit_exhausted` whatever status it came with. */
export function classifyPlannerError(err: unknown): PlannerFailReason {
  const e = (err ?? {}) as { status?: unknown; name?: unknown; message?: unknown; error?: unknown };
  const status = typeof e.status === 'number' ? e.status : undefined;
  const body = e.error as { type?: unknown; error?: { type?: unknown; message?: unknown }; message?: unknown } | undefined;
  const type = String(body?.error?.type ?? body?.type ?? '');
  const text = `${String(e.message ?? '')} ${String(body?.error?.message ?? body?.message ?? '')}`;
  if (
    type === 'billing_error' ||
    status === 402 ||
    /credit balance is too low|purchase credits|plans? (?:&|and) billing|billing|insufficient (?:credit|funds|balance)/i.test(text)
  )
    return 'credit_exhausted';
  if (status === 401 || type === 'authentication_error') return 'auth';
  if (status === 429 || type === 'rate_limit_error') return 'rate_limited';
  if (status === 529 || type === 'overloaded_error') return 'overloaded';
  if (/timeout/i.test(String(e.name ?? '')) || /timed? ?out/i.test(text)) return 'timeout';
  return 'other';
}

const PAID = /^(paid|cpc|ppc|cpm|cpv|ads?|paid[-_]?social|paidsocial|social[-_]?paid)$/;

/** True when the visitor's first or latest touch came from a paid campaign (utm_medium=paid and the like). */
export function cameFromPaid(a: Attribution | null): boolean {
  if (!a) return false;
  return [a.first, a.last].some((t) => Boolean(t?.medium && PAID.test(t.medium)));
}

// Sonnet 4.x list price per million tokens (USD). Only an estimate for the Brain's credit warning.
const PRICE_PER_MTOK: { match: RegExp; input: number; output: number }[] = [
  { match: /haiku/i, input: 1, output: 5 },
  { match: /opus/i, input: 5, output: 25 },
  { match: /./, input: 3, output: 15 },
];

/** Estimated cost of one call in micro-dollars (1e-6 USD), from the usage the API returned. */
export function costMicroUsd(model: string, usage: { input_tokens?: number | null; output_tokens?: number | null } | null | undefined): number {
  const p = PRICE_PER_MTOK.find((x) => x.match.test(model))!;
  return Math.round((usage?.input_tokens ?? 0) * p.input + (usage?.output_tokens ?? 0) * p.output);
}

export interface PlannerBlock {
  lastOkAt: string | null;
  lastFailAt: string | null;
  failReason: PlannerFailReason | null;
  failed24h: number;
  /** Of failed24h: visitors that came from paid ads. */
  failedPaid24h: number;
  /** Failed with a credit error in the last 30 minutes. */
  failedCredit30m: number;
  ok24h: number;
  /** The latest Claude call (trip or day text) failed on credit and none succeeded since. */
  creditExhausted: boolean;
  creditExhaustedSince: string | null;
  /** The planner's own Claude spend (utils/claude.ts calls only; the agents' calls are not counted). */
  usage: { todayUsd: number; last7dUsd: number; last30dUsd: number; calls7d: number; byDay: { day: string; usd: number; calls: number }[] };
}

export interface PlannerRow {
  ok: boolean;
  reason: string | null;
  paid: boolean;
  createdAt: Date;
}

const MIN = 60_000;
const DAY = 86_400_000;

/** Pure: the planner block from the last day's trip rows, the latest Claude ok / credit failure and the usage days. */
export function plannerBlockOf(i: {
  now: Date;
  rows: PlannerRow[];
  lastTripOk: Date | null;
  lastTripFail: { at: Date; reason: string | null } | null;
  lastCallOk: Date | null;
  firstCreditFailAfterOk: Date | null;
  usageDays: { day: string; calls: number; costMicroUsd: number }[];
}): PlannerBlock {
  const now = i.now.getTime();
  const day = i.rows.filter((r) => now - r.createdAt.getTime() < DAY);
  const failed = day.filter((r) => !r.ok);
  const lastOk = [i.lastTripOk, i.lastCallOk].filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const since = i.firstCreditFailAfterOk && (!lastOk || i.firstCreditFailAfterOk > lastOk) ? i.firstCreditFailAfterOk : null;
  const today = i.now.toISOString().slice(0, 10);
  const within = (d: string, n: number) => now - Date.parse(`${d}T00:00:00Z`) < n * DAY;
  const usd = (m: number) => Math.round(m / 10_000) / 100;
  const sum = (n: number) => i.usageDays.filter((u) => within(u.day, n)).reduce((s, u) => s + u.costMicroUsd, 0);
  return {
    lastOkAt: i.lastTripOk?.toISOString() ?? null,
    lastFailAt: i.lastTripFail?.at.toISOString() ?? null,
    failReason: (i.lastTripFail?.reason as PlannerFailReason | null) ?? null,
    failed24h: failed.length,
    failedPaid24h: failed.filter((r) => r.paid).length,
    failedCredit30m: failed.filter((r) => r.reason === 'credit_exhausted' && now - r.createdAt.getTime() < 30 * MIN).length,
    ok24h: day.length - failed.length,
    creditExhausted: Boolean(since),
    creditExhaustedSince: since?.toISOString() ?? null,
    usage: {
      todayUsd: usd(i.usageDays.filter((u) => u.day === today).reduce((s, u) => s + u.costMicroUsd, 0)),
      last7dUsd: usd(sum(7)),
      last30dUsd: usd(sum(30)),
      calls7d: i.usageDays.filter((u) => within(u.day, 7)).reduce((s, u) => s + u.calls, 0),
      byDay: i.usageDays.filter((u) => within(u.day, 7)).sort((a, b) => a.day.localeCompare(b.day)).map((u) => ({ day: u.day, usd: usd(u.costMicroUsd), calls: u.calls })),
    },
  };
}

/** One trip generation's outcome. Never throws (a failed write must not break planning). */
export async function recordPlannerOutcome(
  db: PrismaClient,
  o: { ok: boolean; reason?: PlannerFailReason | null; paid?: boolean; internal?: boolean; kind?: 'trip' | 'call' },
): Promise<void> {
  try {
    await db.plannerEvent.create({ data: { kind: o.kind ?? 'trip', ok: o.ok, reason: o.ok ? null : (o.reason ?? 'other'), paid: Boolean(o.paid), internal: Boolean(o.internal) } });
    // Keep the table small: rows older than 30 days go, about once in 50 writes.
    if (Math.random() < 0.02) await db.plannerEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 30 * DAY) } } });
  } catch (err) {
    console.error('[planner-health] record', err instanceof Error ? err.message : err);
  }
}

/** One Claude call of the planner: tokens and cost on success, the failure class otherwise. Never throws. */
export async function recordClaudeCall(
  db: PrismaClient,
  c: { ok: true; model: string; usage: { input_tokens?: number | null; output_tokens?: number | null } | null | undefined } | { ok: false; reason: PlannerFailReason },
  now = new Date(),
): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  try {
    if (c.ok) {
      const inp = c.usage?.input_tokens ?? 0;
      const out = c.usage?.output_tokens ?? 0;
      const cost = costMicroUsd(c.model, c.usage);
      await db.claudeUsageDay.upsert({
        where: { day },
        create: { day, calls: 1, inputTokens: inp, outputTokens: out, costMicroUsd: cost, lastOkAt: now },
        update: { calls: { increment: 1 }, inputTokens: { increment: inp }, outputTokens: { increment: out }, costMicroUsd: { increment: cost }, lastOkAt: now },
      });
    } else {
      await db.claudeUsageDay.upsert({
        where: { day },
        create: { day, failed: 1, lastFailAt: now, lastFailReason: c.reason },
        update: { failed: { increment: 1 }, lastFailAt: now, lastFailReason: c.reason },
      });
      // A credit failure of a day text or other call also counts for "since when" (not as a failed trip).
      if (c.reason === 'credit_exhausted') await recordPlannerOutcome(db, { ok: false, reason: c.reason, kind: 'call' });
    }
  } catch (err) {
    console.error('[planner-health] usage', err instanceof Error ? err.message : err);
  }
}

/** The `planner` block of /api/stats. Our own scripts' trips (internal) are left out of the counts. */
export async function plannerBlock(db: PrismaClient, now: Date): Promise<PlannerBlock> {
  const dayAgo = new Date(now.getTime() - DAY);
  const [rows, lastTripOk, lastTripFail, lastCall, usageDays] = await Promise.all([
    db.plannerEvent.findMany({ where: { kind: 'trip', internal: false, createdAt: { gte: dayAgo } }, select: { ok: true, reason: true, paid: true, createdAt: true } }),
    db.plannerEvent.findFirst({ where: { kind: 'trip', ok: true }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
    db.plannerEvent.findFirst({ where: { kind: 'trip', ok: false }, orderBy: { createdAt: 'desc' }, select: { createdAt: true, reason: true } }),
    db.claudeUsageDay.findFirst({ where: { lastOkAt: { not: null } }, orderBy: { lastOkAt: 'desc' }, select: { lastOkAt: true } }),
    db.claudeUsageDay.findMany({ where: { day: { gte: new Date(now.getTime() - 30 * DAY).toISOString().slice(0, 10) } }, select: { day: true, calls: true, costMicroUsd: true } }),
  ]);
  const okTimes = [lastTripOk?.createdAt, lastCall?.lastOkAt].filter((d): d is Date => Boolean(d));
  const lastOk = okTimes.sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const firstCredit = await db.plannerEvent.findFirst({
    where: { ok: false, reason: 'credit_exhausted', ...(lastOk ? { createdAt: { gt: lastOk } } : {}) },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true },
  });
  return plannerBlockOf({
    now,
    rows,
    lastTripOk: lastTripOk?.createdAt ?? null,
    lastTripFail: lastTripFail ? { at: lastTripFail.createdAt, reason: lastTripFail.reason } : null,
    lastCallOk: lastCall?.lastOkAt ?? null,
    firstCreditFailAfterOk: firstCredit?.createdAt ?? null,
    usageDays,
  });
}
