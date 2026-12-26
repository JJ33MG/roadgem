// The trip the server wrote into the page (26 Dec): exactly what GET /api/trips/:id answers an anonymous viewer, so the
// trip page does not wait for one more request. Used once: later visits to the page inside the app ask the server again.
import type { GeneratedTrip } from '@/types';

export const TRIP_DATA_ID = 'trip-data';

/** The embedded trip when it is this one, else null. */
export function embeddedTrip(tripId: string | undefined): GeneratedTrip | null {
  const el = typeof document === 'undefined' ? null : document.getElementById(TRIP_DATA_ID);
  if (!el?.textContent || !tripId) return null;
  try {
    const trip = JSON.parse(el.textContent) as GeneratedTrip;
    return trip?.tripId === tripId ? trip : null;
  } catch {
    return null;
  }
}

/** Forgets it, once the page took it over. */
export function dropEmbeddedTrip(): void {
  document.getElementById(TRIP_DATA_ID)?.remove();
}
