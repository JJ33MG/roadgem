// Back from paying for a Trip pass (launch review, 15 Dec): Stripe tells the server a moment after the payment page
// closes, so the trip page asks again every 2 s (at most 10 times) and says the payment is in meanwhile.
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GeneratedTrip } from '@/types';

vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ isPremium: false }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: null, refreshUser: vi.fn(async () => {}) }) }));
vi.mock('@/components/map/GlobeMap', () => ({ GlobeMap: () => <div /> }));
vi.mock('@/lib/tripEdits', () => ({ editKeyFor: () => null, sendEdit: vi.fn(), retryDays: vi.fn(), saveEditKey: vi.fn() }));
vi.mock('@/lib/ratings', () => ({ getGemRatings: vi.fn(async () => ({})), rateGem: vi.fn(), removeGemRating: vi.fn() }));
vi.mock('@/hooks/useAccommodations', () => ({ useAccommodations: () => ({ accommodations: [], isLoading: false }) }));
const api = vi.hoisted(() => ({ getById: vi.fn() }));
vi.mock('@/lib/api', async (orig) => { const m = await orig<typeof import('@/lib/api')>(); return { ...m, tripsApi: { ...m.tripsApi, getById: api.getById } }; });
import { TripResultsPage } from './TripResultsPage';

const stop = (location: string, latitude: number, longitude: number) => ({ location, latitude, longitude, reason: '', description: '', activities: [], bestTimeOfDay: '', estimatedDuration: '', localSpecialties: [] });
function trip(pass: boolean): GeneratedTrip {
  return {
    tripId: 't1', destination: 'Brussels', startDate: '2026-06-04', endDate: '2026-06-05', days: 1,
    stops: [stop('Madrid', 40.4, -3.7), stop('Brussels', 50.8, 4.35)], itinerary: [],
    totalCost: 500, totalDistance: 1580, highlights: [], tips: [], weather: [],
    hiddenGems: [{ name: 'Lerma', description: 'Ducal square.', address: 'Lerma', latitude: 42.02, longitude: -3.75, category: 'historic' }],
    lockedGems: pass ? 0 : 4,
    planner: { kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['hotel'], filters: [], ...(pass ? { pass: true } : {}) },
  } as GeneratedTrip;
}
const open = () =>
  render(
    <MemoryRouter initialEntries={['/trips/t1?pass=ok']}>
      <Routes><Route path="/trips/:tripId" element={<TripResultsPage />} /></Routes>
    </MemoryRouter>,
  );

describe('TripResultsPage after paying for a Trip pass', () => {
  beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); api.getById.mockReset(); });
  afterEach(() => vi.useRealTimers());

  it('asks again until the pass is open, saying the payment was received meanwhile', async () => {
    api.getById
      .mockResolvedValueOnce({ data: trip(false) })
      .mockResolvedValueOnce({ data: trip(false) })
      .mockResolvedValue({ data: trip(true) });
    open();
    expect(await screen.findByText('Payment received, opening your trip…')).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(api.getById).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(api.getById).toHaveBeenCalledTimes(3);
    expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(screen.queryByText('Payment received, opening your trip…')).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(api.getById).toHaveBeenCalledTimes(3);
  });

  it('stops asking after 10 more tries', async () => {
    api.getById.mockResolvedValue({ data: trip(false) });
    open();
    await screen.findByText('Payment received, opening your trip…');
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(api.getById).toHaveBeenCalledTimes(11); // the first load, then 10 tries
    expect(screen.queryByText('Payment received, opening your trip…')).toBeNull();
  });
});
