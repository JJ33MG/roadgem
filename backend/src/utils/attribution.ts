// Where people come from (17 Dec, first-party attribution). The site remembers a visitor's first source and the latest
// outside source (frontend/src/lib/attribution.ts) and sends both in the x-rg-src header; sign-up, trip planning, a trip
// claim and every Stripe checkout store them, so sign-ups, trips and purchases can be counted per channel.
// Values are cleaned hard: short lower-case tokens, a hostname, a path without query. Never an email or an id.

export interface Touch {
  source: string;
  medium?: string;
  campaign?: string;
  content?: string;
  referrer?: string;
  landing?: string;
  at?: string;
}
export interface Attribution {
  first: Touch;
  last: Touch;
}

const token = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return t || undefined;
};
const host = (v: unknown): string | undefined =>
  typeof v === 'string' && /^[a-z0-9.-]{1,100}$/i.test(v.trim()) ? v.trim().toLowerCase() : undefined;
const path = (v: unknown): string | undefined => {
  if (typeof v !== 'string' || !v.startsWith('/')) return undefined;
  const p = v.split(/[?#]/)[0].replace(/[^A-Za-z0-9/._~%-]/g, '').slice(0, 200);
  return p || '/';
};
const date = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = Date.parse(v);
  return Number.isFinite(t) && t > Date.parse('2025-01-01') && t < Date.now() + 86_400_000 ? new Date(t).toISOString() : undefined;
};

/** One cleaned touch, or null without a usable source. */
export function parseTouch(v: unknown): Touch | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const source = token(o.source);
  if (!source) return null;
  const t: Touch = { source };
  const fields: [keyof Touch, string | undefined][] = [
    ['medium', token(o.medium)],
    ['campaign', token(o.campaign)],
    ['content', token(o.content)],
    ['referrer', host(o.referrer)],
    ['landing', path(o.landing)],
    ['at', date(o.at)],
  ];
  for (const [k, val] of fields) if (val) t[k] = val;
  return t;
}

/** The attribution from the x-rg-src header (URI-encoded JSON) or a body object; null when missing or unusable. */
export function parseAttribution(raw: unknown): Attribution | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw || raw.length > 4000) return null;
    try {
      v = JSON.parse(decodeURIComponent(raw));
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const first = parseTouch(o.first);
  if (!first) return null;
  return { first, last: parseTouch(o.last) ?? first };
}

/** From a request: the header first, else `attribution` in the body. */
export function readAttribution(req: { headers: Record<string, unknown>; body?: unknown }): Attribution | null {
  const h = req.headers['x-rg-src'];
  const fromHeader = typeof h === 'string' ? parseAttribution(h) : null;
  if (fromHeader) return fromHeader;
  const body = req.body as { attribution?: unknown } | undefined;
  return body && typeof body === 'object' ? parseAttribution(body.attribution) : null;
}

export interface AttributionFields {
  firstSource?: string;
  firstMedium?: string;
  firstCampaign?: string;
  firstContent?: string;
  firstReferrer?: string;
  firstLanding?: string;
  firstSeenAt?: Date;
  lastSource?: string;
  lastMedium?: string;
  lastCampaign?: string;
  lastContent?: string;
  lastReferrer?: string;
  lastLanding?: string;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The User / Trip columns for an attribution (unknown values left out). */
export function attributionFields(a: Attribution | null): AttributionFields {
  if (!a) return {};
  const out: Record<string, unknown> = {};
  for (const side of ['first', 'last'] as const) {
    const t = a[side];
    for (const k of ['source', 'medium', 'campaign', 'content', 'referrer', 'landing'] as const) if (t[k]) out[`${side}${cap(k)}`] = t[k];
  }
  if (a.first.at) out.firstSeenAt = new Date(a.first.at);
  return out as AttributionFields;
}

const META_KEYS = ['source', 'medium', 'campaign', 'content', 'landing'] as const;

/** Stripe checkout metadata (keys of at most 40 characters, values of at most 500). */
export function attributionMetadata(a: Attribution | null): Record<string, string> {
  if (!a) return {};
  const out: Record<string, string> = {};
  for (const side of ['first', 'last'] as const) {
    for (const k of META_KEYS) {
      if (side === 'last' && k === 'landing') continue;
      const v = a[side][k];
      if (v) out[`${side}${cap(k)}`] = v.slice(0, 200);
    }
  }
  return out;
}

export type PurchaseAttribution = Pick<AttributionFields, 'firstSource' | 'firstMedium' | 'firstCampaign' | 'firstContent' | 'firstLanding' | 'lastSource' | 'lastMedium' | 'lastCampaign' | 'lastContent'>;

/** The touches back from a completed checkout's metadata, cleaned again. */
export function attributionFromMetadata(meta: Record<string, string> | null | undefined): PurchaseAttribution {
  if (!meta) return {};
  const out: Record<string, string> = {};
  for (const side of ['first', 'last'] as const) {
    for (const k of META_KEYS) {
      const key = `${side}${cap(k)}`;
      const v = k === 'landing' ? path(meta[key]) : token(meta[key]);
      if (v && !(side === 'last' && k === 'landing')) out[key] = v;
    }
  }
  return out as PurchaseAttribution;
}
