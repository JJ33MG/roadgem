import { describe, expect, it } from 'vitest';
import { readPayments } from './payments';
import { applyStripeEvent } from './billing';

const now = new Date('2026-12-29T18:00:00Z');
const s = (id: string, o: object = {}) => ({ id, created: now.getTime() / 1000 - 600, livemode: true, payment_status: 'paid', amount_total: 499, currency: 'eur', metadata: {}, client_reference_id: null, payment_intent: { latest_charge: { amount_refunded: 0 } }, customer_details: { email: 'buyer@mail.test', name: 'Buyer Name' }, ...o });
const db = {
  purchase: { findMany: async () => [{ stripeSessionId: 'pass', mailedAt: now }, { stripeSessionId: 'plus', mailedAt: null }] },
  user: { findUnique: async ({ where }: { where: { id: string } }) => (where.id === 'team' ? { email: 'x@roamgem.com', isTeam: true, subscriptionTier: 'premium' } : { email: 'b@mail.example', isTeam: false, subscriptionTier: 'premium' }) },
  trip: { findUnique: async ({ where }: { where: { id: string } }) => ({ planner: where.id === 't1' ? '{"pass":true}' : '{}' }) },
  gift: { findUnique: async () => ({ paidAt: null }) },
};
const api = (data: object[], links: () => Promise<unknown> = async () => ({ data: [{ url: 'https://buy.stripe.com/a' }] })) => ({ checkout: { sessions: { list: async () => ({ data }) } }, paymentLinks: { list: links } });
const read = (data: object[], links?: () => Promise<unknown>) => readPayments(db as never, now, api(data, links) as never);

describe('payments for the Brain', () => {
  it('says per payment what was stored, granted and mailed, without any personal data', async () => {
    const r = await read([
      s('pass', { metadata: { type: 'trip_pass', tripId: 't1' } }),
      s('lost', { metadata: { type: 'trip_pass', tripId: 't2' } }),
      s('plus', { metadata: { type: 'plus', userId: 'u1' }, amount_total: 900, payment_intent: null }),
      s('own', { metadata: { type: 'plus', userId: 'team' } }),
      s('unpaid', { payment_status: 'unpaid' }),
    ]);
    expect(r.payments.map((p) => [p.id, p.recorded, p.granted, Boolean(p.mailedAt), p.internal])).toEqual([
      ['pass', true, true, true, false], ['lost', false, false, false, false], ['plus', true, true, false, false], ['own', false, true, false, true],
    ]);
    expect(JSON.stringify(r)).not.toMatch(/buyer|Buyer|mail\.test/);
  });
  it('passes on another product by its order id, and survives a key that may not read payment links', async () => {
    const r = await read([s('plot', { client_reference_id: 'pf_abc1', amount_total: 9900, currency: 'usd' })], async () => { throw new Error('restricted'); });
    expect(r).toMatchObject({ links: null, payments: [{ kind: null, ref: 'pf_abc1', currency: 'USD', granted: null }] });
  });
  it('never stores a subscription of another product as RoamGem Plus', async () => {
    const made: unknown[] = [];
    const event = { type: 'checkout.session.completed', data: { object: { ...s('agency'), mode: 'subscription', client_reference_id: 'pf_x' } } };
    await applyStripeEvent({ purchase: { create: async (a: unknown) => made.push(a) } } as never, event as never, now);
    expect(made).toEqual([]);
  });
});
