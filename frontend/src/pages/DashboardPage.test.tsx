// Back from paying for Plus (launch review, 15 Dec): Stripe tells the server a moment later, so the page asks for
// the account again every 2 s (at most 10 times) until it shows Plus.
import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ user: { name: 'Ann', subscriptionTier: 'free' as string }, refreshUser: vi.fn(async () => {}) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ isPremium: auth.user.subscriptionTier === 'premium', subscriptionExpires: null }) }));
vi.mock('@/hooks/useUserTrips', () => ({ useUserTrips: () => ({ trips: [], isLoading: false, error: null }) }));
vi.mock('@/hooks/useManageSubscription', () => ({ useManageSubscription: () => ({ downgrade: vi.fn(), isLoading: false }) }));
vi.mock('@/hooks/usePurchaseEvent', () => ({ PRICE_EUR: { plusMonthly: 9, plusYearly: 35 }, usePurchaseEvent: () => undefined }));
vi.mock('@/components/community/InvitePanel', () => ({ InvitePanel: () => null }));
vi.mock('@/components/account/AccountData', () => ({ AccountData: () => null }));
import { DashboardPage } from './DashboardPage';

const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><DashboardPage /></MemoryRouter>);

describe('DashboardPage after paying for Plus', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    auth.user = { name: 'Ann', subscriptionTier: 'free' };
    auth.refreshUser.mockReset().mockImplementation(async () => {});
  });
  afterEach(() => vi.useRealTimers());

  it('asks for the account again until it has Plus, then stops', async () => {
    let calls = 0;
    auth.refreshUser.mockImplementation(async () => { if (++calls === 2) auth.user = { ...auth.user, subscriptionTier: 'premium' }; });
    const view = open('/dashboard?upgraded=true');
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    view.rerender(<MemoryRouter initialEntries={['/dashboard?upgraded=true']}><DashboardPage /></MemoryRouter>);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    view.rerender(<MemoryRouter initialEntries={['/dashboard?upgraded=true']}><DashboardPage /></MemoryRouter>);
    for (let i = 0; i < 10; i++) await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(auth.refreshUser).toHaveBeenCalledTimes(2);
  });

  it('gives up after 10 tries', async () => {
    open('/dashboard?upgraded=true');
    for (let i = 0; i < 20; i++) await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(auth.refreshUser).toHaveBeenCalledTimes(10);
  });

  it('does not ask without a return from checkout', async () => {
    open('/dashboard');
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(auth.refreshUser).not.toHaveBeenCalled();
  });
});
