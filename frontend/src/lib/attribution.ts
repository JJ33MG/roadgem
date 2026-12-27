// Where visitors come from (17 Dec, launch plan step 2): first-party, no cookies, nothing sent to anyone else.
// On a page view the site works out the source: utm_* parameters, else an ad click id (gclid), else the referring site
// mapped to a channel, else "direct". The first source is kept for good, the latest outside source ("last") is updated
// on each return from somewhere else. Both go with sign-up, trip planning, a trip claim and checkouts (x-rg-src
// header, see apiClient.ts) so the server can count sign-ups, trips and purchases per channel. No id, no email:
// only short source tokens, the referring host and the landing path.

import { isInternal, noteInternalFlag } from './internal';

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

export const ATTRIBUTION_KEY = 'roamgem_src';
/** A return from the same source within this time is the same visit (a reload, a second tab). */
const SESSION_MS = 30 * 60_000;

const clean = (v: string | null | undefined): string | undefined => {
  if (!v) return undefined;
  const t = v.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return t || undefined;
};

/** Short names people put in utm_source, to the channel name. */
const SOURCE_ALIASES: Record<string, string> = {
  yt: 'youtube', ig: 'instagram', insta: 'instagram', fb: 'facebook', meta: 'facebook', pin: 'pinterest', twitter: 'x', tw: 'x',
  tt: 'tiktok', mail: 'email', newsletter: 'email',
};

type Rule = [RegExp, string, string];
// [host or app package, source, medium]. The first match wins.
const REFERRERS: Rule[] = [
  [/(^|\.)(youtube\.com|youtu\.be)$|^com\.google\.android\.youtube$/, 'youtube', 'social'],
  [/(^|\.)instagram\.com$|^com\.instagram\.android$/, 'instagram', 'social'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$|^com\.facebook\.(katana|orca)$/, 'facebook', 'social'],
  [/(^|\.)pinterest\.[a-z.]+$|^pin\.it$|^com\.pinterest$/, 'pinterest', 'social'],
  [/(^|\.)reddit\.com$|^redd\.it$|^com\.reddit\.frontpage$/, 'reddit', 'social'],
  [/^t\.co$|(^|\.)(x|twitter)\.com$|^com\.twitter\.android$/, 'x', 'social'],
  [/(^|\.)tiktok\.com$|^com\.zhiliaoapp\.musically$/, 'tiktok', 'social'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'linkedin', 'social'],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, 'chatgpt', 'ai'],
  [/(^|\.)perplexity\.ai$/, 'perplexity', 'ai'],
  [/(^|\.)(gemini\.google\.com|claude\.ai|copilot\.microsoft\.com)$/, 'ai-assistant', 'ai'],
  [/(^|\.)(mail\.google\.com|outlook\.(live|office)\.com|mail\.yahoo\.com)$|^com\.google\.android\.gm$/, 'email', 'email'],
  [/(^|\.)google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/, 'google', 'organic'],
  [/(^|\.)bing\.com$/, 'bing', 'organic'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo', 'organic'],
  [/(^|\.)ecosia\.org$/, 'ecosia', 'organic'],
  [/(^|\.)(yahoo\.com|search\.yahoo\.[a-z.]+)$/, 'yahoo', 'organic'],
];

/** Pages people pass through on the way back, which are no source: payments, sign-in, our own sites. */
const IGNORED = /(^|\.)(stripe\.com|paypal\.com|roamgem\.com|routify\.[a-z.]+|up\.railway\.app|accounts\.google\.com)$/;

