import { describe, expect, it, vi } from 'vitest';
import { applyStripeEvent, checkoutParams, hasPlus, tripUnlocked, withAttribution } from './billing';

const now = new Date('2026-12-01T12:00:00Z');

describe('who has Plus', () => {
  it('has Plus while the paid period runs, and a few days of grace for a late renewal', () => {
    expect(hasPlus({ subscriptionTier: 'premium', subscriptionExpires: new Date('2026-12-10') }, now)).toBe(true);
    expect(hasPlus({ subscriptionTier: 'premium', subscriptionExpires: new Date('2026-11-29') }, now)).toBe(true);
    expect(hasPlus({ subscriptionTier: 'premium', subscriptionExpires: new Date('2026-11-20') }, now)).toBe(false);
    expect(hasPlus({ subscriptionTier: 'free', subscriptionExpires: null }, now)).toBe(false);
    expect(hasPlus(null, now)).toBe(false);
  });

  it('counts bonus days (from invites) after the paid period', () => {
    expect(hasPlus({ subscriptionTier: 'premium', subscriptionExpires: new Date('2026-11-20'), plusBonusDays: 14 }, now)).toBe(true);
    expect(hasPlus({ subscriptionTier: 'premium', subscriptionExpires: new Date('2026-11-01'), plusBonusDays: 7 }, now)).toBe(false);
  });

  it('a trip with a Trip pass is unlocked for everyone who opens it', () => {
    expect(tripUnlocked({ pass: true })).toBe(true);
    expect(tripUnlocked({})).toBe(false);
  });
});

describe('checkout', () => {
  const base = { frontendUrl: 'https://routify.test', email: 'a@b.c', userId: 'u1' };
  it('Plus monthly or yearly is a subscription on its own Stripe price', () => {
    const m = checkoutParams({ kind: 'plus', plan: 'monthly', ...base }, { monthly: 'price_m', yearly: 'price_y' });
    expect(m).toMatchObject({ mode: 'subscription', line_items: [{ price: 'price_m', quantity: 1 }], metadata: { userId: 'u1', type: 'plus' } });
    const y = checkoutParams({ kind: 'plus', plan: 'yearly', ...base }, { monthly: 'price_m', yearly: 'price_y' });
    expect(y.line_items![0]).toEqual({ price: 'price_y', quantity: 1 });
  });

  it('a Trip pass is a one-off €4.99 payment for one trip, returning to that trip', () => {
    const p = checkoutParams({ kind: 'pass', tripId: 't1', frontendUrl: 'https://routify.test' }, { monthly: 'price_m' });
    expect(p).toMatchObject({ mode: 'payment', metadata: { type: 'trip_pass', tripId: 't1' }, success_url: 'https://routify.test/trips/t1?pass=ok' });
    expect(p.line_items![0]!.price_data).toMatchObject({ currency: 'eur', unit_amount: 499 });
  });

  it('the activity book for the kids is a one-off €3.99 payment for one trip, back to its book', () => {
    const b = checkoutParams({ kind: 'kids_book', tripId: 't1', frontendUrl: 'https://routify.test', lang: 'nl', waiverAt: '2026-12-15T10:00:00Z' }, {});
    expect(b).toMatchObject({ mode: 'payment', locale: 'nl', metadata: { type: 'kids_book', tripId: 't1', withdrawalWaiver: '2026-12-15T10:00:00Z' }, success_url: 'https://routify.test/trips/t1?book=ok#kids-book', cancel_url: 'https://routify.test/trips/t1' });
    expect(b.line_items![0]!.price_data).toMatchObject({ currency: 'eur', unit_amount: 399, tax_behavior: 'inclusive' });
  });

  it('opens the payment page in the traveller\'s language', () => {
    expect(checkoutParams({ kind: 'plus', plan: 'monthly', ...base, lang: 'fr' }, { monthly: 'price_m' }).locale).toBe('fr');
    expect(checkoutParams({ kind: 'pass', tripId: 't1', frontendUrl: 'https://routify.test', lang: 'de' }, {}).locale).toBe('de');
    expect(checkoutParams({ kind: 'pass', tripId: 't1', frontendUrl: 'https://routify.test' }, {}).locale).toBe('en');
  });
});

