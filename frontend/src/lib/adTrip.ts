// The ad lands on the trip itself (24 Dec, marketing point 1, Jarne: "doe alles maar ja"). The Meta ads had a 6.4% CTR
// but ~1% of the visits became a trip: a phone visitor from Instagram still had to press plan and wait 15-60 s. Now each
// ad opens the ready trip of its own video at once, with a small banner "This is the trip from the video" and a
// button that opens the planner with the same route (planFromQuery). /go/<slug> is the short form of the same landing.
// The ads themselves (ai-workflow src/lib/roamgemAdsPlan.ts) link to /trips/<id>?from_ad=<slug> straight away: no
// redirect, and the page still works (without the banner) before this code is live.

/** The trip shown in each story video (productions/roamgem_reels/story1-5_*.py in the Brain), by ad name. */
export const AD_TRIPS: Record<string, string> = {
  'story-hallstatt': 'cmxig7imo002sa4agvsmeqnlz', // Munich → Hallstatt, 3 days
  'story-split': 'cmxxgbyzl0004jjh8e0vmgscx', // Zagreb → Split, 3 days
  'story-split-sorted': 'cmxxgbyzl0004jjh8e0vmgscx', // the same trip, the ad of 29 Dec ("One tap plans it")
  'story-braies': 'cmxz19dw0003xb39s6h7btl0g', // Innsbruck → Cortina d'Ampezzo, 2 days
  'story-dolomites': 'cmxz1n6hf00wyb39s6rgpbxe9', // Munich → Ortisei, 3 days
  'story-lagos': 'cmxz19fiz0072b39sa82qn7yb', // Lisbon → Lagos, 2 days
  'story-bohinj': 'cmy1gg794004b13pxick6drsm', // Ljubljana → Bohinj, 2 days
  'story-grindelwald': 'cmy1kahzb007ihjnd6259k4ei', // Zurich → Grindelwald, 3 days
  'story-gordes': 'cmy1kdhe10092hjndghlzryqx', // Lyon → Gordes, 3 days
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/;
const VEHICLES = ['car', 'ev', 'campervan', 'caravan'] as const;

/** Where /go/<slug> sends the visitor: the ad's trip with from_ad, every other parameter (utm_*, fbclid) kept. */
export function adLandingTarget(slug: string | undefined, search: string): string | null {
  const s = (slug ?? '').toLowerCase();
  const id = SLUG.test(s) ? AD_TRIPS[s] : undefined;
  if (!id) return null;
  const q = new URLSearchParams(search);
  q.set('from_ad', s);
  return `/trips/${id}?${q}`;
}

/** The ad a trip page was opened from (?from_ad=<slug>), or null. Any slug counts: the ads may name a new trip first. */
export function fromAdOf(search: string): string | null {
  const s = new URLSearchParams(search).get('from_ad')?.trim().toLowerCase() ?? '';
  return SLUG.test(s) ? s : null;
}

/** What the planner form of an ad's first screen carries besides the start (adLanding.ts has the same list). */
export const PLAN_KEYS = ['to', 'via', 'nights', 'days', 'vehicle', 'stay', 'km', 'start'];

const sameTown = (s?: string) => (s ?? '').split(',')[0].trim().toLowerCase();

/** The stops between a shown trip's start and end, with the nights slept at each (adLanding.ts has the same rule). Until
 *  31 Dec they were dropped: "Plan my trip to Split" lost Plitvice Lakes. Towns the planner itself put in only to keep a
 *  day short (overnightOnRoad) stay out: another start moves them. */
export function viaOf(trip: { stops?: { location?: string; overnightOnRoad?: boolean }[]; planner?: { overnights?: readonly string[] } | null }): { place: string; nights: number }[] {
  const nights = trip.planner?.overnights ?? [];
  return (trip.stops ?? []).slice(1, -1)
    .filter((s) => s.location?.trim() && !s.location.includes('|') && s.overnightOnRoad !== true)
    .slice(0, 8)
    .map((s) => ({ place: s.location!.trim().slice(0, 80), nights: nights.filter((n) => sameTown(n) === sameTown(s.location)).length }));
}

/** The planner with the same route as a shown trip ("Plan your own version"), in planFromQuery's format. */
export function ownVersionLink(trip: { destination?: string; days?: number; startDate?: string; stops?: { location?: string; overnightOnRoad?: boolean }[]; planner?: { vehicle?: string; rental?: string; stayTypes?: readonly string[]; kmPerDay?: number; overnights?: readonly string[] } }): string {
  const q = new URLSearchParams();
  const from = trip.stops?.[0]?.location?.trim();
  const to = (trip.stops && trip.stops.length > 1 ? trip.stops[trip.stops.length - 1]?.location : undefined)?.trim() || trip.destination?.trim();
  if (from) q.set('from', from.slice(0, 120));
  if (to) q.set('to', to.slice(0, 120));
  const via = viaOf(trip);
  if (via.length) {
    q.set('via', via.map((v) => v.place).join('|'));
    q.set('nights', via.map((v) => v.nights).join(','));
  }
  if (trip.days && Number.isInteger(trip.days) && trip.days >= 1 && trip.days <= 30) q.set('days', String(trip.days));
  const rental = trip.planner?.rental;
  const vehicle = rental === 'car' || rental === 'campervan' ? `rental_${rental}` : (VEHICLES as readonly string[]).includes(trip.planner?.vehicle ?? '') ? trip.planner!.vehicle! : 'car';
  q.set('vehicle', vehicle);
  if (trip.planner?.stayTypes?.length) q.set('stay', trip.planner.stayTypes.join(','));
  if (trip.planner?.kmPerDay) q.set('km', String(trip.planner.kmPerDay));
  if (trip.startDate) q.set('start', trip.startDate.slice(0, 10));
  return `/plan?${q}`;
}

/** What the opening shot of each video shows (26 Dec): the place name on the first screen's photo, as in the ad itself.
 *  The photos are frames of those same shots (public/ads, made by scripts/ad-photos.py). */
export const AD_PLACES: Record<string, string> = {
  'story-hallstatt': 'Hallstatt',
  'story-split': 'Split',
  'story-split-sorted': 'Split',
  'story-braies': 'Lago di Braies',
  'story-dolomites': 'Seceda, Dolomites',
  'story-lagos': 'Lagos, Portugal',
  'story-bohinj': 'Lake Bohinj',
  'story-grindelwald': 'Lake Brienz',
  'story-gordes': 'Abbaye de Sénanque, Gordes',
};

/** The ad whose photo opens this trip page: a known slug on its own trip, else null (the page keeps the small banner). */
export const adSceneOf = (search: string, tripId: string | undefined): string | null => {
  const s = fromAdOf(search);
  return s && tripId && AD_TRIPS[s] === tripId && AD_PLACES[s] ? s : null;
};

/** A page an ad opens: a trip with ?from_ad, or the short /go/<slug> on its way there. */
export const isAdLanding = (pathname: string, search: string): boolean =>
  /^\/go\/[^/]+$/.test(pathname) || (/^\/trips\/[^/]+$/.test(pathname) && fromAdOf(search) !== null);
