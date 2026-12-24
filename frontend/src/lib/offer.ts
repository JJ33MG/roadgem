// The discount popup (24 Dec, Jarne: "een pop-up dat als ze een tijdje, zoveel minuten op mijn website zitten, ze voor
// vandaag een ganse maand zoveel % korting krijgen"): 50% off the first month of Plus, as an honest A/B test.
// Once a visitor (not Plus, not our own traffic) has spent 2 minutes of visible time on a trip page AND saw its paywall,
// they get an arm at random: popup (the popup, once, with a real 24-hour offer the server signed) or control (nothing).
// Kept in this browser (localStorage) so it never shows twice; after the 24 hours the offer is gone for good.
import { isInternal } from './internal';

export const OFFER_KEY = 'roamgem_offer';
/** Two minutes of visible time on one trip page. */
export const POPUP_AFTER_MS = 120_000;
export const PLUS_MONTHLY_EUR = 9;
export const OFFER_EUR = 4.5;

export type Arm = 'popup' | 'control';
export interface OfferState {
  arm: Arm;
  /** When the arm was given (ISO). */
  at: string;
  /** The popup was shown (only the popup arm, once the server gave a token). */
  shown?: boolean;
  token?: string;
  expiresAt?: string;
  /** Plus already, or refused by the server: never again. */
  done?: boolean;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
function safeStorage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readOffer(store: Store | null = safeStorage()): OfferState | null {
  try {
    const v = JSON.parse(store?.getItem(OFFER_KEY) ?? 'null') as OfferState | null;
    return v && (v.arm === 'popup' || v.arm === 'control') ? v : null;
  } catch {
    return null;
  }
}

export function saveOffer(s: OfferState, store: Store | null = safeStorage()): void {
  try {
    store?.setItem(OFFER_KEY, JSON.stringify(s));
  } catch {
    // Blocked storage: the popup simply never shows.
  }
}

/** The visitor's arm once given (sent as x-rg-arm and in the funnel beacon); null before. */
export const currentArm = (store: Store | null = safeStorage()): Arm | null => readOffer(store)?.arm ?? null;

/** A random arm, half and half. */
export const pickArm = (rand: () => number = Math.random): Arm => (rand() < 0.5 ? 'popup' : 'control');

/** Whether this visitor may still get an arm (or, popup arm, the popup they did not get yet). Never our own traffic. */
export function mayOffer(store: Store | null = safeStorage()): boolean {
  if (isInternal(store)) return false;
  const s = readOffer(store);
  if (!s) return true;
  return s.arm === 'popup' && !s.shown && !s.done;
}

/** The popup's moment: 2 minutes visible on the trip page, its paywall seen, not Plus, and never before. */
export function popupDue(i: { visibleMs: number; paywallSeen: boolean; plus: boolean }, store: Store | null = safeStorage()): boolean {
  return !i.plus && i.paywallSeen && i.visibleMs >= POPUP_AFTER_MS && mayOffer(store);
}

/** The signed offer while its 24 hours run; null otherwise (control, none, or ended). */
export function activeOffer(now = Date.now(), store: Store | null = safeStorage()): { token: string; expiresAt: string } | null {
  const s = readOffer(store);
  if (!s || s.arm !== 'popup' || !s.token || !s.expiresAt || s.done) return null;
  return Date.parse(s.expiresAt) > now ? { token: s.token, expiresAt: s.expiresAt } : null;
}

/** The offer ended (expired, used up, or the server said so): it never comes back. */
export function endOffer(store: Store | null = safeStorage()): void {
  const s = readOffer(store);
  if (s) saveOffer({ ...s, token: undefined, done: true }, store);
}

/** "23:59:08" (hours may pass 24 never: the offer lasts 24 hours). */
export function countdown(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
}
