import { beforeEach, describe, expect, it } from 'vitest';
import { OFFER_KEY, POPUP_AFTER_MS, activeOffer, countdown, currentArm, endOffer, mayOffer, pickArm, popupDue, readOffer, saveOffer } from './offer';
import { INTERNAL_KEY } from './internal';

describe('discount popup state (24 Dec)', () => {
  beforeEach(() => localStorage.clear());
  const due = { visibleMs: POPUP_AFTER_MS, paywallSeen: true, plus: false };

  it('is due only after 2 minutes visible, with the paywall seen, never for Plus', () => {
    expect(POPUP_AFTER_MS).toBe(120_000);
    expect(popupDue(due)).toBe(true);
    expect(popupDue({ ...due, visibleMs: POPUP_AFTER_MS - 1 })).toBe(false);
    expect(popupDue({ ...due, paywallSeen: false })).toBe(false);
    expect(popupDue({ ...due, plus: true })).toBe(false);
  });

  it('never for our own traffic', () => {
    localStorage.setItem(INTERNAL_KEY, '1');
    expect(popupDue(due)).toBe(false);
  });

  it('never twice: once an arm is given (control) or the popup was shown', () => {
    saveOffer({ arm: 'control', at: '2026-12-24T12:00:00Z' });
    expect(popupDue(due)).toBe(false);
    expect(currentArm()).toBe('control');
    saveOffer({ arm: 'popup', at: '2026-12-24T12:00:00Z', shown: true, token: 't', expiresAt: '2026-12-25T12:00:00Z' });
    expect(mayOffer()).toBe(false);
  });

  it('the popup arm whose token never came may still get it later', () => {
    saveOffer({ arm: 'popup', at: '2026-12-24T12:00:00Z' });
    expect(mayOffer()).toBe(true);
  });

  it('splits half and half', () => {
    expect(pickArm(() => 0.1)).toBe('popup');
    expect(pickArm(() => 0.9)).toBe('control');
  });

  it('keeps the offer for its real 24 hours, then it is gone', () => {
    saveOffer({ arm: 'popup', at: '2026-12-24T12:00:00Z', shown: true, token: 'tok', expiresAt: '2026-12-25T12:00:00Z' });
    expect(activeOffer(Date.parse('2026-12-25T11:59:59Z'))).toEqual({ token: 'tok', expiresAt: '2026-12-25T12:00:00Z' });
    expect(activeOffer(Date.parse('2026-12-25T12:00:00Z'))).toBeNull();
    endOffer();
    expect(activeOffer(Date.parse('2026-12-24T13:00:00Z'))).toBeNull();
    expect(readOffer()).toMatchObject({ arm: 'popup', done: true });
  });

  it('control never has an offer; broken storage is no offer', () => {
    saveOffer({ arm: 'control', at: 'x' });
    expect(activeOffer()).toBeNull();
    localStorage.setItem(OFFER_KEY, '{nope');
    expect(readOffer()).toBeNull();
  });

  it('counts down as hh:mm:ss', () => {
    expect(countdown(24 * 3_600_000)).toBe('24:00:00');
    expect(countdown(3_723_400)).toBe('01:02:03');
    expect(countdown(-5)).toBe('00:00:00');
  });
});
