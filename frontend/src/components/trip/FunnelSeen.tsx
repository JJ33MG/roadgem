import { useEffect } from 'react';
import { trackFunnel, whenSeen, type FunnelProduct } from '@/lib/funnel';

/** Counts paywall_seen once when the element with `targetId` comes into view (24 Dec). Renders nothing. */
export function FunnelSeen({ targetId, product, k }: { targetId: string; product: FunnelProduct; k?: string }) {
  useEffect(() => whenSeen(document.getElementById(targetId), () => trackFunnel('paywall_seen', product, k)), [targetId, product, k]);
  return null;
}