describe('Stripe events', () => {
  function db() {
    return {
      user: { update: vi.fn(async (_a: any) => ({})), updateMany: vi.fn(async () => ({ count: 1 })), findUnique: vi.fn(async (_a: any) => ({ id: 'u1', plusBonusDays: 0, stripeSubscriptionId: 'sub_9' })) },
      trip: {
        findUnique: vi.fn(async () => ({ id: 't1', planner: JSON.stringify({ vehicle: 'car' }) })),
        update: vi.fn(async (_a: any) => ({})),
      },
      gift: { updateMany: vi.fn(async (_a: any) => ({ count: 1 })), findUnique: vi.fn(async (_a: any) => ({ id: 'g1', code: 'AB12-CD34' })) },
    };
  }
  it('a paid gift voucher becomes usable (and only that)', async () => {
    const d = db();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'payment', metadata: { type: 'gift', giftId: 'g1' } } } } as never, now);
    expect(d.gift.updateMany.mock.calls[0][0]).toEqual({ where: { id: 'g1', paidAt: null }, data: { paidAt: now } });
    expect(d.user.update).not.toHaveBeenCalled();
    expect(d.trip.update).not.toHaveBeenCalled();
  });
  it('a paid Trip pass unlocks its trip', async () => {
    const d = db();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'payment', metadata: { type: 'trip_pass', tripId: 't1' } } } } as never, now);
    expect(JSON.parse(d.trip.update.mock.calls[0][0].data.planner)).toEqual({ vehicle: 'car', pass: true });
  });

  it('a paid activity book opens the book of its trip (and nothing else)', async () => {
    const d = db();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'payment', metadata: { type: 'kids_book', tripId: 't1', userId: 'u1' } } } } as never, now);
    expect(JSON.parse(d.trip.update.mock.calls[0][0].data.planner)).toEqual({ vehicle: 'car', kidsBook: true });
    expect(d.trip.update.mock.calls[0][0].data.userId).toBeUndefined();
    expect(d.user.update).not.toHaveBeenCalled();
  });

  it('a Trip pass bought by a logged-in traveller keeps a trip that was not saved in their account', async () => {
    const d = db();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'payment', metadata: { type: 'trip_pass', tripId: 't1', userId: 'u1' } } } } as never, now);
    expect(d.trip.update.mock.calls[0][0].data.userId).toBe('u1');
  });
  it('a Trip pass never moves a trip that already belongs to someone', async () => {
    const d = db();
    d.trip.findUnique.mockResolvedValueOnce({ id: 't1', planner: '{}', userId: 'owner' } as never);
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'payment', metadata: { type: 'trip_pass', tripId: 't1', userId: 'u1' } } } } as never, now);
    expect(d.trip.update.mock.calls[0][0].data.userId).toBeUndefined();
  });

  it('a Plus payment sets Plus until the end of the paid period; a cancelled subscription ends it', async () => {
    const d = db();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'subscription', metadata: { type: 'plus', userId: 'u1' } } } } as never, now);
    expect(d.user.update.mock.calls[0][0]).toMatchObject({ where: { id: 'u1' }, data: { subscriptionTier: 'premium' } });
    await applyStripeEvent(d as never, { type: 'customer.subscription.deleted', data: { object: { metadata: { userId: 'u1' } } } } as never, now);
    expect(d.user.update.mock.calls[1][0]).toMatchObject({ where: { id: 'u1' }, data: { subscriptionTier: 'free', subscriptionExpires: null } });
  });

  it('remembers the Stripe subscription, and a member with bonus days keeps Plus for them after cancelling', async () => {
    const d = db();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'subscription', subscription: 'sub_9', metadata: { type: 'plus', userId: 'u1' } } } } as never, now);
    expect(d.user.update.mock.calls[0][0].data.stripeSubscriptionId).toBe('sub_9');
    d.user.findUnique = vi.fn(async () => ({ id: 'u1', plusBonusDays: 7, stripeSubscriptionId: 'sub_9' })) as never;
    await applyStripeEvent(d as never, { type: 'customer.subscription.deleted', data: { object: { metadata: { userId: 'u1' } } } } as never, now);
    expect(d.user.update.mock.calls[1][0].data).toMatchObject({ subscriptionTier: 'premium', plusBonusDays: 0, stripeSubscriptionId: null });
    expect(d.user.update.mock.calls[1][0].data.subscriptionExpires.toISOString()).toBe('2026-12-08T12:00:00.000Z');
  });

  it('grants nothing while a checkout is still unpaid (a delayed payment method), and grants once it is paid (launch review, 15 Dec)', async () => {
    const d = db();
    const pass = { mode: 'payment', metadata: { type: 'trip_pass', tripId: 't1' } };
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { ...pass, payment_status: 'unpaid' } } } as never, now);
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { mode: 'subscription', payment_status: 'unpaid', metadata: { type: 'plus', userId: 'u1' } } } } as never, now);
    expect(d.trip.update).not.toHaveBeenCalled();
    expect(d.user.update).not.toHaveBeenCalled();
    await applyStripeEvent(d as never, { type: 'checkout.session.async_payment_succeeded', data: { object: { ...pass, payment_status: 'paid' } } } as never, now);
    expect(JSON.parse(d.trip.update.mock.calls[0][0].data.planner)).toEqual({ vehicle: 'car', pass: true });
  });

  it('a checkout that needs no payment (a full discount) still grants', async () => {
    const d = db();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { mode: 'subscription', payment_status: 'no_payment_required', metadata: { type: 'plus', userId: 'u1' } } } } as never, now);
    expect(d.user.update.mock.calls[0][0]).toMatchObject({ where: { id: 'u1' }, data: { subscriptionTier: 'premium' } });
  });

  it('a retried cancellation does not wipe the invite bonus days a second time', async () => {
    const d = db();
    d.user.findUnique = vi.fn(async () => ({ id: 'u1', plusBonusDays: 0, stripeSubscriptionId: null, subscriptionTier: 'premium' })) as never;
    await applyStripeEvent(d as never, { type: 'customer.subscription.deleted', data: { object: { metadata: { userId: 'u1' } } } } as never, now);
    expect(d.user.update).not.toHaveBeenCalled();
  });

  it('the end of an OLD subscription never ends the new one the user took out since', async () => {
    const d = db();
    d.user.findUnique = vi.fn(async () => ({ id: 'u1', plusBonusDays: 0, stripeSubscriptionId: 'sub_new', subscriptionTier: 'premium' })) as never;
    await applyStripeEvent(d as never, { type: 'customer.subscription.deleted', data: { object: { id: 'sub_old', metadata: { userId: 'u1' } } } } as never, now);
    expect(d.user.update).not.toHaveBeenCalled();
  });

  it('a renewal moves the end of the period to what Stripe says', async () => {
    const d = db();
    const end = Math.floor(new Date('2027-01-01T12:00:00Z').getTime() / 1000);
    await applyStripeEvent(d as never, { type: 'invoice.payment_succeeded', data: { object: { lines: { data: [{ period: { end } }] }, subscription_details: { metadata: { userId: 'u1' } } } } } as never, now);
    expect(d.user.update.mock.calls[0][0].data.subscriptionExpires.toISOString()).toBe('2027-01-01T12:00:00.000Z');
  });
});

