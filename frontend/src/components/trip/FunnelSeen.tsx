import { useEffect, useRef } from 'react';
import { trackFunnel, whenSeen, type FunnelProduct } from '@/lib/funnel';

/** Counts paywall_seen once when the element with `targetId` comes into view (24 Dec). Renders nothing. `onSeen` tells
 *  the page too (the discount popup waits for it). */
export function FunnelSeen({ targetId, product, k, onSeen }: { targetId: string; product: FunnelProduct; k?: string; onSeen?: () => void }) {
  const cb = useRef(onSeen);
  cb.current = onSeen;
  useEffect(() => whenSeen(document.getElementById(targetId), () => { trackFunnel('paywall_seen', product, k); cb.current?.(); }), [targetId, product, k]);
  return null;
}
