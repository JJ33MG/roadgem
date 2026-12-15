import { useEffect, useRef } from 'react';
import { pixelEvent } from '@/lib/pixel';

/** Tells the Meta and TikTok Pixels about a payment (TikTok: CompletePayment) once, when the page opens after Stripe (only with marketing consent). */
export function usePurchaseEvent(paid: boolean, valueEur: number) {
  const sent = useRef(false);
  useEffect(() => {
    if (!paid || sent.current) return;
    sent.current = true;
    pixelEvent('Purchase', { value: valueEur, currency: 'EUR' });
  }, [paid, valueEur]);
}

/** What each product costs, as shown on the pricing page. */
export const PRICE_EUR = { plusMonthly: 9, plusYearly: 35, tripPass: 4.99, giftPlusYear: 35, giftTripPass: 4.99, kidsBook: 3.99 } as const;
