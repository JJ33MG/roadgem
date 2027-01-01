import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '@/i18n';
import nl from '@/i18n/nl.json';
import fr from '@/i18n/fr.json';

// The cost pages of 10 Dec: the server writes the question and intro (in all six languages since 12 Dec); when it
// sends none, the page uses the app's own texts. The CTA plans the trip from the planner's place names, with the page's vehicle.
const costs = (total: number) => ({ fuel: total - 20, tolls: 7.2, vignettes: [{ country: 'AT', label: 'Austrian 10-day vignette', price: 12.8 }], warnings: [], warningCountries: [], total });
const route = (lang: string, vehicle: string | null) => ({
  slug: 'utrecht-to-lake-garda', from: 'Utrecht', to: 'Lake Garda', fromName: 'Utrecht', toName: lang === 'nl' ? 'Gardameer' : 'Lake Garda',
  km: 1215, hours: 16.2, updated: '2026-11-22', vehicle,
  byVehicle: { car: costs(200), ev: costs(100), campervan: costs(254), caravan: costs(240) },
  plan: { from: 'Utrecht, Netherlands', to: 'Lake Garda, Italy' },
  countries: [{ code: 'AT', slug: 'austria', name: lang === 'nl' ? 'Oostenrijk' : 'Austria' }],
  extraTolls: ['brenner'],
  vehicleSlugs: { car: 'car', ev: 'electric-car', campervan: 'campervan', caravan: 'caravan' },
  text: lang === 'nl'
    ? { title: 'Utrecht naar het Gardameer met de camper: kosten en tol', h1: 'Wat kost de rit van Utrecht naar het Gardameer met de camper?', description: 'd', intro: ['Met de camper rijd je … naar schatting € 254.', 'Een schatting, met prijzen van 22 november 2026.'] }
    : null,
});
const get = vi.fn(async (url: string) => ({ data: route(i18n.language, url.includes('vehicle=campervan') ? 'campervan' : null) }));
vi.mock('@/lib/apiClient', () => ({ apiClient: { get: (url: string) => get(url) } }));
const { CostRoutePage } = await import('./CostRoutePage');

const show = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/costs/:slug" element={<CostRoutePage />} />
      <Route path="/costs/:slug/:vehicle" element={<CostRoutePage />} />
    </Routes>
  </MemoryRouter>,
);

afterEach(async () => {
  await i18n.changeLanguage('en');
  get.mockClear();
});

describe('a cost page per vehicle in Dutch (10 Dec)', () => {
  it('asks for the vehicle of the address and shows the server\'s question and intro', async () => {
    await i18n.changeLanguage('nl');
    show('/costs/utrecht-to-lake-garda/campervan');
    expect(await screen.findByRole('heading', { level: 1, name: 'Wat kost de rit van Utrecht naar het Gardameer met de camper?' })).toBeTruthy();
    expect(get).toHaveBeenCalledWith('/road-costs/utrecht-to-lake-garda?vehicle=campervan');
    expect(screen.getByText(/naar schatting € 254/)).toBeTruthy();
    expect(screen.getByText(nl.cp.extraToll.brenner)).toBeTruthy();
    // The server's short title (17 Dec: at most 65 characters with the brand).
    // Set just after the page is drawn; on a busy machine the check came first (1 Jan, twice).
    await waitFor(() => expect(document.title).toBe('Utrecht naar het Gardameer met de camper: kosten en tol | RoamGem'));
  });

  it('plans the trip with nights and gems, from the planner\'s names and with the vehicle', async () => {
    await i18n.changeLanguage('nl');
    show('/costs/utrecht-to-lake-garda/campervan');
    const cta = await screen.findByRole('link', { name: nl.cp.planGems });
    const q = new URLSearchParams(cta.getAttribute('href')!.split('?')[1]);
    expect(cta.getAttribute('href')!.startsWith('/plan?')).toBe(true);
    expect([q.get('from'), q.get('to'), q.get('vehicle')]).toEqual(['Utrecht, Netherlands', 'Lake Garda, Italy', 'campervan']);
  });

  it('links the four vehicle pages and the countries on the way, the current one marked', async () => {
    await i18n.changeLanguage('nl');
    show('/costs/utrecht-to-lake-garda/campervan');
    const camper = await screen.findByRole('link', { name: nl.vehicle.campervan });
    expect(camper.getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: nl.vehicle.ev }).getAttribute('href')).toBe('/costs/utrecht-to-lake-garda/electric-car');
    expect(screen.getByRole('link', { name: 'Oostenrijk' }).getAttribute('href')).toBe('/costs/country/austria');
  });
});

describe('a text link to the planner right under the costs (19 Dec, SEO proposal)', () => {
  it('links the route with its vehicle to the planner below the cost tables', async () => {
    await i18n.changeLanguage('nl');
    show('/costs/utrecht-to-lake-garda/campervan');
    const link = await screen.findByRole('link', { name: nl.cp.planRoute });
    const q = new URLSearchParams(link.getAttribute('href')!.split('?')[1]);
    expect(link.getAttribute('href')!.startsWith('/plan?')).toBe(true);
    expect([q.get('from'), q.get('to'), q.get('vehicle')]).toEqual(['Utrecht, Netherlands', 'Lake Garda, Italy', 'campervan']);
    const table = screen.getByRole('heading', { level: 2, name: nl.vehicle.campervan });
    expect(table.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('when the server sends no text of its own', () => {
  it('uses the app\'s texts and plans without a vehicle on the overview', async () => {
    await i18n.changeLanguage('fr');
    show('/costs/utrecht-to-lake-garda');
    expect(await screen.findByRole('heading', { level: 1, name: fr.cp.h1.replace('{{from}}', 'Utrecht').replace('{{to}}', 'Lake Garda') })).toBeTruthy();
    const cta = screen.getByRole('link', { name: fr.cp.planGems });
    expect(new URLSearchParams(cta.getAttribute('href')!.split('?')[1]).get('vehicle')).toBeNull();
  });
});
