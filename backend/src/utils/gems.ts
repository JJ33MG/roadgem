/** The free plan shows three gems per trip; Plus shows every gem. */
export const FREE_GEMS = 3;

export function gemsFor<T>(gems: T[], isPremium: boolean): { hiddenGems: T[]; lockedGems: number } {
  if (isPremium) return { hiddenGems: gems, lockedGems: 0 };
  // Gems per day (since 26 Nov): the free plan shows the best gem of every day.
  if (gems.some((g) => typeof (g as { day?: unknown }).day === 'number')) {
    const seen = new Set<number>();
    // Gems the traveller added from the community are always shown.
    const free = gems.filter((g) => {
      if ((g as { added?: boolean }).added === true) return true;
      const d = (g as { day?: number }).day ?? 0;
      if (seen.has(d)) return false;
      seen.add(d);
      return true;
    });
    return { hiddenGems: free, lockedGems: gems.length - free.length };
  }
  if (gems.length <= FREE_GEMS) return { hiddenGems: gems, lockedGems: 0 };
  // Gems come in route order: give one at the start, one in the middle and one near the end.
  const picks = [0, Math.floor((gems.length - 1) / 2), gems.length - 1];
  return { hiddenGems: picks.map((i) => gems[i]), lockedGems: gems.length - FREE_GEMS };
}

/** Kinds a teaser may name; anything else (older or odd data) is "other", so no free text can slip through. */
const KINDS = new Set(['experience', 'food', 'nightlife', 'wellness', 'culture', 'nature', 'hike', 'viewpoint', 'historic', 'family']);

/** What a free viewer may know about a gem that is still locked: its kind, its day and its Google rating. */
export type LockedTeaser = { category: string; day?: number; rating?: number };

/**
 * One teaser per locked gem (31 Dec: the paywall sold only a number). Built field by field, never a copy of the gem: no
 * name, place id, address, coordinates, photo, review count or description leaves the server. In day order, best rated
 * first, so the order says nothing about where on the road a gem lies.
 */
export function lockedTeasers(gems: object[], isPremium: boolean): LockedTeaser[] {
  const open = new Set<object>(gemsFor(gems, isPremium).hiddenGems);
  return gems
    .filter((g) => !open.has(g))
    .map((g) => {
      const { category, day, rating } = g as { category?: unknown; day?: unknown; rating?: unknown };
      return {
        category: typeof category === 'string' && KINDS.has(category) ? category : 'other',
        ...(Number.isInteger(day) ? { day: day as number } : {}),
        ...(typeof rating === 'number' && rating > 0 && rating <= 5 ? { rating: Math.round(rating * 10) / 10 } : {}),
      };
    })
    .sort((a, b) => (a.day ?? 0) - (b.day ?? 0) || (b.rating ?? 0) - (a.rating ?? 0) || a.category.localeCompare(b.category));
}

/** The gems part of a trip answer: the open gems, how many are locked, and a teaser of each locked one. */
export const gemsView = <T extends object>(gems: T[], isPremium: boolean) => ({ ...gemsFor(gems, isPremium), lockedTeasers: lockedTeasers(gems, isPremium) });
