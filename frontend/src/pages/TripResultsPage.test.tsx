import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as apiClientModule from '@/lib/apiClient';
import type { GeneratedTrip } from '@/types';
import { TripResultsPage } from './TripResultsPage';

const sub = vi.hoisted(() => ({ isPremium: false }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ isPremium: sub.isPremium }) }));
const auth = vi.hoisted(() => ({ user: null as null | { tripPassCredits?: number }, refreshUser: vi.fn(async () => {}) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
const api = vi.hoisted(() => ({ post: vi.fn(async (..._a: unknown[]) => ({ data: { ok: true } })) }));
vi.mock('@/lib/apiClient', async (orig) => { const m = await orig<typeof import('@/lib/apiClient')>(); return { ...m, apiClient: { ...m.apiClient, post: api.post } }; });
vi.mock('@/components/map/GlobeMap', () => ({ GlobeMap: () => <div role="region" aria-label="Map of the route, the nights and the gems" /> }));
const edits = vi.hoisted(() => ({ key: null as string | null, sendEdit: vi.fn(), saveEditKey: vi.fn() }));
vi.mock('@/lib/tripEdits', () => ({ editKeyFor: () => edits.key, sendEdit: edits.sendEdit, retryDays: vi.fn(), saveEditKey: edits.saveEditKey }));
const stays = vi.hoisted(() => ({ list: [] as unknown[] }));
const ratings = vi.hoisted(() => ({ getGemRatings: vi.fn(async (..._a: unknown[]) => ({}) as Record<string, unknown>), rateGem: vi.fn(), removeGemRating: vi.fn() }));
vi.mock('@/lib/ratings', () => ratings);
const tripsGet = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', async (orig) => { const m = await orig<typeof import('@/lib/api')>(); return { ...m, tripsApi: { ...m.tripsApi, getById: tripsGet } }; });
vi.mock('@/hooks/useAccommodations', () => ({ useAccommodations: () => ({ accommodations: stays.list, isLoading: false }) }));

const slot = (activity: string, location: string) => ({ time: '10:00', activity, location, description: 'A short visit.', estimatedCost: 10, notes: '' });
const stop = (location: string, latitude: number, longitude: number) => ({
  location, latitude, longitude, reason: 'Night stop', description: 'A good town to sleep.', activities: [], bestTimeOfDay: 'Evening', estimatedDuration: '1 night', localSpecialties: [],
});

function trip(planner: GeneratedTrip['planner']): GeneratedTrip {
  return {
    tripId: 't1', destination: 'Brussels', startDate: '2026-06-04', endDate: '2026-06-06', days: 2,
    stops: [stop('Madrid', 40.4, -3.7), stop('Burgos', 42.3, -3.7), stop('Brussels', 50.8, 4.35)],
    itinerary: [
      { day: 1, morning: slot('Leave Madrid', 'Madrid'), afternoon: slot('Lerma old town', 'Lerma'), evening: slot('Dinner', 'Burgos') },
      { day: 2, morning: slot('Drive north', 'A-1'), afternoon: slot('Coffee stop', 'Vitoria'), evening: slot('Dinner', 'Brussels') },
    ],
    totalCost: 500, totalDistance: 1580, highlights: [], tips: [], weather: [],
    hiddenGems: [{ name: 'Lerma', description: 'Ducal square.', address: 'Lerma, Burgos', latitude: 42.02, longitude: -3.75, category: 'historic' }],
    planner,
  };
}

function renderTrip(t: GeneratedTrip) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/trips/t1', state: { trip: t } }]}>
      <Routes><Route path="/trips/:tripId" element={<TripResultsPage />} /></Routes>
    </MemoryRouter>,
  );
}

/** The JSON bodies of the beacons sent so far. */
const sentBodies = (beacon: ReturnType<typeof vi.fn>) =>
  Promise.all(beacon.mock.calls.map((c) => new Promise<Record<string, unknown>>((done) => {
    const r = new FileReader();
    r.onload = () => done(JSON.parse(String(r.result)));
    r.readAsText((c as unknown as [string, Blob])[1]);
  })));

const base = { kmPerDay: 350, gemsPerDay: 3, gemsEnabled: true, stayTypes: ['campsite', 'hotel'] as const, filters: [] };

describe('TripResultsPage: each day in clear blocks (Jarne, 26 Nov: the day felt hectic)', () => {
  const costed = () => {
    const t = trip({ ...base, legs: [{ km: 245, hours: 2.6, countries: [{ code: 'ES', km: 245 }] }, { km: 600, hours: 6, countries: [{ code: 'FR', km: 600 }] }] } as never);
    t.weather = [{ day: 1, condition: 'Sunny', temp: 21 } as never];
    t.costs = { updated: '2026-11-22', overnight: 35, legs: [{ fuel: 41, tolls: 0, vignettes: [], warnings: [], total: 41 }, { fuel: 80, tolls: 22, vignettes: [], warnings: [], total: 102 }] };
    return t;
  };

  it('opens the day with a one-line summary: distance, time, weather and the cost of the day', () => {
    renderTrip(costed());
    const glance = screen.getByRole('region', { name: 'Day 1 at a glance' });
    expect(glance).toHaveTextContent('245 km');
    expect(glance).toHaveTextContent('2 h 36');
    expect(glance).toHaveTextContent('21°, Sunny');
    expect(glance).toHaveTextContent('€76');
  });

  it('never shows another date\'s forecast on a day (bug 21 Dec: December snow on a June trip)', () => {
    const t = costed();
    t.startDate = '2099-06-04'; t.endDate = '2099-06-06';
    t.weather = [{ day: 1, date: '2026-12-21', condition: 'Snow', temp: -5 }];
    renderTrip(t);
    const glance = screen.getByRole('region', { name: 'Day 1 at a glance' });
    expect(glance).not.toHaveTextContent('Snow');
    expect(glance).toHaveTextContent('Forecast available closer to the date');
  });

  it('shows the forecast dated for that day', () => {
    const t = costed();
    t.weather = [{ day: 1, date: '2026-06-04', condition: 'Clouds', temp: 18 }];
    renderTrip(t);
    expect(screen.getByRole('region', { name: 'Day 1 at a glance' })).toHaveTextContent('18°');
  });

  it('splits the day into labelled blocks, each reachable from a jump link', () => {
    renderTrip(costed());
    for (const name of ['The drive', 'Gems on the way', 'The day', 'Costs today', 'Sleep in Burgos']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    }
    const jump = screen.getByRole('navigation', { name: 'Jump to' });
    expect(within(jump).getByRole('link', { name: /Costs/ })).toHaveAttribute('href', '#day-cost');
    expect(within(jump).getByRole('link', { name: /1 gem/ })).toHaveAttribute('href', '#day-gems');
  });

  it('labels each place to sleep as hotel, campsite or holiday home', () => {
    stays.list = [{ id: 'c1', name: 'Camping Burgos', type: 'campsite', rating: 4.6, pricePerNight: 32, imageUrl: null, address: 'Burgos', latitude: 42.3, longitude: -3.7, affiliateUrl: 'https://www.booking.com/y?aid=1' }];
    renderTrip(costed());
    expect(within(screen.getByRole('list', { name: 'Stays tonight' })).getByText('Campsite')).toBeInTheDocument();
    stays.list = [];
  });
});

describe('TripResultsPage: filter gems by kind and who they suit (Plus, 26 Nov)', () => {
  const withGems = (plus: boolean) => {
    const t = trip({ ...base });
    t.hiddenGems = [
      { name: 'Beer Spa', description: 'x', address: 'x', latitude: 42.02, longitude: -3.75, category: 'experience', day: 1, audience: ['couples'] },
      { name: 'Zoo Day', description: 'x', address: 'x', latitude: 42.03, longitude: -3.75, category: 'family', day: 1, audience: ['family'] },
      { name: 'Ridge Walk', description: 'x', address: 'x', latitude: 42.04, longitude: -3.75, category: 'hike', day: 1 },
    ] as never;
    (t as { viewerPlus?: boolean }).viewerPlus = plus;
    return t;
  };

  it('lets a Plus traveller show only the gems for couples, and clear it again', () => {
    renderTrip(withGems(true));
    const block = () => within(screen.getByRole('region', { name: 'Gems on the way' }));
    fireEvent.click(block().getByRole('button', { name: 'Couples' }));
    expect(block().getByRole('button', { name: 'Couples' })).toHaveAttribute('aria-pressed', 'true');
    expect(block().getByText('Beer Spa')).toBeInTheDocument();
    expect(block().queryByText('Zoo Day')).toBeNull();
    fireEvent.click(block().getByRole('button', { name: 'Hike' }));
    expect(block().getByText('No gems like that today.')).toBeInTheDocument();
    fireEvent.click(block().getByRole('button', { name: 'Clear filters' }));
    expect(block().getByText('Zoo Day')).toBeInTheDocument();
  });

  it('shows the filters to a free traveller as a Plus feature', () => {
    renderTrip(withGems(false));
    const block = within(screen.getByRole('region', { name: 'Gems on the way' }));
    expect(block.getByRole('button', { name: 'Couples' })).toBeDisabled();
    // The Trip pass on this same page opens the filters too (launch review, 16 Dec): the link goes there.
    expect(block.getByRole('link', { name: 'Filter gems with the Trip pass' })).toHaveAttribute('href', '#trip-pass');
  });
});

describe('TripResultsPage: gems for every day (26 Nov)', () => {
  it('labels a gem with its kind and who it suits', () => {
    const t = trip({ ...base });
    t.hiddenGems = [{ name: 'Beer Spa Bernard', description: 'Bathe in warm beer', address: 'x', latitude: 42.02, longitude: -3.75, category: 'experience', day: 1, audience: ['couples', 'friends'] } as never];
    renderTrip(t);
    const card = within(within(screen.getByRole('region', { name: 'Gems on the way' })).getByRole('listitem'));
    expect(card.getByText('Experience')).toBeInTheDocument();
    expect(card.getByText('Couples')).toBeInTheDocument();
    expect(card.getByText('Friends')).toBeInTheDocument();
  });

  it('shows a Wikimedia photo through our server, with its author and licence (9 Dec QA)', () => {
    const t = trip({ ...base });
    const photoAttribution = { author: 'Anna Rossi', licence: 'CC BY-SA 4.0', pageUrl: 'https://commons.wikimedia.org/wiki/File:L.jpg' };
    t.hiddenGems = [{ name: 'Lerma', description: 'x', address: 'x', latitude: 42.02, longitude: -3.75, category: 'historic', day: 1, photoUrl: '/api/photos/commons/L.jpg', photoCredit: 'Wikimedia Commons', photoAttribution } as never];
    renderTrip(t);
    expect(screen.getByRole('img', { name: 'Lerma' }).getAttribute('src')).toMatch(/\/api\/photos\/commons\/L\.jpg$/);
    const card = within(within(screen.getByRole('region', { name: 'Gems on the way' })).getByRole('listitem'));
    expect(card.getByText(/Anna Rossi/)).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'CC BY-SA 4.0, Wikimedia Commons' })).toHaveAttribute('href', photoAttribution.pageUrl);
  });

  it('shows the gems the server gave each day, also on a day spent in one town', () => {
    const t = trip({ ...base, overnights: ['Burgos', 'Burgos'] } as never);
    t.hiddenGems = [
      { name: 'Road gem', description: 'x', address: 'x', latitude: 41, longitude: -3.7, category: 'nature', day: 1 } as never,
      { name: 'Town gem', description: 'x', address: 'x', latitude: 42.34, longitude: -3.7, category: 'historic', day: 2 } as never,
    ];
    renderTrip(t);
    const gems = () => screen.queryByRole('region', { name: 'Gems on the way' });
    expect(within(gems()!).getByText('Road gem')).toBeInTheDocument();
    expect(within(gems()!).queryByText('Town gem')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    expect(within(gems()!).getByText('Town gem')).toBeInTheDocument();
  });
});

