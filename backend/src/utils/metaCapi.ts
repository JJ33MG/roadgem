// Meta Conversions API (22 Dec, RoamGem traction test): the server tells Meta about a planned trip (Lead), a new
// account (CompleteRegistration) and a payment (Purchase, from the Stripe webhook, with value and currency), so ads can
// be measured even when the browser pixel is blocked. Rules:
// - Only when META_PIXEL_ID and META_CAPI_TOKEN are set; otherwise every call is a no-op.
// - Only for visitors who said yes to marketing cookies: the site sends `x-rg-consent: 1` (apiClient.ts) and a checkout
//   carries that yes in its Stripe metadata (`metaConsent`). Without it nothing is sent and nothing is stored.
// - The browser pixel sends the same event with the same event id (frontend/src/lib/pixel.ts `metaEventId`), so Meta
//   counts it once (deduplication on event_name + event_id).
// - The e-mail and the user id are hashed (SHA-256 of the trimmed, lower-cased value) as Meta asks; _fbp/_fbc, the IP
//   address and the user agent go unhashed, as Meta asks.
// - The token is never logged: errors are logged without the request.
import { createHash } from 'crypto';

export type MetaEventName = 'Lead' | 'CompleteRegistration' | 'Purchase';

/** The shared event ids; frontend/src/lib/pixel.ts builds the same strings. */
export const metaEventId = {
  lead: (tripId: string) => `lead-${tripId}`,
  registration: (userId: string) => `reg-${userId}`,
  purchase: (stripeSessionId: string) => `purchase-${stripeSessionId}`,
};

const GRAPH_VERSION = () => process.env.META_GRAPH_VERSION?.trim() || 'v25.0';
const real = (v?: string) => (v && v.trim() && !/YOUR_/.test(v) ? v.trim() : undefined);

export function capiConfig(env: NodeJS.ProcessEnv = process.env): { pixelId: string; token: string; testCode?: string } | null {
  const pixelId = real(env.META_PIXEL_ID);
  const token = real(env.META_CAPI_TOKEN);
  if (!pixelId || !token || !/^\d{5,20}$/.test(pixelId)) return null;
  return { pixelId, token, ...(real(env.META_CAPI_TEST_CODE) ? { testCode: real(env.META_CAPI_TEST_CODE) } : {}) };
}

/** What the browser told us about this visitor: consent and Meta's own first-party ids. */
export interface MetaContext {
  consent: boolean;
  fbp?: string;
  fbc?: string;
  ip?: string;
  ua?: string;
  url?: string;
}

const FBP = /^fb\.\d\.\d{10,13}\.\d{1,20}$/;
const FBC = /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_-]{1,500}$/;
const clip = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);
const pageUrl = (v: unknown): string | undefined => {
  const s = clip(v, 500);
  if (!s) return undefined;
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) ? `${u.origin}${u.pathname}` : undefined; // no query: it can hold codes
  } catch {
    return undefined;
  }
};

/** From a request: x-rg-consent (1 = marketing yes), x-rg-fb ("fbp|fbc" cookies), the IP, user agent and page. */
export function readMetaContext(req: { headers: Record<string, unknown>; ip?: string }): MetaContext {
  const consent = req.headers['x-rg-consent'] === '1';
  if (!consent) return { consent: false };
  const [fbp, fbc] = String(req.headers['x-rg-fb'] ?? '').split('|');
  return {
    consent: true,
    ...(fbp && FBP.test(fbp) ? { fbp } : {}),
    ...(fbc && FBC.test(fbc) ? { fbc } : {}),
    ...(clip(req.ip, 64) ? { ip: clip(req.ip, 64) } : {}),
    ...(clip(req.headers['user-agent'], 400) ? { ua: clip(req.headers['user-agent'], 400) } : {}),
    ...(pageUrl(req.headers.referer) ? { url: pageUrl(req.headers.referer) } : {}),
  };
}

/** Stripe metadata for a checkout (values at most 500 characters); nothing without consent. */
export function metaCheckoutMetadata(ctx: MetaContext): Record<string, string> {
  if (!ctx.consent) return {};
  const out: Record<string, string> = { metaConsent: '1' };
  if (ctx.fbp) out.metaFbp = ctx.fbp;
  if (ctx.fbc) out.metaFbc = ctx.fbc.slice(0, 500);
  if (ctx.ip) out.metaIp = ctx.ip;
  if (ctx.ua) out.metaUa = ctx.ua.slice(0, 500);
  if (ctx.url) out.metaUrl = ctx.url;
  return out;
}

/** The context back from a completed checkout's metadata (cleaned again). */
export function metaContextFromMetadata(meta: Record<string, string> | null | undefined): MetaContext {
  if (!meta || meta.metaConsent !== '1') return { consent: false };
  return {
    consent: true,
    ...(meta.metaFbp && FBP.test(meta.metaFbp) ? { fbp: meta.metaFbp } : {}),
    ...(meta.metaFbc && FBC.test(meta.metaFbc) ? { fbc: meta.metaFbc } : {}),
    ...(clip(meta.metaIp, 64) ? { ip: clip(meta.metaIp, 64) } : {}),
    ...(clip(meta.metaUa, 500) ? { ua: clip(meta.metaUa, 500) } : {}),
    ...(pageUrl(meta.metaUrl) ? { url: pageUrl(meta.metaUrl) } : {}),
  };
}

