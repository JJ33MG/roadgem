import type { TripCosts } from '@/types';

const round = (n: number) => Math.round(n * 100) / 100;

/** One day's costs: the legs it drives (fromLeg up to toLeg) and, unless it is the last day, the night. */
export function dayCost(costs: TripCosts, fromLeg: number, toLeg: number, withNight: boolean, night?: number | null) {
  const legs = costs.legs.slice(fromLeg, Math.max(fromLeg, toLeg));
  const fuel = round(legs.reduce((n, l) => n + l.fuel, 0));
  const tolls = round(legs.reduce((n, l) => n + l.tolls, 0));
  const vignettes = legs.flatMap((l) => l.vignettes);
  // Each warning with its country (when the server sends it), so it can be shown in the traveller's language.
  const warnings = legs.flatMap((l) => l.warnings.map((text, i) => ({ text, country: l.warningCountries?.[i] })));
  // The stay the traveller picked for tonight, when it has a price; else the usual night.
  const overnight = withNight ? (night ?? costs.overnight) : 0;
  // Countries whose tolls are not in the estimate (Norway, Denmark): shown as their own row.
  const tollsNotIncluded = [...new Set(legs.flatMap((l) => l.tollsNotIncluded ?? []))];
  const total = round(fuel + tolls + vignettes.reduce((n, v) => n + v.price, 0) + overnight);
  return { fuel, tolls, tollsNotIncluded, vignettes, warnings, overnight, total };
}

/** The whole trip: every leg once and a night after every day but the last (a picked stay's price for its night). */
export function tripTotal(costs: TripCosts, days: number, picked: Record<number, number | null | undefined> = {}) {
  let nights = 0;
  for (let d = 1; d < days; d++) nights += picked[d] ?? costs.overnight;
  return round(costs.legs.reduce((n, l) => n + l.total, 0) + nights);
}

import { formatMoney } from '@/i18n/format';
/** Whole euros in the traveller's language: "€1,234" or "1.234 €". */
export const euros = (n: number) => formatMoney(Math.round(n), undefined, { whole: true });
