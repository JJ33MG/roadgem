import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '@/i18n';
import de from '@/i18n/de.json';
import fr from '@/i18n/fr.json';
import es from '@/i18n/es.json';
import itTexts from '@/i18n/it.json';

const per = { fuel: 10, tolls: 0, vignettes: [], warnings: [], warningCountries: [], total: 10 };
const country = {
  code: 'AT', slug: 'austria', name: 'Österreich', inName: 'in Österreich', updated: '2026-11-22',
  vignette: { label: '10-Tages-Vignette Österreich', price: 12.8 }, tollPerKm: 0, tollsNotIncluded: false, warning: true,
  fuel: { petrol: 1.62, diesel: 1.6, kwh: 0.55 },
  per100: { car: per, ev: per, campervan: per, caravan: per },
  routes: [{ slug: 'munich-to-lake-garda', from: 'Munich', to: 'Lake Garda', fromName: 'München', toName: 'Gardasee' }],
  text: { title: 'Vignette und Spritpreise in Österreich: was kostet das Autofahren?', h1: 'Vignette und Spritpreise in Österreich: was kostet das Autofahren?', description: 'd', intro: ['Was ein Roadtrip in Österreich kostet.'] },
};
let data: typeof country = country;
const get = vi.fn(async () => ({ data }));
vi.mock('@/lib/apiClient', () => ({ apiClient: { get: (...a: unknown[]) => get(...(a as [])) } }));
const { CostCountryPage } = await import('./CostCountryPage');

afterEach(async () => { await i18n.changeLanguage('en'); data = country; });

describe('a country page (10 Dec): vignette, tolls, rules and fuel from the price tables', () => {
  it('shows the facts, the rule of the country, the routes through it and the date', async () => {
    await i18n.changeLanguage('de');
    render(<MemoryRouter initialEntries={['/costs/country/austria']}><Routes><Route path="/costs/country/:country" element={<CostCountryPage />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('heading', { level: 1, name: country.text.h1 })).toBeTruthy();
    expect(get).toHaveBeenCalledWith('/road-costs/country/austria');
    expect(screen.getByText('10-Tages-Vignette Österreich')).toBeTruthy();
    expect(screen.getByText(/12,80/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: de.cp.country.tolls })).toBeNull(); // no toll per km in the tables
    expect(screen.getByText(de.costWarning.AT)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'München nach Gardasee' }).getAttribute('href')).toBe('/costs/munich-to-lake-garda');
    expect(screen.getByText(/22\. Nov/)).toBeTruthy();
    // The planner opens with the country filled in (launch review, 16 Dec), not empty.
    expect(screen.getByRole('link', { name: de.cp.planGemsAny }).getAttribute('href')).toBe('/plan?from=&to=%C3%96sterreich');
  });
});

describe('a country page in French, Spanish and Italian (12 Dec)', () => {
  // The server now sends "en Autriche", "en Austria", "in Austria" as inName: the heading reads as one sentence.
  it.each([
    ['fr', fr, 'en Autriche', 'Ce que coûtent 100 km en Autriche'],
    ['es', es, 'en Austria', 'Lo que cuestan 100 km en Austria'],
    ['it', itTexts, 'in Austria', 'Quanto costano 100 km in Austria'],
  ] as const)('%s: says what 100 km costs in the country', async (lang, texts, inName, heading) => {
    await i18n.changeLanguage(lang);
    data = { ...country, name: 'Austria', inName, text: { ...country.text, h1: `h1 ${lang}`, title: `h1 ${lang}` } };
    render(<MemoryRouter initialEntries={['/costs/country/austria']}><Routes><Route path="/costs/country/:country" element={<CostCountryPage />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('heading', { level: 1, name: `h1 ${lang}` })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: heading })).toBeTruthy();
    expect(screen.getByRole('heading', { name: texts.cp.country.fuel })).toBeTruthy();
    expect(screen.getByText(/12,80\s?€/)).toBeTruthy();
  });
});