describe('hasPlus on the preview: everyone has Plus there (Jarne, 26 Nov: the preview shows everything)', () => {
  it('opens Plus for every visitor, also without an account, only when PREVIEW_PLUS_FOR_ALL is true', () => {
    process.env.PREVIEW_PLUS_FOR_ALL = 'true';
    expect(hasPlus(null)).toBe(true);
    expect(hasPlus({ subscriptionTier: 'free', subscriptionExpires: null })).toBe(true);
    process.env.PREVIEW_PLUS_FOR_ALL = 'false';
    expect(hasPlus(null)).toBe(false);
    delete process.env.PREVIEW_PLUS_FOR_ALL;
    expect(hasPlus({ subscriptionTier: 'free', subscriptionExpires: null })).toBe(false);
  });
});

import { planPricesFrom } from './billing';

describe('planPricesFrom: Plus prices found from Stripe products (27 Nov: product IDs are easier to find)', () => {
  it('picks the monthly and the yearly price by their interval, whichever product holds them', () => {
    const prices = [
      { id: 'price_y', active: true, recurring: { interval: 'year' } },
      { id: 'price_old', active: false, recurring: { interval: 'month' } },
      { id: 'price_m', active: true, recurring: { interval: 'month' } },
    ];
    expect(planPricesFrom(prices as never)).toEqual({ monthly: 'price_m', yearly: 'price_y' });
    expect(planPricesFrom([])).toEqual({ monthly: undefined, yearly: undefined });
  });
});

