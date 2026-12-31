import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const answer = (url: string) => {
  const q = new URLSearchParams(url.split('?')[1]);
  const own = q.get('route') === 'own';
  const km = q.getAll('km').reduce((n, x) => n + Number(x), 0);
  const vehicle = q.get('vehicle') ?? 'car';
  return {
    input: { route: own ? null : q.get('route') ?? 'cologne-to-florence', rows: [], vehicle, use: null, back: q.get('back') === '1' },
    result: own && !km ? null : { km: own ? km : 1150, costs: { fuel: 130, tolls: 19.8, tollsNotIncluded: [], vignettes: [{ country: 'CH', label: 'x', price: 43 }], warnings: ['w'], warningCountries: ['CH'], total: own ? km : 192.8 } },
    extraTolls: [], plan: own ? null : { from: 'Cologne, Germany', to: 'Florence, Italy', vehicle },
    routes: [{ slug: 'cologne-to-florence', from: 'Cologne', to: 'Florence' }, { slug: 'zagreb-to-split', from: 'Zagreb', to: 'Split' }],
    countries: [{ code: 'FR', name: 'France', slug: 'france', petrol: 1.8, diesel: 1.7, toll100: 7, tollKnown: true, vignette: null, vignetteKnown: true }, { code: 'NO', name: 'Norway', slug: 'norway', petrol: null, diesel: null, toll100: 0, tollKnown: false, vignette: null, vignetteKnown: true }],
    use: { car: 6.5, ev: 18, campervan: 11, caravan: 10 }, tollFactor: 1.5, example: { use: 6.5, price: 1.78, total: 57.85 }, updated: '2026-11-22',
    text: { title: 'Trip cost calculator for Europe: gas, tolls & vignettes', h1: 'Road trip cost calculator for Europe', description: 'd', intro: ['Pick a route.'] },
  };
};
const get = vi.fn(async (url: string) => ({ data: answer(url) }));
vi.mock('@/lib/apiClient', () => ({ apiClient: { get: (url: string) => get(url) } }));
const { CalculatorPage, formFrom, queryOf } = await import('./CalculatorPage');
const show = (at: string) => render(<MemoryRouter initialEntries={[at]}><CalculatorPage /></MemoryRouter>);
const last = () => get.mock.calls[get.mock.calls.length - 1][0];
afterEach(() => get.mockClear());

describe('the cost calculator', () => {
  it('opens with a worked example, its costs and the planner filled in', async () => {
    show('/costs/calculator');
    expect(await screen.findByRole('heading', { level: 1, name: 'Road trip cost calculator for Europe' })).toBeTruthy();
    expect(screen.getByText('€192.80')).toBeTruthy();
    expect((screen.getByLabelText('Route') as HTMLSelectElement).value).toBe('cologne-to-florence');
    expect(screen.getByRole('link', { name: 'Plan this trip for free' }).getAttribute('href')).toBe(`/plan?${new URLSearchParams({ from: 'Cologne, Germany', to: 'Florence, Italy', vehicle: 'car' })}`);
    expect(document.title).toBe('Trip cost calculator for Europe: gas, tolls & vignettes | RoamGem');
  });
  it('takes the route and vehicle a cost page hands over', async () => {
    show('/costs/calculator#route=zagreb-to-split&vehicle=ev');
    await screen.findByRole('heading', { level: 1 });
    expect(last()).toBe('/road-costs/calculator?route=zagreb-to-split&vehicle=ev');
    expect(screen.getByLabelText(/kWh per 100 km/)).toBeTruthy();
  });
  it('counts your own km, consumption and the way back', async () => {
    show('/costs/calculator');
    fireEvent.change(await screen.findByLabelText('Route'), { target: { value: 'own' } });
    expect(await screen.findByText(/Fill in the km/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Country 1'), { target: { value: 'FR' } });
    fireEvent.change(screen.getByLabelText('km 1'), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/litres per 100 km/), { target: { value: '7.5' } });
    fireEvent.click(screen.getByLabelText(/There and back/));
    await waitFor(() => expect(last()).toBe('/road-costs/calculator?route=own&vehicle=car&country=FR&km=500&use=7.5&back=1'));
    expect(await screen.findByText('€500.00')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Plan this trip for free' }).getAttribute('href')).toBe('/plan');
    // Another vehicle: its own average again.
    fireEvent.change(screen.getByLabelText('Vehicle'), { target: { value: 'ev' } });
    expect((screen.getByLabelText(/kWh per 100 km/) as HTMLInputElement).value).toBe('');
  });
  it('says so when the costs cannot be loaded', async () => {
    get.mockRejectedValueOnce(new Error('offline'));
    show('/costs/calculator');
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
  it('reads the plain form\'s address back', () => {
    const f = formFrom('?route=cologne-to-florence&country=FR&km=300&country=&km=&vehicle=caravan&use=&back=1', '');
    expect(f).toMatchObject({ route: 'own', rows: [{ country: 'FR', km: '300' }], vehicle: 'caravan', back: true });
    expect(queryOf(f)).toBe('route=own&vehicle=caravan&country=FR&km=300&back=1');
  });
});
