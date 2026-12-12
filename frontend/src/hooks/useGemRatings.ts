import { useCallback, useEffect, useState } from 'react';
import { getGemRatings, type GemRatings, type MyRating } from '@/lib/ratings';

/**
 * What travellers say about the trip's gems, and whether this traveller may rate each one now (12 Dec).
 * Asked once per trip; `reload` after a check-in (the gem may become rateable) or a rating (the totals change).
 */
export function useGemRatings(placeIds: string[], tripId?: string) {
  const [ratings, setRatings] = useState<Record<string, GemRatings>>({});
  const [tick, setTick] = useState(0);
  const key = placeIds.join(',');

  useEffect(() => {
    if (!key) return;
    let live = true;
    getGemRatings(key.split(','), tripId)
      .then((r) => { if (live) setRatings(r ?? {}); })
      // Ratings are extra: the trip shows the same without them.
      .catch(() => undefined);
    return () => { live = false; };
  }, [key, tripId, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const saved = useCallback((placeId: string, mine: MyRating | null) => {
    setRatings((r) => (r[placeId] ? { ...r, [placeId]: { ...r[placeId], mine } } : r));
    setTick((n) => n + 1);
  }, []);
  return { ratings, reload, saved };
}
