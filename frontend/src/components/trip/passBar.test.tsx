// The sticky Trip pass bar (25 Dec): of ~890 visits in a week only 45 scrolled the 6 phone screens down to the pass.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { PassBar } from './PassBar';
import { openConsent, saveConsent } from '@/lib/consent';

type Entry = { isIntersecting: boolean };
let observers: { cb: (e: Entry[]) => void; el?: Element }[] = [];
class FakeIO {
  private me: { cb: (e: Entry[]) => void; el?: Element };
  constructor(cb: (e: Entry[]) => void) { this.me = { cb }; observers.push(this.me); }
  observe(el: Element) { this.me.el = el; }
  disconnect() { observers = observers.filter((o) => o !== this.me); }
}
const seen = (isIntersecting: boolean) => act(() => { observers.forEach((o) => o.cb([{ isIntersecting }])); });

const bar = () => screen.queryByRole('button', { name: 'Trip pass · €4.99' });
const show = (lockedGems = 11, onTap = vi.fn(), bannerPossible = false) => {
  render(<><section id="trip-pass" /><PassBar targetId="trip-pass" lockedGems={lockedGems} price="€4.99" onTap={onTap} bannerPossible={bannerPossible} /></>);
  return onTap;
};

describe('PassBar', () => {
  beforeEach(() => { localStorage.clear(); observers = []; vi.stubGlobal('IntersectionObserver', FakeIO); });
  afterEach(() => { vi.unstubAllGlobals(); document.documentElement.className = ''; });

  it('says how many gems wait (the real count) with the real price, in one row', () => {
    show(11);
    expect(screen.getByText('11 more gems on this route')).toBeInTheDocument();
    expect(bar()).toBeInTheDocument();
  });

  it('one gem reads as one; none: no bar', () => {
    const { unmount } = render(<PassBar targetId="trip-pass" lockedGems={1} price="€4.99" onTap={vi.fn()} bannerPossible={false} />);
    expect(screen.getByText('1 more gem on this route')).toBeInTheDocument();
    unmount();
    show(0);
    expect(bar()).toBeNull();
  });

  it('a tap scrolls to the Trip pass block and tells the page; it starts nothing itself', () => {
    const into = vi.fn();
    const onTap = show();
    (document.getElementById('trip-pass') as HTMLElement).scrollIntoView = into;
    fireEvent.click(bar()!);
    expect(into).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('steps away while the Trip pass block itself is in view, and comes back after it', () => {
    show();
    seen(true);
    expect(bar()).toBeNull();
    seen(false);
    expect(bar()).toBeInTheDocument();
  });

  it('waits while the planning form of an ad\'s first screen is in view (28 Dec)', () => {
    render(<form id="ad-plan" />);
    show();
    const plan = observers.find((o) => o.el?.id === 'ad-plan')!;
    act(() => plan.cb([{ isIntersecting: true }]));
    expect(bar()).toBeNull();
    act(() => plan.cb([{ isIntersecting: false }]));
    expect(bar()).toBeInTheDocument();
  });

  it('waits behind the cookie choice: hidden until a choice is made, hidden again when the settings reopen', () => {
    show(11, vi.fn(), true);
    expect(bar()).toBeNull();
    act(() => { saveConsent({ marketing: false }); });
    expect(bar()).toBeInTheDocument();
    act(() => { openConsent(); });
    expect(bar()).toBeNull();
  });

  it('keeps the page end reachable: marks the page while it exists, and lifts what sits at the bottom while it shows', () => {
    const { unmount } = render(<><section id="trip-pass" /><PassBar targetId="trip-pass" lockedGems={3} price="€4.99" onTap={vi.fn()} bannerPossible={false} /></>);
    expect(document.documentElement.classList.contains('has-pass-bar')).toBe(true);
    expect(document.documentElement.classList.contains('pass-bar-on')).toBe(true);
    seen(true);
    expect(document.documentElement.classList.contains('has-pass-bar')).toBe(true);
    expect(document.documentElement.classList.contains('pass-bar-on')).toBe(false);
    unmount();
    expect(document.documentElement.classList.contains('has-pass-bar')).toBe(false);
  });
});
