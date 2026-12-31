import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { rememberTrip } from '@/lib/lastTrip';
import { PricingPage } from './PricingPage';

const auth = vi.hoisted(() => ({ user: null as null | { id: string } }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ isPremium: false }) }));
const upgrade = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useManageSubscription', () => ({ useManageSubscription: () => ({ upgrade }) }));
const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/apiClient', async (orig) => { const m = await orig<typeof import('@/lib/apiClient')>(); return { ...m, apiClient: { ...m.apiClient, post: api.post } }; });

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const at = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes><Route path="/pricing" element={<PricingPage />} /><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter>,
);

describe('PricingPage', () => {
  // 31 Dec: whoever came from a planned trip was told to plan one first.
  it('sells the pass of the trip the visitor just looked at, and the planner only without one', () => {
    rememberTrip({ id: 'abc', from: 'Zurich', to: 'Grindelwald' });
    const { unmount } = render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Get the pass for Zurich to Grindelwald' })).toHaveAttribute('href', '/trips/abc#trip-pass');
    expect(screen.queryByRole('link', { name: 'Plan a trip, then get its pass' })).toBeNull();
    unmount();
    rememberTrip(null);
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Plan a trip, then get its pass' })).toHaveAttribute('href', '/plan');
  });

  // 31 Dec: 18 people opened an offer in a week, nobody went on to pay.
  it('shows what the toll-free route saves on a real trip, and whom to ask before paying', () => {
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(screen.getAllByText('For example Utrecht to Annecy by campervan: €95 less, 2 hours longer on the road.')).toHaveLength(1);
    expect(screen.getByText('You pay on the trip page by Stripe, no account needed. Your trip opens right after, and the link comes by email.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'hello@roamgem.com' })).toHaveAttribute('href', 'mailto:hello@roamgem.com');
  });

  it('shows Free and Plus with their prices and what Plus adds', () => {
    const { container } = render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(screen.getByText('€0')).toBeInTheDocument();
    expect(screen.getByText('€9')).toBeInTheDocument();
    expect(screen.getByText('€4.99')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Trip pass' })).toBeInTheDocument();
    expect(screen.getAllByText('The cheapest route, without toll roads').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Real costs per day: fuel, tolls and vignettes').length).toBeGreaterThan(0);
    expect(screen.getByText('Unlimited trips')).toBeInTheDocument();
    expect(screen.getAllByText('Every gem on the route').length).toBeGreaterThan(0);
    expect(screen.getAllByText('A printable PDF of the trip').length).toBeGreaterThan(0);
    expect(container.querySelector('[class*="gradient"]')).toBeNull();
    expect(screen.queryByText(/Roadgem/i)).toBeNull();
    expect(screen.getByRole('radio', { name: 'Yearly, €35' })).toBeInTheDocument();
    expect(screen.getByText('Explorer gems: rare places travellers found')).toBeInTheDocument();
    expect(screen.getByText('One community photo a day')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan a trip, then get its pass' })).toHaveAttribute('href', '/plan');
  });

  it('"Start Plus" is active from the start; signed in, a click without the tick sends NO checkout and asks for it (EU withdrawal rule, 30 Nov; consent after the click, 25 Dec)', async () => {
    auth.user = { id: 'u1' };
    api.post.mockReset();
    api.post.mockResolvedValue({ data: { url: '' } });
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const start = screen.getByRole('button', { name: 'Start Plus' }) as HTMLButtonElement;
    expect(start.disabled).toBe(false);
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(start);
    await Promise.resolve();
    expect(api.post).not.toHaveBeenCalled();
    const step = screen.getByRole('dialog', { name: 'One step before payment' });
    expect(within(step).getByRole('checkbox', { name: /14-day right of withdrawal/ })).not.toBeChecked();
    const next = within(step).getByRole('button', { name: 'Continue to payment' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(next);
    await Promise.resolve();
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.click(within(step).getByRole('checkbox'));
    fireEvent.click(next);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/stripe/create-checkout-session', { plan: 'monthly', consent: true });
    auth.user = null;
  });
});

describe('PricingPage: Plus for a visitor without an account (launch review, 16 Dec)', () => {
  beforeEach(() => { auth.user = null; api.post.mockReset(); upgrade.mockReset(); });

  it('carries the chosen plan through signup', () => {
    at('/pricing');
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly, €35' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Plus' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
    expect(screen.getByTestId('where').textContent).toBe('/signup?next=%2Fpricing%3Fplan%3Dyearly');
  });

  it('back with an account: the plan is chosen again and the consent step is open, the box NOT ticked, saying to tick it; nothing is sent', () => {
    auth.user = { id: 'u1' };
    at('/pricing?plan=yearly');
    expect(screen.getByRole('radio', { name: 'Yearly, €35' })).toHaveAttribute('aria-checked', 'true');
    const step = screen.getByRole('dialog', { name: 'One step before payment' });
    expect(within(step).getByRole('checkbox', { name: /14-day right of withdrawal/ })).not.toBeChecked();
    expect(within(step).getByText('Your account is ready. Tick the box to start Plus.')).toBeInTheDocument();
    expect((within(step).getByRole('button', { name: 'Continue to payment' }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('shows the real error when checkout fails, and never upgrades without paying', async () => {
    auth.user = { id: 'u1' };
    const err = new AxiosError('x', '503', undefined, undefined, { status: 503, data: { error: 'Payments are not open yet.' }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } });
    api.post.mockRejectedValue(err);
    at('/pricing');
    fireEvent.click(screen.getByRole('button', { name: 'Start Plus' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Payments open soon. Plus is not for sale yet.');
    expect(upgrade).not.toHaveBeenCalled();
  });
});

describe('PricingPage: the discount popup offer (24 Dec)', () => {
  beforeEach(() => { auth.user = null; api.post.mockReset(); localStorage.clear(); });
  const keep = (expiresAt: string) => localStorage.setItem('roamgem_offer', JSON.stringify({ arm: 'popup', at: '2026-12-24T12:00:00Z', shown: true, token: 'signed.tok', expiresAt }));
  const soon = () => new Date(Date.now() + 3_600_000).toISOString();

  it('without an offer: the normal €9 and checkout, no token sent', async () => {
    auth.user = { id: 'u1' };
    api.post.mockResolvedValue({ data: { url: '' } });
    at('/pricing');
    expect(screen.queryByText(/Your offer/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start Plus' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(api.post).toHaveBeenCalledWith('/stripe/create-checkout-session', { plan: 'monthly', consent: true });
  });

  it('with the offer: €9 struck next to €4.50, the countdown, and the signed token sent on the monthly plan only', async () => {
    auth.user = { id: 'u1' };
    keep(soon());
    api.post.mockResolvedValue({ data: { url: '' } });
    at('/pricing?plan=monthly&offer=popup50');
    expect(screen.getByText('Your offer: first month €4.50')).toBeInTheDocument();
    expect(screen.getByText(/First month €4.50 instead of €9, then €9 a month. Ends in 0[01]:\d\d:\d\d/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start Plus' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(api.post).toHaveBeenCalledWith('/stripe/create-checkout-session', { plan: 'monthly', consent: true, offer: 'signed.tok' });
    api.post.mockClear();
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly, €35' }));
    expect(screen.getByText('The offer is for the monthly plan.')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue to payment' }));
    expect(api.post).toHaveBeenCalledWith('/stripe/create-checkout-session', { plan: 'yearly', consent: true });
  });

  it('an expired offer is not shown; signed out, the offer is carried through signup', () => {
    keep(new Date(Date.now() - 1000).toISOString());
    const { unmount } = at('/pricing');
    expect(screen.queryByText(/Your offer/)).toBeNull();
    unmount();
    keep(soon());
    at('/pricing');
    fireEvent.click(screen.getByRole('button', { name: 'Start Plus' }));
    expect(screen.getByTestId('where').textContent).toBe('/signup?next=%2Fpricing%3Fplan%3Dmonthly%26offer%3Dpopup50');
  });
});