const hostOf = (ref: string): string | null => {
  try {
    const u = new URL(ref);
    return (u.hostname || u.host || '').toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
};

/** The channel of a referring page; null for none, our own site or a pass-through (payment, sign-in). */
export function channelFromReferrer(referrer: string, ownHost = ''): Touch | null {
  if (!referrer) return null;
  const host = hostOf(referrer);
  if (!host) return null;
  const own = ownHost.toLowerCase().replace(/^www\./, '');
  if ((own && (host === own || host.endsWith(`.${own}`))) || IGNORED.test(host)) return null;
  const hit = REFERRERS.find(([re]) => re.test(host));
  const shown = host.slice(0, 100);
  return hit ? { source: hit[1], medium: hit[2], referrer: shown } : { source: 'referral', medium: 'referral', referrer: shown };
}

const landingOf = (pathname: string) => (pathname || '/').split(/[?#]/)[0].slice(0, 200) || '/';

/** Where this page view came from; null when it came from nowhere new (direct, our own pages, a payment page). */
export function touchFromPage(href: string, referrer: string): Touch | null {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  const q = u.searchParams;
  const landing = landingOf(u.pathname);
  const utm = clean(q.get('utm_source'));
  if (utm) {
    const t: Touch = { source: SOURCE_ALIASES[utm] ?? utm, landing };
    const medium = clean(q.get('utm_medium'));
    const campaign = clean(q.get('utm_campaign'));
    const content = clean(q.get('utm_content'));
    if (medium) t.medium = medium;
    if (campaign) t.campaign = campaign;
    if (content) t.content = content;
    const ref = channelFromReferrer(referrer, u.hostname);
    if (ref?.referrer) t.referrer = ref.referrer;
    return t;
  }
  if (q.get('gclid') || q.get('gbraid') || q.get('wbraid')) return { source: 'google', medium: 'cpc', landing };
  const ref = channelFromReferrer(referrer, u.hostname);
  if (ref) return { ...ref, landing };
  if (q.get('fbclid')) return { source: 'facebook', medium: 'social', landing };
  if (q.get('ttclid')) return { source: 'tiktok', medium: 'cpc', landing };
  return null;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const validTouch = (t: unknown): t is Touch => !!t && typeof t === 'object' && typeof (t as Touch).source === 'string' && !!(t as Touch).source;

/** This page view's sources, kept in memory too: some in-app browsers empty or block their storage while the page is
 *  open, and every later step then looked like a visitor from nowhere (27 Dec). */
let thisPage: Attribution | null = null;

function readStored(store: Store | null): Attribution | null {
  try {
    const raw = store?.getItem(ATTRIBUTION_KEY);
    if (!raw) return null;
    const a = JSON.parse(raw) as Partial<Attribution>;
    return validTouch(a.first) ? { first: a.first, last: validTouch(a.last) ? a.last : a.first } : null;
  } catch {
    return null;
  }
}

/** The first and last source as stored, else as this page view found them; null for neither. A given store is read as is. */
export function readAttribution(store?: Store | null): Attribution | null {
  return store === undefined ? readStored(safeStorage()) ?? thisPage : readStored(store);
}

const sameSource = (a: Touch, b: Touch) => a.source === b.source && a.medium === b.medium && a.campaign === b.campaign && a.content === b.content;

export interface Capture {
  attribution: Attribution;
  /** The touch to count as a visit (first page view, or a return from another source); null for no new visit. */
  visit: Touch | null;
  first: boolean;
}

/**
 * Notes this page view: the first ever sets first and last (direct when it came from nowhere); a later one from an
 * outside source moves last, unless it is the same source within half an hour (a reload). Works without storage
 * (private mode): then every visit counts as a first one, which is the honest answer.
 */
export function captureAttribution(href: string, referrer: string, now = new Date(), store: Store | null = safeStorage()): Capture {
  const at = now.toISOString();
  const page = touchFromPage(href, referrer);
  const stored = readAttribution(store);
  let out: Capture;
  if (!stored) {
    const first: Touch = { ...(page ?? { source: 'direct', landing: landingOf(safePath(href)) }), at };
    out = { attribution: { first, last: first }, visit: first, first: true };
  } else if (page && !(sameSource(page, stored.last) && stored.last.at && now.getTime() - Date.parse(stored.last.at) < SESSION_MS)) {
    out = { attribution: { first: stored.first, last: { ...page, at } }, visit: page, first: false };
  } else {
    // Same visit (or direct): keep the sources; the session window runs from the latest page view.
    const last = page ? { ...stored.last, at } : stored.last;
    out = { attribution: { first: stored.first, last }, visit: null, first: false };
  }
  try {
    store?.setItem(ATTRIBUTION_KEY, JSON.stringify(out.attribution));
  } catch {
    // Storage full or blocked: the sources hold for this page only.
  }
  return out;
}

const safePath = (href: string) => {
  try {
    return new URL(href).pathname;
  } catch {
    return '/';
  }
};

function safeStorage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The header value for the API (URI-encoded JSON, header-safe); empty when nothing is known. */
export function attributionHeader(a: Attribution | null = readAttribution()): string {
  if (!a) return '';
  try {
    return encodeURIComponent(JSON.stringify(a));
  } catch {
    return '';
  }
}

/** Counts a visit from a new source (no id, no user): best effort, never in the way. `internal`: our own scripts'
 * browser (22 Dec), sent in the body because a beacon carries no header. */
export function sendVisit(c: Capture, apiBase = '/api', internal = isInternal()): void {
  if (!c.visit) return;
  try {
    const body = new Blob([JSON.stringify({ first: c.first, touch: c.visit, ...(internal ? { internal: true } : {}) })], { type: 'application/json' });
    navigator.sendBeacon?.(`${apiBase}/track/visit`, body);
  } catch {
    // Counting is best effort.
  }
}

let started = false;
/** Once per page load, at start-up (apiBase: the API's base URL, as apiClient has it). */
export function startAttribution(apiBase?: string): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  try {
    const internal = noteInternalFlag(window.location.href);
    const c = captureAttribution(window.location.href, document.referrer);
    thisPage = c.attribution;
    sendVisit(c, apiBase ?? '/api', internal);
  } catch {
    // Never breaks the site.
  }
}