describe('TripResultsPage', () => {
  it('hides a gem photo that fails to load instead of showing a broken image', () => {
    const t = trip({ ...base });
    t.hiddenGems = [{ ...t.hiddenGems![0], photoUrl: '/api/photos/image/x' }];
    renderTrip(t);
    const img = screen.getByRole('img', { name: 'Lerma' });
    fireEvent.error(img);
    expect(img).not.toBeVisible();
  });

  it('shows a tab for a day still being written, with a note instead of its text', () => {
    const t = trip({ ...base, planning: true });
    t.itinerary = t.itinerary.slice(0, 1);
    renderTrip(t);
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    expect(screen.getByRole('status')).toHaveTextContent('Writing day 2');
    expect(screen.queryByText('Drive north')).not.toBeInTheDocument();
  });

  it('offers to try again for a day that could not be written', () => {
    edits.key = 'k';
    const t = trip({ ...base, planning: false, failedDays: [2] });
    t.itinerary = t.itinerary.slice(0, 1);
    renderTrip(t);
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    edits.key = null;
    tripsGet.mockReset();
  });

  it('offers the activity book for the kids right on the trip (15 Dec)', () => {
    renderTrip(trip(base as never));
    expect(screen.getByRole('button', { name: 'Activity book for the kids' })).toBeInTheDocument();
  });

  it('shows the route and the first day by its towns', () => {
    renderTrip(trip({ ...base, stayTypes: ['campsite', 'hotel'] }));
    expect(screen.getByRole('heading', { level: 1, name: 'Madrid to Brussels' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Madrid to Burgos' })).toBeInTheDocument();
    expect(screen.getByText('Sleep in Burgos')).toBeInTheDocument();
  });

  it('keeps the nights in the last town when the trip has more days than legs', () => {
    const t = trip({ ...base });
    t.destination = 'Toledo';
    t.days = 3;
    t.stops = [stop('Madrid', 40.4, -3.7), stop('Toledo', 39.86, -4.02)];
    t.itinerary = [1, 2, 3].map((day) => ({ day, morning: slot('Walk', 'Toledo'), afternoon: slot('Museum', 'Toledo'), evening: slot('Dinner', 'Toledo') }));
    renderTrip(t);
    expect(screen.getByRole('heading', { name: 'Madrid to Toledo', level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    expect(screen.getByRole('heading', { name: 'A day in Toledo', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Sleep in Toledo')).toBeInTheDocument();
  });

  it('shows a free traveller three gems and says how many more Plus unlocks', () => {
    const t = trip({ ...base, gemsPerDay: 6 });
    t.hiddenGems = Array.from({ length: 6 }, (_, i) => ({ name: `Gem ${i}`, description: 'Nice.', address: 'Lerma', latitude: 42 + i / 100, longitude: -3.7, category: 'historic' }));
    t.lockedGems = 4;
    renderTrip(t);
    const gemBlock = screen.getByRole('region', { name: 'Gems on the way' });
    expect(within(gemBlock).getAllByText(/^Gem \d$/).length).toBeLessThanOrEqual(3);
    expect(screen.getByRole('heading', { name: '4 more gems are waiting on this route' })).toBeInTheDocument();
  });

  it('lets a traveller with a gift Trip pass unlock this trip with it (gift vouchers, 30 Nov)', async () => {
    auth.user = { tripPassCredits: 1 };
    const t = trip({ ...base, gemsPerDay: 6 });
    t.hiddenGems = Array.from({ length: 6 }, (_, i) => ({ name: `Gem ${i}`, description: 'Nice.', address: 'Lerma', latitude: 42 + i / 100, longitude: -3.7, category: 'historic' }));
    renderTrip(t);
    expect(screen.getByText('Gift Trip passes left: 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use my gift Trip pass on this trip' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/gifts/use-pass', { tripId: 't1' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Use my gift Trip pass on this trip' })).not.toBeInTheDocument());
    expect(auth.refreshUser).toHaveBeenCalled();
    auth.user = null;
  });

  it('follows the overnight town of each day from the plan', () => {
    const t = trip({ ...base, overnights: ['San Sebastián', 'Bordeaux'] });
    t.stops = [stop('Madrid', 40.4, -3.7), stop('Burgos', 42.3, -3.7), stop('San Sebastián', 43.3, -1.98), stop('Bordeaux', 44.84, -0.58)];
    renderTrip(t);
    expect(screen.getByRole('heading', { level: 2, name: 'Madrid to San Sebastián' })).toBeInTheDocument();
    expect(screen.getByText('Sleep in San Sebastián')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    expect(screen.getByRole('heading', { level: 2, name: 'San Sebastián to Bordeaux' })).toBeInTheDocument();
  });

  it('shows no gems on a day whose road has none, instead of repeating others', () => {
    const t = trip({ ...base });
    t.hiddenGems = [{ name: 'Far gem', description: 'x', address: 'x', latitude: 60, longitude: 20, category: 'nature' }];
    renderTrip(t);
    expect(screen.queryByText('Far gem')).toBeNull();
  });

  it('shows a gem next to an overnight town on one day only', () => {
    const t = trip({ ...base });
    t.hiddenGems = [{ name: 'Burgos gem', description: 'x', address: 'x', latitude: 42.4, longitude: -3.65, category: 'nature' }];
    renderTrip(t);
    const inGems = () => { const b = screen.queryByRole('region', { name: 'Gems on the way' }); return b ? within(b).queryAllByText('Burgos gem').length : 0; };
    const day1 = inGems();
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    const day2 = inGems();
    expect(day1 + day2).toBe(1);
  });

  it('shows what each day costs and the estimated total of the trip', () => {
    const t = trip({ ...base, vehicle: 'campervan' } as never);
    t.costs = {
      updated: '2026-11-22',
      overnight: 35,
      legs: [
        { fuel: 41, tolls: 0, vignettes: [], warnings: [], total: 41 },
        { fuel: 80, tolls: 22, vignettes: [{ country: 'AT', label: 'Austrian 10-day vignette', price: 12.8 }], warnings: ['France: many cities need a Crit’Air sticker.'], total: 114.8 },
      ],
    };
    renderTrip(t);
    const day = screen.getByRole('region', { name: 'Costs of day 1' });
    expect(within(day).getByText('Diesel')).toBeInTheDocument();
    expect(within(day).getByText('€41')).toBeInTheDocument();
    expect(within(day).getByText('Campsite tonight')).toBeInTheDocument();
    expect(within(day).getByText('Estimate, prices of 22 Nov 2026')).toBeInTheDocument();
    // The whole trip's cost as the first stat tile of the head (10 Dec), still marked as an estimate.
    const total = screen.getByText('Whole trip').parentElement!;
    expect(total).toHaveTextContent('€191');
    expect(total).toHaveTextContent('Estimate');
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    const day2 = screen.getByRole('region', { name: 'Costs of day 2' });
    expect(within(day2).getByText('Austrian 10-day vignette 2027')).toBeInTheDocument();
    expect(within(day2).getByText('France: many cities need a Crit’Air sticker.')).toBeInTheDocument();
  });

  it('lets the planner of the trip hide a gem and add a rest day, without planning again', async () => {
    edits.key = 'k';
    const t = trip({ ...base });
    t.hiddenGems = [{ name: 'Lerma', description: 'Ducal square.', address: 'Lerma', latitude: 42.02, longitude: -3.75, category: 'historic', placeId: 'pl1' }];
    edits.sendEdit.mockResolvedValueOnce({ ...t, planner: { ...t.planner, hiddenGems: ['pl1'] } });
    renderTrip(t);
    fireEvent.click(screen.getByRole('button', { name: 'Hide Lerma' }));
    await waitFor(() => expect(edits.sendEdit).toHaveBeenCalledWith('t1', { type: 'hideGem', placeId: 'pl1' }));
    expect(await screen.findByRole('button', { name: 'Show 1 hidden gem' })).toBeInTheDocument();
    edits.sendEdit.mockResolvedValueOnce(t);
    fireEvent.click(screen.getByRole('button', { name: 'Add a rest day here' }));
    await waitFor(() => expect(edits.sendEdit).toHaveBeenCalledWith('t1', { type: 'restDay', afterDay: 1 }));
    edits.key = null;
    tripsGet.mockReset();
  });

  it('shows each real gem with its Google rating as proof', () => {
    const t = trip({ ...base });
    t.hiddenGems = [{ name: 'Lerma', description: 'Ducal square.', address: 'Lerma', latitude: 42.02, longitude: -3.75, category: 'historic', placeId: 'pl1', rating: 4.7, reviews: 622 }];
    renderTrip(t);
    expect(screen.getByText('Real place, rated 4.7 by 622 Google reviewers')).toBeInTheDocument();
  });

  it('lets the signed-in owner change the trip on another device (no edit key here)', () => {
    edits.key = null;
    tripsGet.mockReset();
    renderTrip({ ...trip({ ...base }), yours: true });
    expect(screen.getByRole('button', { name: 'Add a rest day here' })).toBeInTheDocument();
  });

  it('shows tonight\'s stays with their price a night and a link to book, without opening anything', () => {
    stays.list = [
      { id: 'c1', name: 'Camping Lerma', type: 'campsite', rating: 4.2, pricePerNight: 22, imageUrl: null, address: 'Lerma', latitude: 42, longitude: -3.7, affiliateUrl: 'https://www.booking.com/x?aid=1' },
      { id: 'c2', name: 'Camping Burgos', type: 'campsite', rating: 4.6, pricePerNight: 32, imageUrl: null, address: 'Burgos', latitude: 42.3, longitude: -3.7, affiliateUrl: 'https://www.booking.com/y?aid=1' },
    ];
    renderTrip(trip({ ...base }));
    const tonight = screen.getByRole('list', { name: 'Stays tonight' });
    const first = within(tonight).getAllByRole('listitem')[0];
    expect(first).toHaveTextContent('Camping Burgos');
    expect(first).toHaveTextContent('About €32 a night');
    // Through RoamGem's server, which adds the affiliate id and counts the click.
    const href = within(first).getByRole('link', { name: 'Check prices for Camping Burgos' }).getAttribute('href')!;
    expect(href).toMatch(/\/track\/go\/booking\?/);
    expect(new URLSearchParams(href.split('?')[1]).get('to')).toBe('https://www.booking.com/y?aid=1');
    stays.list = [];
  });

  it('shows the photo of a stay tonight when Google has one', () => {
    stays.list = [{ id: 'h1', name: 'Hotel Cardeña', type: 'hotel', rating: 4.5, pricePerNight: 110, imageUrl: '/api/photos/image/abc', address: 'Burgos', latitude: 42.3, longitude: -3.7, affiliateUrl: 'https://www.booking.com/z' }];
    renderTrip(trip({ ...base }));
    const img = within(screen.getByRole('list', { name: 'Stays tonight' })).getByRole('img', { name: 'Hotel Cardeña' });
    expect(img.getAttribute('src')).toMatch(/\/api\/photos\/image\/abc$/);
    stays.list = [];
  });

  it('offers campsites on Pitchup in tonight\'s country, and a campervan to rent for a campervan trip', () => {
    const t = trip({ ...base, vehicle: 'campervan', legs: [{ km: 245, hours: 2.5, countries: [{ code: 'ES', km: 245 }] }] } as never);
    renderTrip(t);
    const pitchup = screen.getByRole('link', { name: 'Campsites in Spain on Pitchup' }).getAttribute('href')!;
    expect(new URLSearchParams(pitchup.split('?')[1]).get('to')).toBe('https://www.pitchup.com/campsites/spain/');
    expect(screen.getByRole('heading', { name: 'No campervan of your own?' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Campervans on Roadsurfer' }).getAttribute('href')).toMatch(/\/track\/go\/roadsurfer\?/);
    expect(screen.queryByRole('heading', { name: 'Need a car?' })).toBeNull();
  });

  it('links things to do in tonight\'s town on GetYourGuide', () => {
    renderTrip(trip({ ...base }));
    const gyg = screen.getByRole('link', { name: 'Things to do in Burgos' }).getAttribute('href')!;
    expect(new URLSearchParams(gyg.split('?')[1]).get('to')).toBe('https://www.getyourguide.com/s/?q=Burgos');
  });

  it('links walks near tonight\'s town on Google Maps, not as a partner link', () => {
    renderTrip(trip({ ...base }));
    const walk = screen.getByRole('link', { name: 'Walks and hikes near Burgos' });
    expect(walk.getAttribute('href')).toBe('https://www.google.com/maps/search/?api=1&query=hiking%20trails%20near%20Burgos');
    expect(walk.getAttribute('rel')).not.toMatch(/sponsored/);
  });

  it('someone opening a shared trip copies it to change it; the owner does not see the button', async () => {
    api.post.mockResolvedValueOnce({ data: { tripId: 't2', editKey: 'k2' } } as never);
    const { unmount } = renderTrip(trip({ ...base, pass: true } as never));
    fireEvent.click(screen.getByRole('button', { name: 'Copy this trip' }));
    await waitFor(() => expect(edits.saveEditKey).toHaveBeenCalledWith('t2', 'k2'));
    expect(api.post).toHaveBeenCalledWith('/trips/t1/copy');
    unmount();

    edits.key = 'k';
    renderTrip(trip({ ...base }));
    expect(screen.queryByRole('button', { name: 'Copy this trip' })).toBeNull();
    edits.key = null;
    tripsGet.mockReset();
  });

  it('shows what the toll-free route saves; Plus switches to it in one tap', async () => {
    const t = trip({ ...base });
    t.costs = { updated: '2026-11-22', overnight: 35, legs: [{ fuel: 41, tolls: 30, vignettes: [], warnings: [], total: 71 }], cheaper: { tollFree: true, using: false, saves: 58, extraHours: 1.7, extraKm: 40 } };
    const { unmount } = renderTrip(t);
    let box = screen.getByRole('region', { name: 'Cheapest route' });
    expect(within(box).getByText('Skip the toll roads and save about €58')).toBeInTheDocument();
    expect(within(box).getByText('About 1 h 40 min longer, 40 km more.')).toBeInTheDocument();
    // The €4.99 Trip pass includes it (tripEdits.ts): it comes first, Plus second (31 Dec).
    expect(within(box).getByText('The Trip pass (€4.99) switches this trip to the toll-free route in one tap. Plus does it for every trip.')).toBeInTheDocument();
    expect(within(box).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Trip pass · €4.99', '#trip-pass'], ['See Plus', '/pricing']]);
    expect(within(box).queryByRole('button')).toBeNull();
    unmount();

    sub.isPremium = true;
    edits.key = 'k';
    edits.sendEdit.mockResolvedValueOnce(t);
    renderTrip(t);
    box = screen.getByRole('region', { name: 'Cheapest route' });
    fireEvent.click(within(box).getByRole('button', { name: 'Use the toll-free route' }));
    await waitFor(() => expect(edits.sendEdit).toHaveBeenCalledWith('t1', { type: 'route' }));
    sub.isPremium = false;
    edits.key = null;
    tripsGet.mockReset();
  });

  it('keeps the printable PDF for Plus', () => {
    renderTrip(trip({ ...base }));
    expect(screen.queryByRole('button', { name: 'Download PDF' })).toBeNull();
    expect(screen.getByRole('link', { name: 'PDF with the Trip pass' })).toHaveAttribute('href', '#trip-pass');
  });

  it('offers the Trip pass on a trip, and a trip with a pass shows everything', () => {
    const t = trip({ ...base });
    t.hiddenGems = Array.from({ length: 6 }, (_, i) => ({ name: `Gem ${i}`, description: 'Nice.', address: 'Lerma', latitude: 42 + i / 100, longitude: -3.7, category: 'historic' }));
    const { unmount } = renderTrip(t);
    expect(screen.getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' })).toBeInTheDocument();
    unmount();
    renderTrip({ ...t, lockedGems: 0, planner: { ...t.planner!, pass: true } });
    expect(screen.queryByRole('button', { name: /Trip pass/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Every gem with Plus' })).toBeNull();
  });

  it('shows no change buttons to someone who did not plan the trip', () => {
    edits.key = null;
    tripsGet.mockReset();
    renderTrip(trip({ ...base }));
    expect(screen.queryByRole('button', { name: 'Add a rest day here' })).toBeNull();
  });

  it('shows no gems and no Plus prompt when gems are switched off', () => {
    renderTrip(trip({ ...base, gemsEnabled: false, stayTypes: ['hotel'] }));
    expect(screen.queryByText(/gem/i)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Every gem with Plus' })).toBeNull();
  });

  it('still offers the Trip pass, for the route and the PDF, on a trip without gems (launch review, 16 Dec)', () => {
    renderTrip(trip({ ...base, gemsEnabled: false, stayTypes: ['hotel'] }));
    const pass = screen.getByRole('region', { name: 'The cheapest route and the PDF' });
    expect(pass).toHaveAttribute('id', 'trip-pass');
    expect(within(pass).getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PDF with the Trip pass' })).toHaveAttribute('href', '#trip-pass');
  });

  it('a trip that is not kept points at the Trip pass on the page, also without gems', () => {
    const t = trip({ ...base, gemsEnabled: false, stayTypes: ['hotel'] });
    renderTrip({ ...t, notKept: true });
    expect(screen.getByRole('link', { name: 'Keep it with a Trip pass (€4.99)' })).toHaveAttribute('href', '#trip-pass');
  });

  it('offers to email the trip and, without an account, to save it', () => {
    auth.user = null;
    renderTrip(trip({ ...base }));
    expect(screen.getByLabelText('Email me this trip')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Save this trip' })).toHaveAttribute('href', '/signup?next=%2Ftrips%2Ft1');
  });

  it('offers one booking button per chosen stay type', () => {
    renderTrip(trip({ ...base, stayTypes: ['holiday_home'] }));
    expect(screen.getByRole('link', { name: 'Holiday homes' }).getAttribute('href')).toMatch(/\/track\/go\/vrbo\?/);
    expect(screen.queryByRole('link', { name: /^Hotels/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Campsites/ })).toBeNull();
  });
});

describe('TripResultsPage: the day as a timeline and the Trip pass by the locked gems (10 Dec)', () => {
  it('lists the day in order: the start, the gems on the road, then the night, with the day\'s two actions', () => {
    renderTrip(trip({ ...base }));
    const steps = within(screen.getByRole('list', { name: 'Your day, in order' })).getAllByRole('listitem');
    expect(steps.map((li) => li.textContent)).toEqual(['StartMadrid', 'gemLermaHistory', 'tonightBurgos']);
    const start = screen.getByRole('link', { name: /^Start this day\W+Navigate in Google Maps$/ });
    expect(start.getAttribute('href')).toMatch(/google\.com\/maps/);
    expect(start.getAttribute('href')).toContain('Lerma');
    expect(screen.getByRole('link', { name: 'Choose where to sleep' })).toHaveAttribute('href', '#day-sleep');
    // The last day ends the trip: no night to choose.
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    const last = within(screen.getByRole('list', { name: 'Your day, in order' })).getAllByRole('listitem');
    expect(last.map((li) => li.textContent)).toEqual(['StartBurgos', 'EndBrusselsThe trip ends here.']);
    expect(screen.queryByRole('link', { name: 'Choose where to sleep' })).toBeNull();
  });

  it('shows the picked stay as the night of the timeline', () => {
    stays.list = [{ id: 'h1', name: 'Hotel Cardeña', type: 'hotel', rating: 4.5, pricePerNight: 110, imageUrl: null, address: 'Burgos', latitude: 42.3, longitude: -3.7, affiliateUrl: 'https://www.booking.com/z' }];
    renderTrip(trip({ ...base }));
    fireEvent.click(screen.getByRole('button', { name: 'More stays' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Choose for tonight' }));
    const night = within(screen.getByRole('list', { name: 'Your day, in order' })).getAllByRole('listitem').slice(-1)[0];
    expect(night).toHaveTextContent('Your choice: Hotel Cardeña');
    stays.list = [];
  });

  it('offers the Trip pass right after the day\'s gems, saying how many more wait on the route', () => {
    const t = trip({ ...base });
    t.lockedGems = 12;
    renderTrip(t);
    const pass = screen.getByRole('region', { name: '12 more gems are waiting on this route' });
    expect(within(pass).getByText('Open them all, the toll-free route and the PDF for this trip.')).toBeInTheDocument();
    expect(within(pass).getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' })).toBeInTheDocument();
    expect(within(pass).getByText('You pay once. No subscription, no account needed.')).toBeInTheDocument();
    expect(pass).toHaveAttribute('id', 'trip-pass');
    const gems = screen.getByRole('region', { name: 'Gems on the way' });
    const plan = screen.getByRole('heading', { level: 3, name: 'The day' });
    expect(gems.compareDocumentPosition(pass) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pass.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows a tile per locked gem with its kind, day and rating, and a drawn picture instead of the place (31 Dec)', () => {
    const t = trip({ ...base });
    t.lockedGems = 3;
    t.lockedTeasers = [{ category: 'viewpoint', day: 1, rating: 4.8 }, { category: 'historic', day: 2, rating: 5 }, { category: 'other' }];
    const { unmount } = renderTrip(t);
    const list = within(screen.getByRole('region', { name: '3 more gems are waiting on this route' })).getByRole('list', { name: 'Still locked on this route' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['ViewpointDay 1Rated 4.8 on Google', 'HistoryDay 2Rated 5.0 on Google', 'Gem']);
    expect(list.querySelector('img')).toBeNull();
    unmount();
    renderTrip({ ...t, lockedTeasers: undefined });
    expect(screen.queryByRole('list', { name: 'Still locked on this route' })).toBeNull();
  });

  it('heads the vehicle, days and dates above the route, with the checked gems as a stat', () => {
    const t = trip({ ...base, vehicle: 'campervan' } as never);
    t.lockedGems = 2;
    renderTrip(t);
    expect(screen.getByText('Campervan · 2 days · 4 June – 6 June')).toBeInTheDocument();
    expect(screen.getByText('Checked gems').parentElement).toHaveTextContent('3');
    expect(screen.getByText('Drive', { selector: 'dt' }).parentElement).toHaveTextContent('1,580 km');
  });
});

describe('TripResultsPage booking clicks', () => {
  it('sends a booking click through the server, which counts it and adds the affiliate id', () => {
    renderTrip(trip({ ...base, stayTypes: ['hotel'] }));
    const href = screen.getByRole('link', { name: 'Hotels' }).getAttribute('href')!;
    expect(href).toMatch(/\/track\/go\/booking\?/);
    expect(new URLSearchParams(href.split('?')[1]).get('trip')).toBe('t1');
  });

  it('books every night in the same town as one stay, with its dates filled in', () => {
    const t = trip({ ...base, stayTypes: ['hotel'], overnights: ['Burgos', 'Burgos', 'Brussels'] } as never);
    t.days = 3;
    t.endDate = '2026-06-07';
    t.itinerary = [...t.itinerary, { ...t.itinerary[1], day: 3 }];
    renderTrip(t);
    const to = () => new URL(new URLSearchParams(screen.getByRole('link', { name: 'Hotels' }).getAttribute('href')!.split('?')[1]).get('to')!);
    expect(to().searchParams.get('ss')).toBe('Burgos');
    expect(to().searchParams.get('checkin')).toBe('2026-06-04');
    expect(to().searchParams.get('checkout')).toBe('2026-06-06');
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    expect(to().searchParams.get('checkin')).toBe('2026-06-04');
    expect(to().searchParams.get('checkout')).toBe('2026-06-06');
  });

  it('books stays for the whole group, two adults when an older trip has no group size', () => {
    const { unmount } = renderTrip(trip({ ...base, stayTypes: ['hotel', 'holiday_home'], travellers: 4 } as never));
    const to = (name: string) => new URL(new URLSearchParams(screen.getByRole('link', { name }).getAttribute('href')!.split('?')[1]).get('to')!);
    expect(to('Hotels').searchParams.get('group_adults')).toBe('4');
    expect(to('Hotels').searchParams.get('no_rooms')).toBe('2');
    expect(to('Holiday homes').searchParams.get('adults')).toBe('4');
    unmount();
    renderTrip(trip({ ...base, stayTypes: ['hotel'] }));
    expect(to('Hotels').searchParams.get('group_adults')).toBe('2');
  });

  it('offers a rental car to a car trip as a small note after the day plan, with the dates and partner links', () => {
    renderTrip(trip({ ...base, travellers: 6 } as never));
    const block = screen.getByRole('region', { name: 'Need a car?' });
    expect(block).toHaveTextContent('Rent one in Madrid from Thu 4 June to Sat 6 June.');
    // Below the day plan, not above the traveller's gems.
    const plan = screen.getByRole('heading', { level: 3, name: 'The day' });
    expect(plan.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Car classes' })).toBeNull();
    const compare = within(block).getByRole('link', { name: 'Compare cars on DiscoverCars' });
    expect(compare.getAttribute('href')).toMatch(/\/track\/go\/discovercars\?/);
    expect(compare).toHaveAttribute('rel', 'noopener noreferrer sponsored');
    expect(within(block).getByRole('link', { name: 'Localrent' }).getAttribute('href')).toMatch(/\/track\/go\/localrent\?/);
  });

  it('shows "Choose your rental car" with pickup, drop-off, dates, classes and a one-way warning for a rental-car trip', () => {
    renderTrip(trip({ ...base, vehicle: 'car', rental: 'car', travellers: 4 } as never));
    const block = screen.getByRole('region', { name: 'Choose your rental car' });
    expect(block).toHaveTextContent('Pick upMadridThu 4 June');
    expect(block).toHaveTextContent('Drop offBrusselsSat 6 June');
    expect(within(block).getByRole('note')).toHaveTextContent(/One-way rental/);
    const classes = within(within(block).getByRole('list', { name: 'Car classes' })).getAllByRole('listitem');
    expect(classes.map((c) => c.querySelector('span')!.textContent)).toEqual(['Small car', 'Compact car', 'SUV or estate']);
    expect(classes[1]).toHaveTextContent('Fits your 4 travellers');
    for (const c of classes) expect(c).toHaveTextContent('Price on the rental site for your dates');
    expect(block.textContent).not.toMatch(/€\s?\d/);
    // Rentalcars.com earned nothing and is gone (25 Dec): DiscoverCars and Localrent only.
    expect(within(block).getAllByRole('link').map((a) => a.textContent)).toEqual(['Compare cars on DiscoverCars', 'Localrent']);
    expect(block).not.toHaveTextContent(/rentalcars/i);
    // The page's partner-link note follows the block.
    const note = screen.getByText(/Some links are partner links/);
    expect(block.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The trip's head points to it.
    expect(screen.getByRole('link', { name: 'Your rental' })).toHaveAttribute('href', '#rental');
    expect(screen.queryByRole('region', { name: 'Need a car?' })).toBeNull();
  });

  it('shows campervan sizes for a rental-campervan trip, and no one-way warning on a round trip', () => {
    const t = trip({ ...base, vehicle: 'campervan', rental: 'campervan', travellers: 2 } as never);
    t.stops = [t.stops[0], t.stops[1], { ...t.stops[0] }];
    renderTrip(t);
    const block = screen.getByRole('region', { name: 'Choose your rental campervan' });
    expect(within(block).getAllByRole('listitem').map((c) => c.querySelector('span')!.textContent)).toEqual(['Camper van', 'Family camper van', 'Motorhome']);
    expect(block).toHaveTextContent('Drop offMadrid');
    expect(within(block).queryByRole('note')).toBeNull();
    expect(within(block).getByRole('link', { name: 'Campervans on Indie Campers' }).getAttribute('href')).toMatch(/\/track\/go\/indiecampers\?/);
  });

  it('offers tickets for the sights through Tiqets', () => {
    renderTrip(trip({ ...base }));
    expect(screen.getByRole('link', { name: 'Tickets for sights in Burgos' }).getAttribute('href')).toMatch(/\/track\/go\/tiqets\?/);
  });

  it('offers travel insurance from SafetyWing through the partner link', () => {
    renderTrip(trip({ ...base }));
    expect(screen.getByRole('heading', { name: 'Travel insurance' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Insurance from SafetyWing' }).getAttribute('href')).toMatch(/\/track\/go\/safetywing\?/);
  });

  it('suggests mobile data only when the road leaves free EU roaming', () => {
    const legs = (codes: string[]) => codes.map((code) => ({ km: 300, hours: 3, countries: [{ code, km: 300 }] }));
    const { unmount } = renderTrip(trip({ ...base, legs: legs(['ES', 'FR']) }));
    expect(screen.queryByRole('heading', { name: 'Mobile data' })).not.toBeInTheDocument();
    unmount();
    renderTrip(trip({ ...base, legs: legs(['FR', 'CH']) }));
    expect(screen.getByRole('heading', { name: 'Mobile data' })).toBeInTheDocument();
    expect(screen.getByText(/Switzerland/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'eSIM from Airalo' }).getAttribute('href')).toMatch(/\/track\/go\/airalo\?/);
  });

  it('books the last nights of a trip in the same town as one stay too', () => {
    const t = trip({ ...base, stayTypes: ['hotel'], overnights: ['Madrid', 'Burgos', 'Burgos'] } as never);
    t.days = 3;
    t.endDate = '2026-06-07';
    t.itinerary = [...t.itinerary, { ...t.itinerary[1], day: 3 }];
    renderTrip(t);
    const to = () => new URL(new URLSearchParams(screen.getByRole('link', { name: 'Hotels' }).getAttribute('href')!.split('?')[1]).get('to')!);
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    expect([to().searchParams.get('checkin'), to().searchParams.get('checkout')]).toEqual(['2026-06-05', '2026-06-07']);
    fireEvent.click(screen.getByRole('button', { name: 'Day 3' }));
    expect([to().searchParams.get('checkin'), to().searchParams.get('checkout')]).toEqual(['2026-06-05', '2026-06-07']);
  });

  // Launch QA 9 Dec (S11): a December trip to Geiranger used roads that are closed in winter.
  it('warns when the route uses a seasonal road that is closed on the trip dates', () => {
    const t = trip({ ...base });
    t.roadClosures = [{ id: 'gamle-strynefjellsvegen', name: 'Gamle Strynefjellsvegen (Fv258)', open: [6, 9] }];
    renderTrip(t);
    const note = screen.getByRole('note', { name: 'Seasonal road closed' });
    expect(note).toHaveTextContent('Gamle Strynefjellsvegen (Fv258)');
    expect(note).toHaveTextContent(/June.*September/);
  });

  it('shows no road warning when nothing is closed', () => {
    renderTrip(trip({ ...base }));
    expect(screen.queryByRole('note', { name: 'Seasonal road closed' })).not.toBeInTheDocument();
  });
});

describe('TripResultsPage: rating gems after the visit (12 Dec)', () => {
  const rated = () => {
    const t = trip({ ...base });
    t.hiddenGems = [
      { placeId: 'p-lerma', name: 'Lerma', description: 'x', address: 'x', latitude: 42.02, longitude: -3.75, category: 'historic', day: 1 },
      { placeId: 'p-new', name: 'Covarrubias', description: 'x', address: 'x', latitude: 42.06, longitude: -3.52, category: 'historic', day: 1 },
    ] as never;
    return t;
  };

  it('asks the server about the trip\'s gems, shows what travellers say, and asks "Been there?" only where it may', async () => {
    ratings.getGemRatings.mockResolvedValue({
      'p-lerma': { count: 12, recommendPct: 92, notes: [], mine: null, canRate: true },
      'p-new': { count: 1, recommendPct: null, notes: [], mine: null, canRate: false },
    });
    renderTrip(rated());
    await waitFor(() => expect(ratings.getGemRatings).toHaveBeenCalledWith(['p-lerma', 'p-new'], 't1'));
    const cards = within(screen.getByRole('region', { name: 'Gems on the way' })).getAllByRole('listitem');
    const lerma = within(cards.find((c) => within(c).queryByText('Lerma'))!);
    expect(await lerma.findByText('12 travellers: 92% recommend')).toBeInTheDocument();
    expect(lerma.getByRole('group', { name: 'Been there? Rate Lerma' })).toBeInTheDocument();
    const fresh = within(cards.find((c) => within(c).queryByText('Covarrubias'))!);
    expect(fresh.queryByText(/travellers:/)).toBeNull();
    expect(fresh.queryByRole('group', { name: /Been there/ })).toBeNull();
    ratings.getGemRatings.mockResolvedValue({});
  });
});

// Live check 22 Dec: the owner's page said 9 gems ("6 more waiting"); a reload minutes later said 18.
describe('TripResultsPage keeps the gem count fresh while gems are still being added', () => {
  it('asks again every 10 s until the server says the gems are in, then stops', async () => {
    vi.useFakeTimers();
    try {
      const t = { ...trip({ ...base, planning: false } as never), lockedGems: 6, gemsFilling: true } as GeneratedTrip;
      tripsGet.mockReset();
      tripsGet.mockResolvedValueOnce({ data: { ...t, lockedGems: 9, gemsFilling: true } }).mockResolvedValue({ data: { ...t, lockedGems: 15, gemsFilling: false } });
      renderTrip(t);
      expect(screen.getByText('6 more gems are waiting on this route')).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(tripsGet).toHaveBeenCalledTimes(1);
      expect(screen.getByText('9 more gems are waiting on this route')).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(screen.getByText('15 more gems are waiting on this route')).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(tripsGet).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives up after 3 minutes', async () => {
    vi.useFakeTimers();
    try {
      const t = { ...trip({ ...base, planning: false } as never), lockedGems: 6, gemsFilling: true } as GeneratedTrip;
      tripsGet.mockReset();
      tripsGet.mockResolvedValue({ data: t });
      renderTrip(t);
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expect(tripsGet).toHaveBeenCalledTimes(18);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('TripResultsPage: the Trip pass bar and the consent after the click (25 Dec: 890 visits, 45 saw the pass, 0 reached Stripe)', () => {
  const gems = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Gem ${i}`, description: 'Nice.', address: 'Lerma', latitude: 42 + i / 100, longitude: -3.7, category: 'historic' as const }));
  const locked = (n: number) => { const t = trip({ ...base }); t.hiddenGems = gems(3); t.lockedGems = n; return t; };
  const barButton = () => screen.queryByRole('button', { name: 'Trip pass · €4.99' });
  const passCalls = () => api.post.mock.calls.filter((c) => c[0] === '/stripe/trip-pass');

  it('shows the bar to a free viewer with locked gems: the real count and the real price', () => {
    renderTrip(locked(11));
    expect(screen.getByText('11 more gems on this route')).toBeInTheDocument();
    expect(barButton()).toBeInTheDocument();
  });

  it('shows no bar with Plus, with a pass on this trip, with nothing locked, or on a trip without gems', () => {
    sub.isPremium = true;
    const plus = renderTrip(locked(11));
    expect(barButton()).toBeNull();
    plus.unmount();
    sub.isPremium = false;
    const t = locked(11);
    const paid = renderTrip({ ...t, lockedGems: 0, planner: { ...t.planner!, pass: true } });
    expect(barButton()).toBeNull();
    paid.unmount();
    const none = renderTrip(locked(0));
    expect(barButton()).toBeNull();
    none.unmount();
    renderTrip(trip({ ...base, gemsEnabled: false, stayTypes: ['hotel'] }));
    expect(barButton()).toBeNull();
  });

  it('a tap on the bar goes to the Trip pass block; no checkout starts', () => {
    api.post.mockClear();
    renderTrip(locked(11));
    const into = vi.fn();
    (document.getElementById('trip-pass') as HTMLElement).scrollIntoView = into;
    fireEvent.click(barButton()!);
    expect(into).toHaveBeenCalled();
    expect(passCalls()).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the buy button is active from the start; a click without the tick sends NO checkout and asks for it', async () => {
    api.post.mockClear();
    renderTrip(locked(11));
    const pass = screen.getByRole('region', { name: '11 more gems are waiting on this route' });
    const buy = within(pass).getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' }) as HTMLButtonElement;
    expect(buy.disabled).toBe(false);
    fireEvent.click(buy);
    await Promise.resolve();
    expect(passCalls()).toEqual([]);
    const step = screen.getByRole('dialog', { name: 'One step before payment' });
    const box = within(step).getByRole('checkbox', { name: /I want Plus or the Trip pass to start right away, and I know that my 14-day right of withdrawal then ends\./ });
    expect(box).not.toBeChecked();
    expect(within(step).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    const next = within(step).getByRole('button', { name: 'Continue to payment' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(next);
    await Promise.resolve();
    expect(passCalls()).toEqual([]);
  });

  it('after the tick, "Continue to payment" starts the same checkout as before, once', async () => {
    api.post.mockClear();
    edits.key = 'k';
    api.post.mockImplementation(async (url: unknown) => ({ data: url === '/stripe/trip-pass' ? { url: '#paid' } : { ok: true } }) as never);
    renderTrip(locked(11));
    fireEvent.click(screen.getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' }));
    const step = screen.getByRole('dialog', { name: 'One step before payment' });
    fireEvent.click(within(step).getByRole('checkbox'));
    fireEvent.click(within(step).getByRole('button', { name: 'Continue to payment' }));
    await waitFor(() => expect(passCalls().length).toBe(1));
    expect(passCalls()[0]).toEqual(['/stripe/trip-pass', { tripId: 't1', consent: true }]);
    expect(api.post.mock.calls.some((c) => String(c[0]).endsWith('/copy'))).toBe(false);
    api.post.mockImplementation(async () => ({ data: { ok: true } }));
    edits.key = null;
  });

  it('on someone else\'s trip the pass is bought for the buyer\'s own copy, so everything it promises works; no second copy', async () => {
    api.post.mockClear();
    edits.saveEditKey.mockClear();
    api.post.mockImplementation(async (url: unknown) => {
      if (url === '/trips/t1/copy') return { data: { tripId: 't2', editKey: 'k2' } } as never;
      if (url === '/stripe/trip-pass') throw new Error('not now');
      return { data: { ok: true } } as never;
    });
    renderTrip(locked(11));
    fireEvent.click(screen.getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' }));
    const step = screen.getByRole('dialog', { name: 'One step before payment' });
    fireEvent.click(within(step).getByRole('checkbox'));
    fireEvent.click(within(step).getByRole('button', { name: 'Continue to payment' }));
    await waitFor(() => expect(passCalls().length).toBe(1));
    await waitFor(() => expect((within(step).getByRole('button', { name: 'Continue to payment' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(step).getByRole('button', { name: 'Continue to payment' }));
    await waitFor(() => expect(passCalls().length).toBe(2));
    expect(passCalls()).toEqual(Array.from({ length: 2 }, () => ['/stripe/trip-pass', { tripId: 't2', consent: true }]));
    expect(api.post.mock.calls.filter((c) => c[0] === '/trips/t1/copy')).toHaveLength(1);
    expect(edits.saveEditKey).toHaveBeenCalledWith('t2', 'k2');
    api.post.mockImplementation(async () => ({ data: { ok: true } }));
  });

  it('closing the step sends nothing, and the button opens it again', async () => {
    api.post.mockClear();
    renderTrip(locked(11));
    const buy = screen.getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' });
    fireEvent.click(buy);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(passCalls()).toEqual([]);
    fireEvent.click(buy);
    expect(screen.getByRole('dialog', { name: 'One step before payment' })).toBeInTheDocument();
  });

  it('counts offer_open on the tick, as before, and on a tap on the bar; opening the step alone counts nothing', async () => {
    const { resetFunnelForTest } = await import('@/lib/funnel');
    const beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    resetFunnelForTest();
    // The page's own view beacon (trip_view, 25 Dec) is not an offer.
    const offers = async () => (await sentBodies(beacon)).filter((b) => b.step !== 'trip_view');
    const first = renderTrip(locked(11));
    fireEvent.click(screen.getByRole('button', { name: 'Get the Trip pass for this trip, €4.99' }));
    expect(await offers()).toEqual([]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox'));
    expect(await offers()).toMatchObject([{ step: 'offer_open', product: 'trip_pass' }]);
    first.unmount();
    resetFunnelForTest();
    beacon.mockClear();
    renderTrip(locked(11));
    (document.getElementById('trip-pass') as HTMLElement).scrollIntoView = vi.fn();
    fireEvent.click(barButton()!);
    expect(await offers()).toMatchObject([{ step: 'offer_open', product: 'trip_pass' }]);
    resetFunnelForTest();
    delete (navigator as { sendBeacon?: unknown }).sendBeacon;
  });
});

// 25 Dec: ~150 ad visits a day land on a trip page and nobody buys. Did they leave at once or read?
describe('TripResultsPage: engagement steps (25 Dec)', () => {
  async function withBeacon(run: (beacon: ReturnType<typeof vi.fn>) => Promise<void>) {
    const { resetFunnelForTest } = await import('@/lib/funnel');
    const beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    resetFunnelForTest();
    try {
      await run(beacon);
    } finally {
      resetFunnelForTest();
      delete (navigator as { sendBeacon?: unknown }).sendBeacon;
    }
  }
  const stepsOf = async (beacon: ReturnType<typeof vi.fn>) => (await sentBodies(beacon)).map((b) => b.step);

  it('counts the view once the trip is on the page, then 10 and 30 seconds of staying', async () => {
    await withBeacon(async (beacon) => {
      vi.useFakeTimers();
      try {
        const view = renderTrip(trip({ ...base }));
        expect(beacon).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(10_000);
        expect(beacon).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(20_000);
        expect(beacon).toHaveBeenCalledTimes(3);
        view.unmount();
      } finally {
        vi.useRealTimers();
      }
      const bodies = await sentBodies(beacon);
      expect(bodies.map((b) => b.step)).toEqual(['trip_view', 'stay_10s', 'stay_30s']);
      for (const b of bodies) expect(b).toMatchObject({ product: 'trip_pass', signedIn: false });
      expect(JSON.stringify(bodies)).not.toContain('t1');
    });
  });

  it('counts scroll_half when the visitor scrolled half of the page', async () => {
    await withBeacon(async (beacon) => {
      renderTrip(trip({ ...base }));
      Object.defineProperty(document.documentElement, 'scrollHeight', { value: 6000, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
      Object.defineProperty(window, 'scrollY', { value: 2500, configurable: true });
      fireEvent.scroll(window);
      fireEvent.scroll(window);
      expect(await stepsOf(beacon)).toEqual(['trip_view', 'scroll_half']);
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
      delete (document.documentElement as { scrollHeight?: unknown }).scrollHeight;
    });
  });

  it('counts no view while the trip is still loading, nor when it does not exist', async () => {
    await withBeacon(async (beacon) => {
      tripsGet.mockReset();
      tripsGet.mockRejectedValueOnce(new Error('404'));
      render(
        <MemoryRouter initialEntries={['/trips/t404']}>
          <Routes><Route path="/trips/:tripId" element={<TripResultsPage />} /></Routes>
        </MemoryRouter>,
      );
      expect(beacon).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole('status', { name: /loading|planning/i })).toBeNull());
      expect(beacon).not.toHaveBeenCalled();
    });
  });

  it('counts the view of a trip opened by its link (an ad visitor) once it has loaded', async () => {
    await withBeacon(async (beacon) => {
      tripsGet.mockReset();
      tripsGet.mockResolvedValueOnce({ data: trip({ ...base }) });
      render(
        <MemoryRouter initialEntries={['/trips/t1?from_ad=story-dolomites']}>
          <Routes><Route path="/trips/:tripId" element={<TripResultsPage />} /></Routes>
        </MemoryRouter>,
      );
      expect(beacon).not.toHaveBeenCalled();
      await waitFor(() => expect(beacon).toHaveBeenCalledTimes(1));
      expect(await stepsOf(beacon)).toEqual(['trip_view']);
    });
  });
});

describe('opened from its ad (26 Dec): the place of the video, the numbers and the days before anything else', () => {
  const ID = 'cmy1kahzb007ihjnd6259k4ei';
  const open = (url: string) => render(
    <MemoryRouter initialEntries={[url]}><Routes><Route path="/trips/:tripId" element={<TripResultsPage />} /></Routes></MemoryRouter>,
  );
  const embed = (o: object = {}) => {
    const el = document.createElement('script');
    el.type = 'application/json';
    el.id = 'trip-data';
    el.textContent = JSON.stringify({ ...trip({ ...base } as never), tripId: ID, ...o });
    document.body.appendChild(el);
  };
  afterEach(() => { document.getElementById('trip-data')?.remove(); localStorage.clear(); tripsGet.mockReset(); });

  it('shows the trip in the page at once, without a request, with one h1 and no banner', () => {
    edits.key = null;
    tripsGet.mockReset();
    embed({ lockedGems: 4 });
    open(`/trips/${ID}?from_ad=story-grindelwald`);
    expect(tripsGet).not.toHaveBeenCalled();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Madrid to Brussels, 2 days');
    expect(screen.queryByText('This is the trip from the video')).toBeNull();
    const cta = screen.getByRole('link', { name: 'See the 2 days' });
    const days = document.getElementById('trip-days')!;
    expect(cta.compareDocumentPosition(days) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(document.getElementById('trip-data')).toBeNull();
  });
  it('asks again for someone who is signed in: the page must become theirs', async () => {
    embed({ lockedGems: 4 });
    localStorage.setItem('auth_token', 'x');
    const spy = vi.spyOn(apiClientModule, 'getAuthToken').mockReturnValue('x');
    tripsGet.mockResolvedValue({ data: { ...trip({ ...base } as never), tripId: ID, days: 5 } });
    open(`/trips/${ID}?from_ad=story-grindelwald`);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('2 days');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('5 days'));
    spy.mockRestore();
  });
  it('keeps the photo in place while a trip that is not in the page is on its way', () => {
    tripsGet.mockReturnValue(new Promise(() => undefined));
    open(`/trips/${ID}?from_ad=story-grindelwald`);
    expect(screen.getByRole('img', { name: 'Lake Brienz' })).toBeInTheDocument();
  });
  it('another trip, or an ad we have no photo for, looks as before', () => {
    embed();
    open(`/trips/${ID}?from_ad=story-new`);
    expect(screen.getByText('This is the trip from the video')).toBeInTheDocument();
    expect(document.querySelector('.ad-hero')).toBeNull();
  });
});
