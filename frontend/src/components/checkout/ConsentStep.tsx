// The consent step (25 Dec; in a week ~890 visits, 11 opened an offer, 0 reached Stripe: the buy button sat grey until
// a box above it was ticked). The buy buttons are active from the start; the click opens this small dialog with the
// SAME sentence and the SAME unticked box (EU consumer law: the express request to start at once and the end of the
// 14-day right of withdrawal). "Continue to payment" stays off until the tick; only then does the page call checkout.
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { OPERATOR } from '@/pages/legal/LegalLayout';
import { CheckoutConsent } from './CheckoutConsent';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface Props {
  open: boolean;
  /** The id of the checkbox (one per page). */
  id: string;
  /** What is being bought, e.g. "Trip pass for this trip, €4.99". */
  summary?: ReactNode;
  /** A line above the box, e.g. "Your account is ready. Tick the box to start Plus." */
  note?: ReactNode;
  /** Another consent sentence than the Plus / Trip pass one. */
  text?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  busy?: boolean;
  busyLabel?: string;
  error?: ReactNode;
  onContinue: () => void;
  onClose: () => void;
}

export function ConsentStep({ open, id, summary, note, text, checked, onChange, busy = false, busyLabel, error, onContinue, onClose }: Props) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // Esc, the focus kept inside and given back after, the page behind not scrolling.
  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    const before = document.activeElement as HTMLElement | null;
    el?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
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
      } else if (!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) {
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
      before?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="offer-sheet consent-sheet" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} tabIndex={-1} className="offer-card consent-card theme-night">
        <button type="button" className="offer-x" onClick={onClose} aria-label={t('common.close')}>
          <X size={20} aria-hidden="true" />
        </button>
        <h2 id={`${id}-title`} className="offer-title consent-title">{t('checkout.stepTitle')}</h2>
        {summary && <p className="consent-summary">{summary}</p>}
        {note && <p className="consent-note" role="status">{note}</p>}
        <CheckoutConsent id={id} checked={checked} onChange={onChange} text={text} />
        {/* No checkout without the express tick: the button is off, and the handler checks again. */}
        <button type="button" className="btn-primary offer-cta" disabled={busy || !checked} onClick={() => { if (checked && !busy) onContinue(); }}>
          {busy ? busyLabel ?? t('offer.opening') : t('checkout.continue')}
        </button>
        <p className="offer-small">{t('checkout.help', { email: OPERATOR.email })}</p>
        {error && <p className="offer-small" role="alert">{error}</p>}
        <button type="button" className="offer-no" onClick={onClose}>{t('paywall.notNow')}</button>
      </div>
    </div>
  );
}
