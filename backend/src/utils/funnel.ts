// How close people came to buying (24 Dec, Jarne: "kan je ook checken of er mensen al dichtbij geweest zijn om iets aan
// te kopen op roadgem"). Four steps per product, counted server-side:
//   paywall_seen   the Trip pass block (where the locked gems are) came into view   (browser beacon)
//   offer_open     an offer was opened: the pass consent ticked, the Plus page, the activity book, the gift page (beacon)
//   checkout_start a Stripe checkout session was created                             (each Stripe route)
//   checkout_done  Stripe reported the checkout paid                                 (the webhook, once per session)
// Stored without IP, email, user or trip id: only the step, the product, whether the visitor was signed in and the
// visit's first-touch source (x-rg-src). Our own traffic is kept but marked internal (CLAUDE.md "Own traffic").
import type { PrismaClient } from '@prisma/client';
import type Stripe from 'stripe';
import { attributionFromMetadata, readAttribution, type Attribution, type PurchaseAttribution } from './attribution';
import { isInternalRequest } from './internalTraffic';
import { isArm, readArm, type Arm } from './offer';

//   trip_emailed   "Send me this trip" mailed the trip link (24 Dec; server, product trip_pass: it happens on the trip page)
//   offer_popup_seen  the discount popup's moment came (24 Dec; server, POST /api/offer/popup): arm popup = it was shown,
//                     arm control = the same moment for a visitor of the control arm, who sees nothing
// Engagement on the trip page (25 Dec: ~150 ad visits a day land on a trip page and nobody buys; did they leave within
// seconds or read and decide against it?). Browser beacons, product trip_pass, once per page view each:
//   trip_view      the trip page rendered with its trip (the denominator, counted by the same rules as the rest)
//   stay_10s / stay_30s   10 and 30 seconds of visible time on the page (a hidden tab does not count)
//   scroll_half    the bottom of the screen passed half of the page's height
//   ad_days_tap    the main button ("See the 3 days") of the first screen on a trip opened from an ad (26 Dec); a smaller link since 28 Dec
//   ad_plan_tap    the main button ("Plan my trip to ...") of that first screen (28 Dec)
export const ENGAGEMENT_STEPS = ['trip_view', 'stay_10s', 'stay_30s', 'scroll_half', 'ad_days_tap', 'ad_plan_tap'] as const;
export const FUNNEL_STEPS = ['paywall_seen', 'offer_open', 'checkout_start', 'checkout_done', 'trip_emailed', 'offer_popup_seen', ...ENGAGEMENT_STEPS] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];
export const isEngagementStep = (v: unknown): boolean => typeof v === 'string' && (ENGAGEMENT_STEPS as readonly string[]).includes(v);
export const FUNNEL_PRODUCTS = ['plus', 'trip_pass', 'kids_book', 'gift'] as const;
export type FunnelProduct = (typeof FUNNEL_PRODUCTS)[number];
/** The steps a browser may report; the checkout steps are only ever recorded by the server itself. */
export const BROWSER_STEPS: readonly FunnelStep[] = ['paywall_seen', 'offer_open', ...ENGAGEMENT_STEPS];

export const isFunnelStep = (v: unknown): v is FunnelStep => typeof v === 'string' && (FUNNEL_STEPS as readonly string[]).includes(v);
export const isFunnelProduct = (v: unknown): v is FunnelProduct => typeof v === 'string' && (FUNNEL_PRODUCTS as readonly string[]).includes(v);

/** Paid traffic: the ads' own URL tags (utm_medium=paid, docs/roamgem-launch/utm-links.md) and the usual synonyms. */
const PAID_MEDIA = new Set(['paid', 'cpc', 'ppc', 'paid_social', 'paid-social', 'paidsocial', 'ads', 'ad']);
export const isPaidMedium = (m: string | null | undefined): boolean => !!m && PAID_MEDIA.has(m);

export interface FunnelEventData {
  step: FunnelStep;
  product: FunnelProduct;
  signedIn: boolean;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  internal: boolean;
  /** The discount popup's A/B arm (24 Dec), only once the visitor was assigned one. */
  arm?: Arm;
}

/** The row for a step, with the visit's first touch (where this person first came from) as its channel. */
export function funnelEvent(step: FunnelStep, product: FunnelProduct, o: { signedIn: boolean; internal: boolean; attribution?: Attribution | null; purchase?: PurchaseAttribution; arm?: Arm | null }): FunnelEventData {
  const first = o.attribution?.first;
  const p = o.purchase;
  return {
    step,
    product,
    signedIn: o.signedIn === true,
    source: first?.source ?? p?.firstSource ?? null,
    medium: first?.medium ?? p?.firstMedium ?? null,
    campaign: first?.campaign ?? p?.firstCampaign ?? null,
    internal: o.internal === true,
    ...(isArm(o.arm) ? { arm: o.arm } : {}),
  };
}

type Db = { funnelEvent?: Pick<PrismaClient['funnelEvent'], 'create'> };

/** Stores one step. Never throws and never delays the visitor's way to the payment page. */
export async function recordFunnel(db: Db, data: FunnelEventData): Promise<void> {
  if (!db.funnelEvent) return;
  try {
    await db.funnelEvent.create({ data });
  } catch {
    // Counting is best effort.
  }
}

type Req = { headers: Record<string, unknown>; body?: unknown };

