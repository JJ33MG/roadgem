// The drive cost calculator (/costs/calculator, 31 Dec): a route of ours, or your own km per country, with your vehicle
// and consumption. The same engine and price tables as the cost pages and the planner; no outside API is called, so a
// visit costs nothing. The server's page (ssrBody.ts) and the app (CalculatorPage.tsx) both read calcView.
import { TABLES } from '../costs/tables';
import type { LegInput, Vehicle } from '../costs/costs';
import { COST_COUNTRIES, countryName, placeName, planName, type CostLang } from './costPages';
import { CALC_TEXT } from './calculatorText';
import { COST_ROUTES, findCostRoute, sumCosts } from './roadTrips';

const VEHICLES: Vehicle[] = ['car', 'ev', 'campervan', 'caravan'];
/** The countries the tables know a price or a rule for; elsewhere we would show €0 for tolls we do not know. */
export const CALC_COUNTRIES: string[] = [...new Set([
  ...Object.keys(TABLES.fuel), ...Object.keys(TABLES.tollPerKm), ...Object.keys(TABLES.tollsNotIncluded), ...Object.keys(TABLES.vignetteNotIncluded),
])].filter((c) => c !== 'default');
/** What the page shows before anything is filled in: a vignette and tolls on one route. */
const EXAMPLE = 'cologne-to-florence';
export const MAX_ROWS = 8;

export interface CalcInput {
  /** A cost route's slug; null for your own km. */
  route: string | null;
  rows: { code: string; km: number }[];
  vehicle: Vehicle;
  /** Your own use per 100 km (litres or kWh); null for the tables' average. */
  use: number | null;
  back: boolean;
}

const many = (x: unknown): string[] => (Array.isArray(x) ? x : [x]).map((v) => (typeof v === 'string' ? v : ''));
const between = (s: string, min: number, max: number) => { const n = Number(s.replace(',', '.')); return s.trim() && n >= min && n <= max ? n : null; };

/** The form's fields from an address: route, country and km (repeated), vehicle, use, back. */
export function parseCalc(q: Record<string, unknown>): CalcInput {
  const kms = many(q.km);
  const rows = many(q.country).slice(0, MAX_ROWS).flatMap((code, i) => {
    const km = between(kms[i] ?? '', 1, 5000);
    return km && CALC_COUNTRIES.includes(code) ? [{ code, km: Math.round(km) }] : [];
  });
  const [asked] = many(q.route);
  const own = rows.length > 0 || asked === 'own';
  const [v] = many(q.vehicle);
  return {
    route: own ? null : findCostRoute(asked)?.slug ?? EXAMPLE,
    rows,
    vehicle: VEHICLES.find((x) => x === v) ?? 'car',
    use: between(many(q.use)[0], 1, 60),
    back: many(q.back)[0] === '1',
  };
}

export function calcView(input: CalcInput, lang: CostLang) {
  const r = input.route ? findCostRoute(input.route) : undefined;
  const leg: LegInput | null = r ? r.leg : input.rows.length
    ? { km: input.rows.reduce((n, x) => n + x.km, 0), hours: 0, countries: input.rows }
    : null;
  const legs = leg ? [leg, ...(input.back ? [{ ...leg, countries: [...leg.countries].reverse() }] : [])] : [];
  const page = new Map(COST_COUNTRIES.map((c) => [c.code, c.slug]));
  return {
    input,
    result: leg ? { km: leg.km * legs.length, costs: sumCosts(input.vehicle, legs, input.use ?? undefined) } : null,
    extraTolls: r?.extraTolls ?? [],
    plan: r ? { from: planName(r.from), to: planName(r.town ?? r.to), vehicle: input.vehicle } : null,
    routes: COST_ROUTES.map((x) => ({ slug: x.slug, from: placeName(x.from, lang), to: placeName(x.to, lang) })),
    countries: CALC_COUNTRIES.map((code) => ({
      code,
      name: countryName(code, lang),
      slug: page.get(code) ?? null,
      /** null: the tables have no price of its own; the European average is used. */
      petrol: TABLES.fuel[code]?.petrol ?? null,
      diesel: TABLES.fuel[code]?.diesel ?? null,
      toll100: Math.round((TABLES.tollPerKm[code] ?? 0) * 10000) / 100,
      tollKnown: !TABLES.tollsNotIncluded[code],
      vignette: TABLES.vignettes[code]?.price ?? null,
      vignetteKnown: !TABLES.vignetteNotIncluded[code],
    })).sort((a, b) => a.name.localeCompare(b.name, lang)),
    use: TABLES.use,
    tollFactor: TABLES.tollFactor.campervan,
    /** The worked fuel example in the explanation: 500 km in Germany with an average petrol car. */
    example: { use: TABLES.use.car, price: TABLES.fuel.DE.petrol, total: Math.round(500 * TABLES.use.car * TABLES.fuel.DE.petrol) / 100 },
    updated: TABLES.updated,
    text: CALC_TEXT[lang],
  };
}
