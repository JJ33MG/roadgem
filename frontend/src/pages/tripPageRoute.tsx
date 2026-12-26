import { lazy, type ComponentType } from 'react';

const load = () => import('@/pages/TripResultsPage').then((m) => m.TripResultsPage);
const LazyTripPage = lazy(() => load().then((m) => ({ default: m })));
let Loaded: ComponentType | null = null;

/** Fetches the trip page before the app starts, when the server already painted its first screen (26 Dec): the first
 *  render is then the page itself, never a spinner in between. A failed download leaves it to the lazy route. */
export async function preloadTripPage(): Promise<void> {
  Loaded = await load().catch(() => null);
}

export function TripPageRoute() {
  return Loaded ? <Loaded /> : <LazyTripPage />;
}
