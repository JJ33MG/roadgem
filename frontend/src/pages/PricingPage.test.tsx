import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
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

  it('keeps "Start Plus" off until the buyer asks for the immediate start (EU withdrawal rule, 30 Nov)', () => {
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const start = screen.getByRole('button', { name: 'Start Plus' }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ }));
    expect(start.disabled).toBe(false);
  });
});

describe('PricingPage: Plus for a visitor without an account (launch review, 16 Dec)', () => {
  beforeEach(() => { auth.user = null; api.post.mockReset(); upgrade.mockReset(); });

  it('carries the chosen plan through signup', () => {
    at('/pricing');
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly, €35' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Plus' }));
    expect(screen.getByTestId('where').textContent).toBe('/signup?next=%2Fpricing%3Fplan%3Dyearly');
  });

  it('back with an account: the plan is chosen again, the consent box is NOT ticked, and it says to tick it', () => {
    auth.user = { id: 'u1' };
    at('/pricing?plan=yearly');
    expect(screen.getByRole('radio', { name: 'Yearly, €35' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ })).not.toBeChecked();
    expect(screen.getByText('Your account is ready. Tick the box to start Plus.')).toBeInTheDocument();
    expect((screen.getByRole('button', { name: 'Start Plus' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the real error when checkout fails, and never upgrades without paying', async () => {
    auth.user = { id: 'u1' };
    const err = new AxiosError('x', '503', undefined, undefined, { status: 503, data: { error: 'Payments are not open yet.' }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } });
    api.post.mockRejectedValue(err);
    at('/pricing');
    fireEvent.click(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Plus' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Payments open soon. Plus is not for sale yet.');
    expect(upgrade).not.toHaveBeenCalled();
  });
});
