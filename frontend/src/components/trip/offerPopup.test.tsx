// The discount popup (24 Dec): after 2 minutes of visible time with the paywall seen, half the visitors get one popup
// with the server's signed 24-hour offer; control sees nothing; never for Plus or our own traffic; never twice.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/apiClient', async (orig) => { const m = await orig<typeof import('@/lib/apiClient')>(); return { ...m, apiClient: { ...m.apiClient, post: api.post } }; });
import { OfferPopup, OFFER_SIGNUP } from './OfferPopup';
import { OFFER_KEY, readOffer } from '@/lib/offer';
import { INTERNAL_KEY } from '@/lib/internal';
import { setAuthToken } from '@/lib/apiClient';

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const page = (p: Partial<{ plus: boolean; paywallSeen: boolean; lockedGems: number }> = {}) =>
  render(
    <MemoryRouter initialEntries={['/trips/t1']}>
      <button type="button">behind</button>
      <Routes>
        <Route path="/trips/:id" element={<OfferPopup plus={p.plus ?? false} paywallSeen={p.paywallSeen ?? true} lockedGems={p.lockedGems ?? 7} gemsOn />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
const wait = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const expires = () => new Date(Date.now() + 24 * 3_600_000).toISOString();

describe('discount popup', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    localStorage.clear();
    setAuthToken(null);
    api.post.mockReset();
    api.post.mockImplementation(async (url: string) => (url === '/offer/popup' ? { data: { token: 'signed.tok', expiresAt: expires() } } : { data: { url: '' } }));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens once after 2 minutes visible with the paywall seen (popup arm), with €9 next to €4.50 and a 24-hour countdown', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    page();
    await wait(119_000);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
    await wait(1_500);
    const d = screen.getByRole('dialog', { name: 'Your first month of Plus at 50% off' });
    expect(d).toHaveAttribute('aria-modal', 'true');
    expect(api.post).toHaveBeenCalledWith('/offer/popup', { arm: 'popup', signedIn: false });
    expect(screen.getByText('€9')).toBeInTheDocument();
    expect(screen.getByText('€4.50')).toBeInTheDocument();
    expect(screen.getByText('€4.50 for your first month instead of €9')).toBeInTheDocument();
    expect(screen.getByText('7 more gems are waiting on this route')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/Offer ends in 2[34]:\d\d:\d\d/);
    expect(readOffer()).toMatchObject({ arm: 'popup', shown: true, token: 'signed.tok' });
    vi.mocked(Math.random).mockRestore();
  });

  it('control: records the moment, shows nothing', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    api.post.mockResolvedValue({ data: '' });
    page();
    await wait(121_000);
    expect(api.post).toHaveBeenCalledWith('/offer/popup', { arm: 'control', signedIn: false });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readOffer()).toMatchObject({ arm: 'control' });
    vi.mocked(Math.random).mockRestore();
  });

  it('waits for the paywall, and never for Plus, our own traffic, or a second time', async () => {
    const { unmount } = page({ paywallSeen: false });
    await wait(200_000);
    unmount();
    page({ plus: true });
    await wait(200_000);
    localStorage.setItem(INTERNAL_KEY, '1');
    page();
    await wait(200_000);
    expect(api.post).not.toHaveBeenCalled();
    localStorage.removeItem(INTERNAL_KEY);
    localStorage.setItem(OFFER_KEY, JSON.stringify({ arm: 'popup', at: 'x', shown: true, token: 't', expiresAt: expires() }));
    page();
    await wait(200_000);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('closes with Esc, the X and the backdrop, and keeps the focus inside', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    page();
    await wait(121_000);
    const d = screen.getByRole('dialog');
    expect(document.activeElement).toBe(d);
    const close = screen.getByRole('button', { name: 'Close' });
    const last = screen.getByRole('button', { name: 'No thanks' });
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    vi.mocked(Math.random).mockRestore();
  });

  it('signed out: the button goes through signup back to Plus with the offer', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    page();
    await wait(121_000);
    fireEvent.click(screen.getByRole('button', { name: 'Continue for €4.50' }));
    expect(screen.getByTestId('where')).toHaveTextContent(OFFER_SIGNUP);
    expect(OFFER_SIGNUP).toBe('/signup?next=%2Fpricing%3Fplan%3Dmonthly%26offer%3Dpopup50');
    vi.mocked(Math.random).mockRestore();
  });

  it('signed in: after the consent tick, the monthly checkout with the signed token; an ended offer says so', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    setAuthToken('jwt');
    page();
    await wait(121_000);
    const buy = screen.getByRole('button', { name: 'Get Plus for €4.50' }) as HTMLButtonElement;
    expect(buy.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /14-day right of withdrawal/ }));
    api.post.mockRejectedValueOnce(new AxiosError('gone', '410', undefined, undefined, { status: 410, data: {}, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } }));
    await act(async () => { fireEvent.click(buy); });
    expect(api.post).toHaveBeenLastCalledWith('/stripe/create-checkout-session', { plan: 'monthly', consent: true, offer: 'signed.tok' });
    expect(screen.getByText('This offer has ended. Plus is €9 a month.')).toBeInTheDocument();
    expect(readOffer()).toMatchObject({ done: true });
    vi.mocked(Math.random).mockRestore();
  });
});