describe('checkoutParams: the Trip pass carries a tax code (Stripe Managed Payments needs one, 27 Nov)', () => {
  it('sells the pass as SaaS for private customers, VAT included', () => {
    const p = checkoutParams({ kind: 'pass', tripId: 't1', frontendUrl: 'https://x' }, {});
    const pd = p.line_items![0].price_data!;
    expect(pd.product_data!.tax_code).toBe('txcd_10103000');
    expect(pd.tax_behavior).toBe('inclusive');
  });
});

describe('applyStripeEvent: invoices in Stripe\'s newer format (27 Nov: the webhook sends version 2026-11-18)', () => {
  it('finds the user under parent.subscription_details and extends Plus to the period end', async () => {
    const update = vi.fn();
    const db = { user: { update, findUnique: vi.fn() }, trip: { findUnique: vi.fn(), update: vi.fn() } } as never;
    const event = {
      type: 'invoice.payment_succeeded',
      data: { object: { parent: { subscription_details: { metadata: { userId: 'u1' } } }, lines: { data: [{ period: { end: 1800000000 } }] } } },
    } as never;
    await applyStripeEvent(db, event);
    expect(update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { subscriptionTier: 'premium', subscriptionExpires: new Date(1800000000 * 1000) } });
  });
});

import { PLUS_PRICES, plusPriceParams, yearlyOutdated } from './billing';

describe('plusPriceParams: Routify makes its own Plus prices in a fresh Stripe account (27 Nov)', () => {
  it('describes monthly €9 and yearly €35, EUR, VAT included, findable by lookup key', () => {
    const m = plusPriceParams('monthly', 'prod_1');
    expect(m).toMatchObject({ product: 'prod_1', currency: 'eur', unit_amount: 900, tax_behavior: 'inclusive', recurring: { interval: 'month' }, lookup_key: PLUS_PRICES.monthly });
    expect(plusPriceParams('yearly', 'prod_1')).toMatchObject({ unit_amount: 3500, recurring: { interval: 'year' }, lookup_key: PLUS_PRICES.yearly });
  });
});

describe('withdrawal waiver at checkout (30 Nov)', () => {
  it('records when the buyer asked for the immediate start, for Plus and the Trip pass', async () => {
    const { checkoutParams } = await import('./billing');
    const at = '2026-11-30T21:00:00.000Z';
    const plus = checkoutParams({ kind: 'plus', plan: 'monthly', frontendUrl: 'https://x', email: 'a@b.c', userId: 'u1', waiverAt: at }, { monthly: 'price_m' });
    expect(plus.metadata?.withdrawalWaiver).toBe(at);
    expect(plus.subscription_data?.metadata?.withdrawalWaiver).toBe(at);
    const pass = checkoutParams({ kind: 'pass', tripId: 't1', frontendUrl: 'https://x', waiverAt: at }, {});
    expect(pass.metadata?.withdrawalWaiver).toBe(at);
  });

  it('replaces a yearly price that still has the old amount (10 Dec: 59 to 35 euro)', () => {
    expect(yearlyOutdated({ unit_amount: 5900 })).toBe(true);
    expect(yearlyOutdated({ unit_amount: 3500 })).toBe(false);
    expect(yearlyOutdated(undefined)).toBe(false);
    expect(plusPriceParams('yearly', 'prod_1', true)).toMatchObject({ transfer_lookup_key: true });
  });
});

