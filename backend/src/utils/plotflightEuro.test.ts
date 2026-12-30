import { describe, expect, it } from 'vitest';
import { addEuroPrices, type EuroApi, PLOTFLIGHT_LINKS } from './plotflightEuro';

const A = 'https://buy.stripe.com/aaaaaaa', B = 'https://buy.stripe.com/bbbbbbb';
type P = { id: string; currency: string; unit_amount: number; tax_behavior: string; currency_options?: Record<string, { unit_amount: number; tax_behavior?: string }> };
const price = (id: string, unit_amount: number, o: Partial<P> = {}): P => ({ id, currency: 'usd', unit_amount, tax_behavior: 'exclusive', currency_options: { usd: { unit_amount } }, ...o });
function fake(byUrl: Record<string, P[]>, works = true) {
  const updates: [string, unknown][] = [];
  const api = {
    paymentLinks: {
      list: async () => ({ data: Object.keys(byUrl).map((url) => ({ id: url, url })) }),
      listLineItems: async (id: string) => ({ data: byUrl[id]!.map((p) => ({ quantity: 1, price: p })) }),
    },
    prices: { update: async (id: string, p: { currency_options: P['currency_options'] }) => { updates.push([id, p]); const x = Object.values(byUrl).flat().find((y) => y.id === id)!; if (works) x.currency_options = { ...x.currency_options, ...p.currency_options }; } },
  } as unknown as EuroApi;
  return { api, updates };
}

describe('euro amounts on the PlotFlight payment links', () => {
  it('adds the same number in euro, keeps the tax behaviour, and does nothing the second time', async () => {
    const { api, updates } = fake({ [A]: [price('p1', 9900), price('p2', 2900, { tax_behavior: 'unspecified' })] });
    expect(await addEuroPrices(api, { [A]: 12800 })).toEqual({ ok: ['aaaaaaa'], changed: 2, skipped: [] });
    expect(updates).toEqual([['p1', { currency_options: { eur: { unit_amount: 9900, tax_behavior: 'exclusive' } } }], ['p2', { currency_options: { eur: { unit_amount: 2900 } } }]]);
    expect(await addEuroPrices(api, { [A]: 12800 })).toEqual({ ok: ['aaaaaaa'], changed: 0, skipped: [] });
  });
  it('leaves another price, another currency and a missing link alone', async () => {
    const { api, updates } = fake({ [A]: [price('p1', 5000)], [B]: [price('p2', 9900, { currency: 'eur' })] });
    const r = await addEuroPrices(api, { [A]: 9900, [B]: 9900, 'https://buy.stripe.com/ccccccc': 100 });
    expect(r).toMatchObject({ ok: [], changed: 0 }); expect(r.skipped).toHaveLength(3); expect(updates).toEqual([]);
  });
  it('is only ok when Stripe really kept the euro amount', async () => {
    const r = await addEuroPrices(fake({ [A]: [price('p1', 9900)] }, false).api, { [A]: 9900 });
    expect(r.ok).toEqual([]); expect(r.skipped[0]).toContain('euro total');
  });
  it('knows all eight links', () => expect(Object.keys(PLOTFLIGHT_LINKS)).toHaveLength(8));
});
