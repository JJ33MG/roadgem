// PlotFlight in Flanders and the Netherlands pays in euro (Jarne, 30 Dec: "dingen ook in euro … zonder dat ik alles weer in
// Stripe moet toevoegen"; approved: the same number, $99 and €99). Its payment links live in this Stripe account and stay the
// same: each price only gets a euro amount next to its dollar amount, and Stripe shows that to a buyer in the euro area.
import Stripe from 'stripe';

/** The public payment links with what each costs in US cents: a link that costs something else is left alone. */
export const PLOTFLIGHT_LINKS: Record<string, number> = {
  'https://buy.stripe.com/14A6oG98R4nL6K02Nxdwc00': 4900,
  'https://buy.stripe.com/3cI6oGcl36vT2tKafZdwc01': 7800,
  'https://buy.stripe.com/aFa28qbgZg6t1pG2Nxdwc02': 9900,
  'https://buy.stripe.com/fZu7sKcl37zX1pGewfdwc03': 12800,
  'https://buy.stripe.com/28EcN4fxf8E1ecsco7dwc04': 39000,
  'https://buy.stripe.com/8x228q98RdYl4BS73Ndwc05': 79000,
  'https://buy.stripe.com/7sYbJ04SBcUhb0g87Rdwc06': 14900,
  'https://buy.stripe.com/aFadR8fxf1bz1pGfAjdwc07': 14900,
};

type Page<T> = PromiseLike<{ data: T[] }>;
type Link = Pick<Stripe.PaymentLink, 'id' | 'url'>;
type Item = { quantity: number | null; price: Pick<Stripe.Price, 'id' | 'currency' | 'unit_amount' | 'tax_behavior' | 'currency_options'> | null };
export interface EuroApi {
  paymentLinks: { list: (p: Stripe.PaymentLinkListParams) => Page<Link>; listLineItems: (id: string, p: { limit: number; expand: string[] }) => Page<Item> };
  prices: { update: (id: string, p: Stripe.PriceUpdateParams) => PromiseLike<unknown> };
}

/** Adds the missing euro amounts, then reads every link again: `ok` holds only links whose euro total is really there. */
export async function addEuroPrices(api: EuroApi, links = PLOTFLIGHT_LINKS): Promise<{ ok: string[]; changed: number; skipped: string[] }> {
  const all = (await api.paymentLinks.list({ active: true, limit: 100 })).data;
  const ok: string[] = [], skipped: string[] = [];
  let changed = 0;
  const items = async (id: string) => (await api.paymentLinks.listLineItems(id, { limit: 20, expand: ['data.price.currency_options'] })).data;
  const total = (list: Item[], of: (p: NonNullable<Item['price']>) => number | null | undefined) =>
    list.reduce((sum, i) => sum + (i.price ? of(i.price) ?? NaN : NaN) * (i.quantity ?? 1), 0);
  for (const [url, cents] of Object.entries(links)) {
    const name = url.slice(-7), link = all.find((l) => l.url === url);
    if (!link) { skipped.push(`${name}: not in this account`); continue; }
    const before = await items(link.id);
    if (before.some((i) => i.price?.currency !== 'usd') || total(before, (p) => p.unit_amount) !== cents) { skipped.push(`${name}: other price than expected`); continue; }
    for (const { price } of before) {
      if (!price || price.currency_options?.eur) continue;
      const tax = price.tax_behavior && price.tax_behavior !== 'unspecified' ? { tax_behavior: price.tax_behavior } : {};
      await api.prices.update(price.id, { currency_options: { eur: { unit_amount: price.unit_amount!, ...tax } } });
      changed++;
    }
    const euro = total(await items(link.id), (p) => p.currency_options?.eur?.unit_amount);
    if (euro === cents) ok.push(name); else skipped.push(`${name}: euro total is ${euro}`);
  }
  return { ok, changed, skipped };
}