describe('applyStripeEvent: which grant earns a confirmation mail (launch review, 16 Dec)', () => {
  function db(planner: Record<string, unknown> = {}, user: Record<string, unknown> = { id: 'u1', stripeSubscriptionId: null }) {
    return {
      user: { update: vi.fn(async (_a: any) => ({})), findUnique: vi.fn(async (_a: any) => user) },
      trip: { findUnique: vi.fn(async () => ({ id: 't1', planner: JSON.stringify(planner), userId: null })), update: vi.fn(async (_a: any) => ({})) },
      gift: { updateMany: vi.fn(async (_a: any) => ({ count: 1 })), findUnique: vi.fn(async (_a: any) => ({ id: 'g1', code: 'AB12-CD34' })) },
    };
  }
  const ev = (o: Record<string, unknown>) => ({ type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'payment', locale: 'nl', customer_details: { email: 'Ann@Example.com' }, ...o } } }) as never;

  it('the first Trip pass grant returns the mail to send; a retried event returns none', async () => {
    expect(await applyStripeEvent(db() as never, ev({ metadata: { type: 'trip_pass', tripId: 't1' } }), now)).toEqual({ kind: 'trip_pass', email: 'ann@example.com', tripId: 't1', lang: 'nl' });
    expect(await applyStripeEvent(db({ pass: true }) as never, ev({ metadata: { type: 'trip_pass', tripId: 't1' } }), now)).toBeNull();
  });
  it('the activity book, once', async () => {
    expect(await applyStripeEvent(db() as never, ev({ metadata: { type: 'kids_book', tripId: 't1' } }), now)).toMatchObject({ kind: 'kids_book', tripId: 't1' });
    expect(await applyStripeEvent(db({ kidsBook: true }) as never, ev({ metadata: { type: 'kids_book', tripId: 't1' } }), now)).toBeNull();
  });
  it('a gift voucher carries its code, once', async () => {
    const d = db();
    expect(await applyStripeEvent(d as never, ev({ metadata: { type: 'gift', giftId: 'g1' } }), now)).toMatchObject({ kind: 'gift', giftCode: 'AB12-CD34' });
    d.gift.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await applyStripeEvent(d as never, ev({ metadata: { type: 'gift', giftId: 'g1' } }), now)).toBeNull();
  });
  it('Plus: only when this subscription is new for the user', async () => {
    const sub = { mode: 'subscription', subscription: 'sub_1', metadata: { type: 'plus', userId: 'u1' } };
    expect(await applyStripeEvent(db() as never, ev(sub), now)).toMatchObject({ kind: 'plus', email: 'ann@example.com' });
    expect(await applyStripeEvent(db({}, { id: 'u1', stripeSubscriptionId: 'sub_1' }) as never, ev(sub), now)).toBeNull();
  });
  it('no address, an unpaid checkout or an unknown locale: no mail, or English', async () => {
    expect(await applyStripeEvent(db() as never, ev({ customer_details: null, metadata: { type: 'trip_pass', tripId: 't1' } }), now)).toBeNull();
    expect(await applyStripeEvent(db() as never, ev({ payment_status: 'unpaid', metadata: { type: 'trip_pass', tripId: 't1' } }), now)).toBeNull();
    expect(await applyStripeEvent(db() as never, ev({ locale: 'auto', metadata: { type: 'trip_pass', tripId: 't1' } }), now)).toMatchObject({ lang: 'en' });
  });
});

describe('purchases per channel (17 Dec)', () => {
  const a = { first: { source: 'youtube', medium: 'shorts', campaign: 'launch', landing: '/' }, last: { source: 'google', medium: 'organic' } };
  const fakeDb = () => ({
    user: { findUnique: vi.fn(async (_a: any) => ({ id: 'u1', stripeSubscriptionId: null })), update: vi.fn(async (_a: any) => ({})) },
    trip: { findUnique: vi.fn(async (_a: any) => ({ id: 't1', userId: null, planner: '{}' })), update: vi.fn(async (_a: any) => ({})) },
    gift: { updateMany: vi.fn(async (_a: any) => ({ count: 1 })), findUnique: vi.fn(async (_a: any) => ({ id: 'g1', code: 'X' })) },
    purchase: { create: vi.fn(async (_a: any) => ({})) },
  });

  it('puts the source on the checkout metadata, keeping what was there', () => {
    const p = withAttribution(checkoutParams({ kind: 'pass', tripId: 't1', frontendUrl: 'https://roamgem.com' }, {}), a);
    expect(p.metadata).toMatchObject({ type: 'trip_pass', tripId: 't1', firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstLanding: '/', lastSource: 'google', lastMedium: 'organic' });
    const plain = checkoutParams({ kind: 'pass', tripId: 't1', frontendUrl: 'x' }, {});
    expect(withAttribution(plain, null)).toBe(plain);
  });

  it('records one Purchase with its kind, amount and source for a paid checkout', async () => {
    const d = fakeDb();
    const meta = { type: 'trip_pass', tripId: 't1', firstSource: 'youtube', firstMedium: 'shorts', lastSource: 'google' };
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { id: 'cs_1', amount_total: 499, payment_status: 'paid', mode: 'payment', metadata: meta } } } as never, now);
    expect(d.purchase.create.mock.calls[0][0]).toEqual({
      data: { stripeSessionId: 'cs_1', kind: 'trip_pass', amountCents: 499, userId: null, tripId: 't1', firstSource: 'youtube', firstMedium: 'shorts', lastSource: 'google' },
    });
  });

  it('counts Plus by its subscription mode, and nothing for an unpaid checkout', async () => {
    const d = fakeDb();
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { id: 'cs_2', amount_total: 900, payment_status: 'paid', mode: 'subscription', subscription: 'sub_1', metadata: { userId: 'u1', type: 'plus' } } } } as never, now);
    expect(d.purchase.create.mock.calls[0][0].data).toMatchObject({ kind: 'plus', userId: 'u1', amountCents: 900 });
    const u = fakeDb();
    await applyStripeEvent(u as never, { type: 'checkout.session.completed', data: { object: { id: 'cs_3', payment_status: 'unpaid', mode: 'payment', metadata: { type: 'trip_pass', tripId: 't1' } } } } as never, now);
    expect(u.purchase.create).not.toHaveBeenCalled();
  });

  it('still grants when the Purchase was already recorded (Stripe retries)', async () => {
    const d = fakeDb();
    d.purchase.create.mockRejectedValueOnce(new Error('Unique constraint failed'));
    await applyStripeEvent(d as never, { type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: 'paid', mode: 'payment', metadata: { type: 'trip_pass', tripId: 't1' } } } } as never, now);
    expect(d.trip.update).toHaveBeenCalled();
  });
});

