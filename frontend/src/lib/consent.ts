// Cookie consent (30 Nov). RoamGem's own storage (sign-in, language, trip key) is strictly necessary and needs no
// consent. Marketing (the Meta and TikTok Pixels, to measure ads) loads only after a clear yes, and the choice can be changed
// from the footer at any time.
export const CONSENT_KEY = 'roamgem_consent';
export const CONSENT_EVENT = 'roamgem-consent';
export const CONSENT_OPEN_EVENT = 'roamgem-consent-open';

export interface Consent {
  v: 1;
  marketing: boolean;
  at: string;
}

export function readConsent(): Consent | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<Consent>;
    return c && c.v === 1 && typeof c.marketing === 'boolean' && typeof c.at === 'string' ? (c as Consent) : null;
  } catch {
    return null;
  }
}

export function saveConsent(choice: { marketing: boolean }): Consent {
  const c: Consent = { v: 1, marketing: choice.marketing, at: new Date().toISOString() };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(c));
  } catch {
    // Private mode: the choice holds for this visit only.
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: c }));
  return c;
}

/** Opens the cookie settings again (footer link). */
export const openConsent = () => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));

/** Removes Meta's and TikTok's cookies after a "no" that follows an earlier "yes". */
export function clearMarketingCookies(): void {
  for (const name of ['_fbp', '_fbc', '_ttp']) {
    document.cookie = `${name}=; Max-Age=0; path=/`;
    document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname.replace(/^www\./, '')}`;
  }
}