/** The Stripe metadata key that marks a checkout of our own (so its payment never counts as a customer's). */
export const OWN_META_KEY = 'rgInternal';

/** A checkout's params with our own mark added when the request is ours (a script or the ?rg_internal=1 browser). */
export function withOwnMark<T extends { metadata?: Stripe.MetadataParam }>(params: T, req: Req): T {
  return isInternalRequest(req) ? { ...params, metadata: { ...(params.metadata ?? {}), [OWN_META_KEY]: '1' } } : params;
}

/** checkout_start, right after a Stripe route created its session. */
export function checkoutStarted(db: Db, req: Req, product: FunnelProduct, signedIn: boolean): Promise<void> {
  return recordFunnel(db, funnelEvent('checkout_start', product, { signedIn, internal: isInternalRequest(req), attribution: readAttribution(req), arm: readArm(req) }));
}

/** checkout_done from a paid checkout session (its metadata carries the touches and our own mark). */
export function checkoutDoneEvent(kind: string, meta: Record<string, string>): FunnelEventData | null {
  const product = productOfKind(kind);
  if (!product) return null;
  return funnelEvent('checkout_done', product, { signedIn: !!meta.userId, internal: meta[OWN_META_KEY] === '1', purchase: attributionFromMetadata(meta), arm: isArm(meta.offerArm) ? meta.offerArm : null });
}

/** A Stripe checkout's kind as a funnel product. */
export function productOfKind(kind: string): FunnelProduct | null {
  if (kind === 'pass' || kind === 'trip_pass') return 'trip_pass';
  return isFunnelProduct(kind) ? kind : null;
}

// ---- /api/stats: the funnel block ----

export type StepCounts = Record<FunnelStep, number>;
export interface FunnelWindow {
  steps: StepCounts;
  byProduct: Record<FunnelProduct, StepCounts>;
  /** paid = utm_medium paid (the ads); organic = everything else, unknown sources included. */
  byChannel: { paid: StepCounts; organic: StepCounts };
  /** Per first-touch source ("unknown" without one). */
  bySource: Record<string, StepCounts>;
  /** The discount popup's A/B test (24 Dec): rows of visitors assigned to an arm, from that moment on. */
  byArm: Record<Arm, StepCounts>;
}
export interface FunnelStats {
  /** Counts are events, not people (no id is stored); the browser sends each step at most once per page view. */
  model: 'events';
  /** When the first step was recorded (null: nothing yet). Before it nothing was measured. */
  since: string | null;
  last7d: FunnelWindow;
  last30d: FunnelWindow;
  /** Our own traffic (internal), never in the numbers above. */
  ownTraffic: { last7d: StepCounts; last30d: StepCounts };
}

const steps0 = (): StepCounts => ({ paywall_seen: 0, offer_open: 0, checkout_start: 0, checkout_done: 0, trip_emailed: 0, offer_popup_seen: 0, trip_view: 0, stay_10s: 0, stay_30s: 0, scroll_half: 0, ad_days_tap: 0, ad_plan_tap: 0 });
const window0 = (): FunnelWindow => ({
  steps: steps0(),
  byProduct: { plus: steps0(), trip_pass: steps0(), kids_book: steps0(), gift: steps0() },
  byChannel: { paid: steps0(), organic: steps0() },
  bySource: {},
  byArm: { popup: steps0(), control: steps0() },
});

export interface FunnelGroup {
  step: string;
  product: string;
  source: string | null;
  medium: string | null;
  internal: boolean;
  arm?: string | null;
  _count: { _all: number };
}

/** Pure: grouped rows into the window's counts; own rows only into `own`. */
export function foldFunnel(rows: FunnelGroup[]): { real: FunnelWindow; own: StepCounts } {
  const real = window0();
  const own = steps0();
  for (const r of rows) {
    if (!isFunnelStep(r.step)) continue;
    const n = r._count._all;
    if (r.internal) {
      own[r.step] += n;
      continue;
    }
    real.steps[r.step] += n;
    if (isFunnelProduct(r.product)) real.byProduct[r.product][r.step] += n;
    real.byChannel[isPaidMedium(r.medium) ? 'paid' : 'organic'][r.step] += n;
    (real.bySource[r.source || 'unknown'] ??= steps0())[r.step] += n;
    if (isArm(r.arm)) real.byArm[r.arm][r.step] += n;
  }
  return { real, own };
}

const DAY = 86_400_000;

export async function buildFunnelStats(db: Pick<PrismaClient, 'funnelEvent'>, now: Date): Promise<FunnelStats> {
  const group = (days: number) =>
    db.funnelEvent.groupBy({ by: ['step', 'product', 'source', 'medium', 'internal', 'arm'], where: { createdAt: { gte: new Date(now.getTime() - days * DAY) } }, _count: { _all: true } });
  const [g7, g30, first] = await Promise.all([group(7), group(30), db.funnelEvent.findFirst({ where: { internal: false }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } })]);
  const w7 = foldFunnel(g7 as unknown as FunnelGroup[]);
  const w30 = foldFunnel(g30 as unknown as FunnelGroup[]);
  return { model: 'events', since: first?.createdAt.toISOString() ?? null, last7d: w7.real, last30d: w30.real, ownTraffic: { last7d: w7.own, last30d: w30.own } };
}
