// Who may download the Onderweg-boekje of a trip: RoamGem Plus members (a perk), and anyone who opens a trip for which
// the book was bought (like the Trip pass, the purchase belongs to the trip, not to an account).
import { hasPlus } from '../utils/billing';

export { KIDS_BOOK_CENTS } from '../utils/billing';

type Viewer = Parameters<typeof hasPlus>[0];

export function bookUnlocked(planner: Record<string, unknown> | null | undefined, viewer: Viewer): boolean {
  return planner?.kidsBook === true || hasPlus(viewer);
}

/** The children's first names as typed: at most four, letters only, 20 characters each. They go into the PDF and
 * nowhere else (never stored). */
export function cleanNames(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,&]/) : [];
  return list
    .map((n) => (typeof n === 'string' ? n.replace(/[^\p{L}\p{M}' -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20) : ''))
    .filter(Boolean)
    .slice(0, 4);
}