/**
 * A checkout's params with the consent context in its metadata and the Stripe session id in the success URL
 * (`cs={CHECKOUT_SESSION_ID}`, filled in by Stripe), so the browser's Purchase event can carry the same event id.
 */
export function withMetaCheckout<T extends { metadata?: Record<string, string | number | null> | null; success_url?: string }>(params: T, ctx: MetaContext): T {
  const extra = metaCheckoutMetadata(ctx);
  const out: T = Object.keys(extra).length ? { ...params, metadata: { ...(params.metadata ?? {}), ...extra } } : { ...params };
  if (out.success_url && !out.success_url.includes('{CHECKOUT_SESSION_ID}')) {
    const [base, hash] = out.success_url.split('#');
    out.success_url = `${base}${base.includes('?') ? '&' : '?'}cs={CHECKOUT_SESSION_ID}${hash !== undefined ? `#${hash}` : ''}`;
  }
  return out;
}

/** SHA-256 hex of a normalised value (Meta: trim, lower case, then hash). */
export const hashForMeta = (v: string) => createHash('sha256').update(v.trim().toLowerCase()).digest('hex');

export interface CapiEventInput {
  name: MetaEventName;
  eventId: string;
  ctx: MetaContext;
  email?: string | null;
  userId?: string | null;
  /** Purchase only: euros, VAT included. */
  value?: number;
  currency?: string;
  at?: Date;
}

/** One server event in Meta's format, or null when it may not be sent (no consent). */
export function buildCapiEvent(i: CapiEventInput): Record<string, unknown> | null {
  if (!i.ctx.consent) return null;
  const userData: Record<string, unknown> = {};
  if (i.email && /@/.test(i.email)) userData.em = [hashForMeta(i.email)];
  if (i.userId) userData.external_id = [hashForMeta(i.userId)];
  if (i.ctx.fbp) userData.fbp = i.ctx.fbp;
  if (i.ctx.fbc) userData.fbc = i.ctx.fbc;
  if (i.ctx.ip) userData.client_ip_address = i.ctx.ip;
  if (i.ctx.ua) userData.client_user_agent = i.ctx.ua;
  const custom: Record<string, unknown> = {};
  if (typeof i.value === 'number' && Number.isFinite(i.value)) {
    custom.value = Math.round(i.value * 100) / 100;
    custom.currency = (i.currency || 'EUR').toUpperCase();
  }
  return {
    event_name: i.name,
    event_time: Math.floor((i.at ?? new Date()).getTime() / 1000),
    event_id: i.eventId,
    action_source: 'website',
    ...(i.ctx.url ? { event_source_url: i.ctx.url } : {}),
    user_data: userData,
    ...(Object.keys(custom).length ? { custom_data: custom } : {}),
  };
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number }>;

/** Sends one event; resolves to whether Meta accepted it. Never throws, never logs the token or the payload. */
export async function sendCapiEvent(input: CapiEventInput, opts: { env?: NodeJS.ProcessEnv; fetchFn?: FetchLike } = {}): Promise<boolean> {
  const cfg = capiConfig(opts.env ?? process.env);
  if (!cfg) return false;
  const event = buildCapiEvent(input);
  if (!event) return false;
  const fetchFn = opts.fetchFn ?? (fetch as unknown as FetchLike);
  try {
    const res = await fetchFn(`https://graph.facebook.com/${GRAPH_VERSION()}/${cfg.pixelId}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [event], access_token: cfg.token, ...(cfg.testCode ? { test_event_code: cfg.testCode } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.warn(`[meta-capi] ${input.name} refused (HTTP ${res.status})`);
    return res.ok;
  } catch (err) {
    console.warn(`[meta-capi] ${input.name} failed: ${err instanceof Error ? err.name : 'error'}`);
    return false;
  }
}

/** Fire and forget, after the answer: measuring never slows down or breaks the site. */
export function capiInBackground(input: CapiEventInput): void {
  if (!capiConfig() || !input.ctx.consent) return;
  void sendCapiEvent(input);
}

/** The Purchase event of a paid Stripe checkout (completed or async-succeeded), or null (unpaid, other event, no yes). */
export function purchaseCapiInput(event: { type: string; data: { object: unknown } }): CapiEventInput | null {
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return null;
  const s = event.data.object as {
    id?: string;
    payment_status?: string;
    amount_total?: number | null;
    currency?: string | null;
    metadata?: Record<string, string> | null;
    customer_details?: { email?: string | null } | null;
    customer_email?: string | null;
    created?: number;
  };
  if (!s?.id || s.payment_status !== 'paid') return null;
  const ctx = metaContextFromMetadata(s.metadata);
  if (!ctx.consent) return null;
  return {
    name: 'Purchase',
    eventId: metaEventId.purchase(s.id),
    ctx,
    email: s.customer_details?.email ?? s.customer_email ?? null,
    userId: s.metadata?.userId || null,
    value: typeof s.amount_total === 'number' ? s.amount_total / 100 : 0,
    currency: s.currency || 'eur',
  };
}
