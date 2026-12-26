import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '@/i18n';
import de from '@/i18n/de.json';

// The server answers in the x-lang language (QA 9 Dec, S13); here it answers with the language it was asked in.
const trip = (lang: string) => ({
  slug: 'tuscany-with-kids', title: lang === 'de' ? 'Toskana mit Kindern' : 'Tuscany with kids', tagline: 't', intro: 'i', vehicle: 'car', season: 's', days: 6,
  stops: [
    { name: lang === 'de' ? 'Florenz' : 'Florence', place: 'Florence', country: 'IT', nights: 1, gems: [{ name: 'g', why: 'w' }] },
    { name: 'Saturnia', place: 'Saturnia', country: 'IT', nights: 1, gems: [{ name: 'g2', why: 'w2' }] },
  ],
  legs: [], tips: ['tip'],
  costs: { fuel: 10, tolls: 2, vignettes: [], warnings: ['Italy: old town centres are ZTL zones; driving in brings a fine.'], warningCountries: ['IT'], total: 12, km: 100, hours: 1.3, updated: '2026-12-01' },
  stays: { nights: 2, kind: 'hotel', perNight: 110, total: 220 }, wholeTrip: 232,
});
const get = vi.fn(async () => ({ data: trip(i18n.language) }));
vi.mock('@/lib/apiClient', () => ({ apiClient: { get: (...a: unknown[]) => get(...(a as [])) } }));
const { RoadTripPage } = await import('./RoadTripPage');

const show = () => render(
  <MemoryRouter initialEntries={['/road-trips/tuscany-with-kids']}>
    <Routes><Route path="/road-trips/:slug" element={<RoadTripPage />} /></Routes>
  </MemoryRouter>,
);

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('a ready-made road trip in the traveller\'s language (QA 9 Dec, S13)', () => {
  it('asks again when the language changes and shows the trip in it', async () => {
    await i18n.changeLanguage('en');
    show();
    expect(await screen.findByRole('heading', { level: 1, name: 'Tuscany with kids' })).toBeTruthy();
    await act(async () => { await i18n.changeLanguage('de'); });
    expect(await screen.findByRole('heading', { level: 1, name: 'Toskana mit Kindern' })).toBeTruthy();
    expect(screen.getByText(/Florenz/)).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('shows the warnings in the language and plans the trip from the English place names', async () => {
    await i18n.changeLanguage('de');
    show();
    expect(await screen.findByText(de.costWarning.IT)).toBeTruthy();
    const plan = screen.getAllByRole('link').find((a) => a.getAttribute('href')?.startsWith('/plan?'))!;
    expect(new URLSearchParams(plan.getAttribute('href')!.split('?')[1]).get('from')).toBe('Florence, Italy');
  });

  it('links the cost pages of the drive to the start and of the countries, only when there are any (26 Dec)', async () => {
    await i18n.changeLanguage('de');
    get.mockResolvedValueOnce({ data: { ...trip('de'), costLinks: { town: 'Florenz', toStart: [{ slug: 'cologne-to-florence', from: 'Köln', to: 'Florenz' }], countries: [{ slug: 'italy', name: 'Italien' }] } } } as never);
    const { unmount } = show();
    expect(await screen.findByRole('heading', { name: 'Was die Fahrt nach Florenz kostet' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Köln nach Florenz' }).getAttribute('href')).toBe('/costs/cologne-to-florence');
    expect(screen.getByRole('link', { name: 'Italien' }).getAttribute('href')).toBe('/costs/country/italy');
    unmount();
    show();
    await screen.findByRole('heading', { level: 1, name: 'Toskana mit Kindern' });
    expect(screen.queryByRole('heading', { name: /Was die Fahrt nach/ })).toBeNull();
  });
});
