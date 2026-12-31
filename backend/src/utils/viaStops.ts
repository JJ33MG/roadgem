// The stops of the trip an ad showed, kept in the visitor's own version (31 Dec: "Plan my trip to Split" dropped Plitvice
// Lakes and slept in Pavlovac Vrebački: the planner was never told what the visitor had just seen, and its check on the
// daily distance then moved the night along the road).

export type ViaStop = { place: string; nights: number };

/** A place's name without its country, for comparing. */
export const town = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(',')[0].trim();
/** "Plitvice Lakes" is "Plitvice Lakes National Park" too. */
const same = (a: string, b: string) => {
  const [x, y] = [town(a), town(b)];
  return x !== '' && y !== '' && (x === y || `${x} `.startsWith(`${y} `) || `${y} `.startsWith(`${x} `));
};

/** The prompt's line about these stops ('' without any); `missed` names what an earlier answer left out. */
export function viaLine(via: ViaStop[] | undefined, missed: string[] = []): string {
  if (!via?.length) return '';
  const list = via.map((v) => `"${v.place}"${v.nights ? ` (sleep there ${v.nights} night${v.nights > 1 ? 's' : ''})` : ' (a stop on the way, no night)'}`).join(', then ');
  return (
    `STOPS THE TRAVELLER CHOSE: the route goes through ${list}. Put each in "stops" under exactly this name, in this order, and its nights in "overnights"; ` +
    'the remaining nights are on the way there or at the destination. This rule goes before the daily distance. ' +
    'Only a stop that lies far off the way from this start to the destination may be left out; name it in an extra field "leftOut": [string].' +
    (missed.length ? ` An earlier plan forgot ${missed.join(', ')}: include it.` : '')
  );
}

type Plan = { stops: { location: string }[]; overnights: string[]; leftOut?: string[] };

/** The chosen stops a plan forgot: neither a stop (with its night) nor named as far off the way. */
export function missedStops(plan: Plan, via: ViaStop[] | undefined): string[] {
  return (via ?? [])
    .filter((v) => !(plan.leftOut ?? []).some((l) => same(l, v.place)))
    .filter((v) => !plan.stops.some((s) => same(s.location, v.place)) || (v.nights > 0 && !plan.overnights.some((n) => same(n, v.place))))
    .map((v) => v.place);
}

/** A shown trip's day may drive this much over the daily distance before its nights move (Plitvice → Split: 262 km at 200). */
const SHOWN_DAY = 1.5;

/** The nights the daily-distance check leaves where they are, one flag per night: all of them while every day (`dayKm`)
 *  stays within reach, as in the trip that was shown; on a much longer way (another start) only the nights the traveller
 *  chose. Undefined without chosen stops: the check then works as always. */
export function fixedNights(overnights: string[], via: ViaStop[] | undefined, dayKm: number[], kmPerDay: number): boolean[] | undefined {
  if (!via?.length) return undefined;
  const asShown = dayKm.every((km) => km <= kmPerDay * SHOWN_DAY);
  return overnights.map((n) => asShown || via.some((v) => v.nights > 0 && same(n, v.place)));
}
