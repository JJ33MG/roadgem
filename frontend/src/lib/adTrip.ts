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

/** The planner with the same route as a shown trip ("Plan your own version"), in planFromQuery's format. */
export function ownVersionLink(trip: { destination?: string; days?: number; stops?: { location?: string }[]; planner?: { vehicle?: string; rental?: string } }): string {
  const q = new URLSearchParams();
  const from = trip.stops?.[0]?.location?.trim();
  const to = (trip.stops && trip.stops.length > 1 ? trip.stops[trip.stops.length - 1]?.location : undefined)?.trim() || trip.destination?.trim();
  if (from) q.set('from', from.slice(0, 120));
  if (to) q.set('to', to.slice(0, 120));
  if (trip.days && Number.isInteger(trip.days) && trip.days >= 1 && trip.days <= 30) q.set('days', String(trip.days));
  const rental = trip.planner?.rental;
  const vehicle = rental === 'car' || rental === 'campervan' ? `rental_${rental}` : (VEHICLES as readonly string[]).includes(trip.planner?.vehicle ?? '') ? trip.planner!.vehicle! : 'car';
  q.set('vehicle', vehicle);
  return `/plan?${q}`;
}
