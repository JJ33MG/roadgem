import { useEffect, useRef } from 'react';
import { metaEventId, pixelEvent } from '@/lib/pixel';

/** The Stripe session id Stripe put in the return address (cs=…), for the event id shared with the server. */
export function checkoutSessionFromUrl(search: string = typeof window === 'undefined' ? '' : window.location.search): string | null {
  const cs = new URLSearchParams(search).get('cs');
  return cs && /^cs_[A-Za-z0-9_]{6,200}$/.test(cs) ? cs : null;
}

/**
 * Tells the Meta and TikTok Pixels about a payment (TikTok: CompletePayment) once, when the page opens after Stripe
 * (only with marketing consent). The event id is the one the server's Conversions API uses, so Meta counts it once.
 */
export function usePurchaseEvent(paid: boolean, valueEur: number) {
  const sent = useRef(false);
  useEffect(() => {
    if (!paid || sent.current) return;
    sent.current = true;
    const cs = checkoutSessionFromUrl();
    pixelEvent('Purchase', { value: valueEur, currency: 'EUR' }, cs ? metaEventId.purchase(cs) : undefined);
  }, [paid, valueEur]);
}

/** What each product costs, as shown on the pricing page. */
export const PRICE_EUR = { plusMonthly: 9, plusYearly: 35, tripPass: 4.99, giftPlusYear: 35, giftTripPass: 4.99, kidsBook: 3.99 } as const;
