import { useEffect, useRef } from 'react';
import { pixelEvent } from '@/lib/pixel';

/** Tells the Meta Pixel about a payment once, when the page opens after Stripe (only with marketing consent). */
export function usePurchaseEvent(paid: boolean, valueEur: number) {
  const sent = useRef(false);
  useEffect(() => {
    if (!paid || sent.current) return;
    sent.current = true;
    pixelEvent('Purchase', { value: valueEur, currency: 'EUR' });
  }, [paid, valueEur]);
}

/** What each product costs, as shown on the pricing page. */
export const PRICE_EUR = { plusMonthly: 9, plusYearly: 59, tripPass: 4.99, giftPlusYear: 59, giftTripPass: 4.99 } as const;
