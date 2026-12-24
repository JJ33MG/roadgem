// How close people came to buying (24 Dec): the pure parts of the funnel.
import { describe, expect, it } from 'vitest';
import { BROWSER_STEPS, checkoutDoneEvent, isFunnelStep, foldFunnel, funnelEvent, isPaidMedium, productOfKind, withOwnMark, type FunnelGroup } from './funnel';

const row = (step: string, product: string, n: number, o: Partial<FunnelGroup> = {}): FunnelGroup => ({ step, product, source: null, medium: null, internal: false, _count: { _all: n }, ...o });

describe('funnel events', () => {
  it('takes the first touch as the channel and keeps nothing that identifies the visitor', () => {
    const e = funnelEvent('offer_open', 'kids_book', {
      signedIn: false,
      internal: false,
      attribution: { first: { source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan', landing: '/' }, last: { source: 'google' } },
    });
    expect(e).toEqual({ step: 'offer_open', product: 'kids_book', signedIn: false, source: 'instagram', medium: 'paid', campaign: 'roamgem-test-jan', internal: false });
  });

  it('has no source without an attribution', () => {
    expect(funnelEvent('paywall_seen', 'trip_pass', { signedIn: true, internal: true })).toMatchObject({ source: null, medium: null, signedIn: true, internal: true });
  });

  it('trip_emailed (24 Dec) is a step the server records itself, never one a browser may send', () => {
    expect(isFunnelStep('trip_emailed')).toBe(true);
    expect(BROWSER_STEPS).not.toContain('trip_emailed');
    const { real } = foldFunnel([row('trip_emailed', 'trip_pass', 3, { medium: 'paid' }), row('trip_emailed', 'trip_pass', 1, { internal: true })]);
    expect(real.steps.trip_emailed).toBe(3);
    expect(real.byChannel.paid.trip_emailed).toBe(3);
  });

  it('maps checkout kinds to products', () => {
    expect(productOfKind('pass')).toBe('trip_pass');
    expect(productOfKind('trip_pass')).toBe('trip_pass');
    expect(productOfKind('plus')).toBe('plus');
    expect(productOfKind('template')).toBeNull();
  });

  it('counts the ads (utm_medium=paid) as paid and everything else as organic', () => {
    expect(isPaidMedium('paid')).toBe(true);
    expect(isPaidMedium('cpc')).toBe(true);
    expect(isPaidMedium('shorts')).toBe(false);
    expect(isPaidMedium(null)).toBe(false);
  });

  it('marks our own checkouts in the Stripe metadata, never a real visitor', () => {
    const p = { mode: 'payment', metadata: { type: 'trip_pass' } };
    expect(withOwnMark(p, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } })).toBe(p);
    expect(withOwnMark(p, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)', 'x-rg-internal': '1' } }).metadata).toEqual({ type: 'trip_pass', rgInternal: '1' });
    expect(withOwnMark(p, { headers: { 'user-agent': 'curl/8.5.0' } }).metadata).toMatchObject({ rgInternal: '1' });
  });

  it('reads checkout_done back from the metadata', () => {
    expect(checkoutDoneEvent('gift', { firstSource: 'youtube', firstMedium: 'shorts' })).toEqual({ step: 'checkout_done', product: 'gift', signedIn: false, source: 'youtube', medium: 'shorts', campaign: null, internal: false });
    expect(checkoutDoneEvent('other', {})).toBeNull();
  });
});

describe('foldFunnel', () => {
  it('counts per step, product, channel and source, with our own traffic only apart', () => {
    const { real, own } = foldFunnel([
      row('paywall_seen', 'trip_pass', 10, { source: 'instagram', medium: 'paid' }),
      row('paywall_seen', 'trip_pass', 4),
      row('offer_open', 'trip_pass', 3, { source: 'instagram', medium: 'paid' }),
      row('checkout_start', 'trip_pass', 2, { source: 'youtube', medium: 'shorts' }),
      row('offer_open', 'kids_book', 1, { source: 'youtube', medium: 'shorts' }),
      row('checkout_start', 'trip_pass', 7, { internal: true }),
      row('nonsense', 'trip_pass', 9),
    ]);
    expect(real.steps).toEqual({ paywall_seen: 14, offer_open: 4, checkout_start: 2, checkout_done: 0, trip_emailed: 0 });
    expect(real.byProduct.trip_pass).toEqual({ paywall_seen: 14, offer_open: 3, checkout_start: 2, checkout_done: 0, trip_emailed: 0 });
    expect(real.byProduct.kids_book.offer_open).toBe(1);
    expect(real.byChannel.paid).toEqual({ paywall_seen: 10, offer_open: 3, checkout_start: 0, checkout_done: 0, trip_emailed: 0 });
    expect(real.byChannel.organic.paywall_seen).toBe(4);
    expect(real.bySource.unknown.paywall_seen).toBe(4);
    expect(real.bySource.youtube).toEqual({ paywall_seen: 0, offer_open: 1, checkout_start: 2, checkout_done: 0, trip_emailed: 0 });
    expect(own.checkout_start).toBe(7);
  });
});