describe('the funnel: checkout_done from the webhook (24 Dec)', () => {
  const fakeDb = () => ({
    user: { findUnique: vi.fn(async (_a: any) => ({ id: 'u1', stripeSubscriptionId: null })), update: vi.fn(async (_a: any) => ({})) },
    trip: { findUnique: vi.fn(async (_a: any) => ({ id: 't1', userId: null, planner: '{}' })), update: vi.fn(async (_a: any) => ({})) },
    gift: { updateMany: vi.fn(async (_a: any) => ({ count: 1 })), findUnique: vi.fn(async (_a: any) => ({ id: 'g1', code: 'X' })) },
    purchase: { create: vi.fn(async (_a: any) => ({})) },
    funnelEvent: { create: vi.fn(async (_a: any) => ({})) },
  });
  const paid = (id: string, metadata: Record<string, string>, mode = 'payment') =>
    ({ type: 'checkout.session.completed', data: { object: { id, amount_total: 499, payment_status: 'paid', mode, metadata } } }) as never;

  it('records one checkout_done with the product, the first touch and no id', async () => {
    const d = fakeDb();
    await applyStripeEvent(d as never, paid('cs_1', { type: 'trip_pass', tripId: 't1', userId: 'u1', firstSource: 'instagram', firstMedium: 'paid', firstCampaign: 'roamgem-test-jan' }), now);
    expect(d.funnelEvent.create.mock.calls[0][0]).toEqual({
      data: { step: 'checkout_done', product: 'trip_pass', signedIn: true, source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan', internal: false },
    });
  });

  it('marks our own checkout (rgInternal) and counts a retried event only once', async () => {
    const d = fakeDb();
    await applyStripeEvent(d as never, paid('cs_2', { type: 'kids_book', tripId: 't1', rgInternal: '1' }), now);
    expect(d.funnelEvent.create.mock.calls[0][0].data).toMatchObject({ step: 'checkout_done', product: 'kids_book', signedIn: false, internal: true });
    d.purchase.create.mockRejectedValueOnce(new Error('Unique constraint failed'));
    await applyStripeEvent(d as never, paid('cs_2', { type: 'kids_book', tripId: 't1', rgInternal: '1' }), now);
    expect(d.funnelEvent.create).toHaveBeenCalledTimes(1);
  });

  it('never fails the grant when the funnel cannot be written', async () => {
    const d = fakeDb();
    d.funnelEvent.create.mockRejectedValueOnce(new Error('db down'));
    await applyStripeEvent(d as never, paid('cs_3', { type: 'trip_pass', tripId: 't1' }), now);
    expect(d.trip.update).toHaveBeenCalled();
  });
});
