// The discount popup (24 Dec, Jarne: "een pop-up dat als ze een tijdje, zoveel minuten op mijn website zitten, ze voor
// vandaag een ganse maand zoveel % korting krijgen"): after 2 minutes of visible time on a trip page whose paywall was
// seen, half of the visitors (the popup arm) get ONE popup: the first month of Plus at 50% (€4.50 instead of €9), for
// a real 24 hours the server signed. The other half (control) see nothing; both are counted (offer_popup_seen per arm).
// Never for Plus, never for our own traffic, never twice. The discount itself is applied by the server only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { X } from 'lucide-react';
import { apiClient, getAuthToken } from '@/lib/apiClient';
import { readAttribution } from '@/lib/attribution';
import { trackFunnel } from '@/lib/funnel';
import { formatMoney } from '@/i18n/format';
import { pixelEvent } from '@/lib/pixel';
import { CheckoutConsent } from '@/components/checkout/CheckoutConsent';
import { OFFER_EUR, PLUS_MONTHLY_EUR, countdown, endOffer, mayOffer, pickArm, popupDue, readOffer, saveOffer } from '@/lib/offer';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** The signup link that brings the visitor back to Plus with the offer (the token stays in this browser). */
export const OFFER_SIGNUP = `/signup?next=${encodeURIComponent('/pricing?plan=monthly&offer=popup50')}`;

/** Visible time on this page, counted per second only while the tab is in view. */
function useVisibleMs(running: boolean): number {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') setMs((m) => m + 1000);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return ms;
}

/** Seconds left until `expiresAt`, ticking once a second while shown. */
function useRemaining(expiresAt: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);
  return expiresAt ? Math.max(0, Date.parse(expiresAt) - now) : 0;
}

export function OfferPopup({ plus, paywallSeen, lockedGems, gemsOn }: { plus: boolean; paywallSeen: boolean; lockedGems: number; gemsOn: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [offer, setOffer] = useState<{ token: string; expiresAt: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const asked = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);
  const before = useRef<Element | null>(null);

  const [counting, setCounting] = useState(() => mayOffer());
  const visibleMs = useVisibleMs(counting && !plus);
  const remaining = useRemaining(open ? offer?.expiresAt ?? null : null);
  const regular = formatMoney(PLUS_MONTHLY_EUR, undefined, { whole: true });
  const price = formatMoney(OFFER_EUR);

  // The moment: give the arm (once), tell the server, and for the popup arm show it with the server's token.
  useEffect(() => {
    if (asked.current || !popupDue({ visibleMs, paywallSeen, plus })) return;
    asked.current = true;
    setCounting(false);
    const prior = readOffer();
    const arm = prior?.arm ?? pickArm();
    const at = prior?.at ?? new Date().toISOString();
    saveOffer({ arm, at });
    const attribution = readAttribution();
    apiClient
      .post<{ token: string; expiresAt: string }>('/offer/popup', { arm, signedIn: !!getAuthToken(), ...(attribution ? { attribution } : {}) })
      .then((r) => {
        if (arm !== 'popup' || !r.data?.token) return;
        saveOffer({ arm, at, shown: true, token: r.data.token, expiresAt: r.data.expiresAt });
        setOffer({ token: r.data.token, expiresAt: r.data.expiresAt });
        before.current = document.activeElement;
        setOpen(true);
      })
      .catch((err) => {
        // Plus already (409): never again. Anything else: the popup arm may get it on a later trip page.
        if (axios.isAxiosError(err) && err.response?.status === 409) saveOffer({ arm, at, done: true });
      });
  }, [visibleMs, paywallSeen, plus]);

  const close = useCallback(() => {
    setOpen(false);
    (before.current as HTMLElement | null)?.focus?.();
  }, []);

  // Esc, the focus kept inside, the page behind not scrolling.
  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    el?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close]);

  const over = ended || (open && !!offer && remaining <= 0);
  useEffect(() => {
    if (open && offer && remaining <= 0) endOffer();
  }, [open, offer, remaining]);

  if (!open || !offer) return null;

  const signedIn = !!getAuthToken();
  async function start() {
    if (!offer) return;
    if (!signedIn) {
      navigate(OFFER_SIGNUP);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      pixelEvent('InitiateCheckout');
      const res = await apiClient.post<{ url: string }>('/stripe/create-checkout-session', { plan: 'monthly', consent: agree, offer: offer.token });
      if (res.data.url) window.location.href = res.data.url;
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 410 || status === 409) {
        endOffer();
        setEnded(true);
      } else setError(t('offer.failed'));
    } finally {
      setBusy(false);
    }
  }

  const perks = [gemsOn && lockedGems > 0 ? t('trip.gemsWaiting', { count: lockedGems }) : t('pricing.everyGem'), t('pricing.cheapest'), t('pricing.pdf'), t('pricing.plus1')];

  return (
    <div className="offer-sheet" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="offer-title" aria-describedby="offer-price" tabIndex={-1} className="offer-card theme-night">
        <button type="button" className="offer-x" onClick={close} aria-label={t('common.close')}>
          <X size={20} aria-hidden="true" />
        </button>
        <p className="offer-eyebrow">RoamGem Plus · −50%</p>
        <h2 id="offer-title" className="offer-title">{t('offer.title')}</h2>
        <p id="offer-price" className="offer-price">
          <span className="sr-only">{t('offer.priceLabel', { price, regular })}</span>
          <span aria-hidden="true">
            <del className="offer-was num">{regular}</del> <b className="offer-now num">{price}</b>
          </span>
        </p>
        <p className="offer-then">{t('offer.then', { regular })}</p>

        <h3 className="offer-sub">{t('offer.forTrip')}</h3>
        <ul className="offer-perks">
          {perks.map((p) => <li key={p}>{p}</li>)}
        </ul>

        {over ? (
          <p className="offer-ended" role="status">{t('offer.ended', { regular })}</p>
        ) : (
          <>
            <p className="offer-timer">
              <span className="num" role="timer" aria-live="off">{t('offer.endsIn', { time: countdown(remaining) })}</span>
            </p>
            {signedIn && <CheckoutConsent id="consent-offer" checked={agree} onChange={(v) => { setAgree(v); if (v) trackFunnel('offer_open', 'plus', 'popup'); }} />}
            <button type="button" className="btn-primary offer-cta" disabled={busy || (signedIn && !agree)} onClick={() => void start()}>
              {busy ? t('offer.opening') : signedIn ? t('offer.cta', { price }) : t('offer.ctaSignup', { price })}
            </button>
            {!signedIn && <p className="offer-small">{t('offer.signupNote')}</p>}
            {error && <p className="offer-small" role="alert">{error}</p>}
          </>
        )}
        <button type="button" className="offer-no" onClick={close}>{t('offer.notNow')}</button>
        <p className="offer-small">{t('offer.once')}</p>
      </div>
    </div>
  );
}
