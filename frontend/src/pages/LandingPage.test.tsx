import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const TRIPS = [
  { slug: 'norway-fjords-campervan', title: "Norway's fjords by campervan: Bergen to Ålesund", tagline: 'x', days: 7, vehicle: 'campervan', season: 'x', km: 700, total: 129, wholeTrip: 374 },
  { slug: 'tuscany-with-kids', title: 'Tuscany with kids', tagline: 'x', days: 6, vehicle: 'car', season: 'x', km: 350, total: 62, wholeTrip: 722 },
];
vi.mock('@/lib/apiClient', () => ({
  apiClient: { get: vi.fn(async (url: string) => ({ data: url === '/road-trips' ? { trips: TRIPS } : [] })) },
}));
import { LandingPage } from './LandingPage';

/** Stands where the planner page is, and shows what the homepage form handed over. */
function PlanProbe() {
  const l = useLocation();
  return <p data-testid="plan">{l.search} {JSON.stringify(l.state)}</p>;
}
const page = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/plan" element={<PlanProbe />} />
      </Routes>
    </MemoryRouter>,
  );

describe('LandingPage', () => {
  it('opens with the promise and says why the gems can be trusted', () => {
    page();
    expect(screen.getByRole('heading', { level: 1, name: 'Plan your Europe road trip in a minute, with the real cost of every day.' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'AI invents places. RoamGem checks them.' })).toBeInTheDocument();
  });

  it('has the planner in the hero, and it starts planning with the entered values', () => {
    page();
    const form = screen.getByRole('form', { name: 'Plan a trip' });
    fireEvent.change(within(form).getByLabelText('From'), { target: { value: 'Gent' } });
    fireEvent.change(within(form).getByLabelText('To'), { target: { value: 'Lake Garda' } });
    fireEvent.change(within(form).getByLabelText('Days'), { target: { value: '6' } });
    expect(within(form).getByRole('radio', { name: 'Campervan' })).toBeChecked();
    fireEvent.click(within(form).getByRole('radio', { name: 'Electric car' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Plan my trip' }));
    const handed = screen.getByTestId('plan');
    expect(handed).toHaveTextContent('?from=Gent&to=Lake+Garda&days=6&vehicle=ev');
    expect(handed).toHaveTextContent('{"autoStart":true}');
  });

  it('offers "I\'ll rent" a car or campervan in the hero and hands the choice to the planner (10 Dec)', () => {
    page();
    const form = screen.getByRole('form', { name: 'Plan a trip' });
    const rent = within(form).getByRole('radiogroup', { name: "I'll rent" });
    expect(within(rent).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Rental car', 'Rental campervan']);
    fireEvent.change(within(form).getByLabelText('From'), { target: { value: 'Gent' } });
    fireEvent.change(within(form).getByLabelText('To'), { target: { value: 'Lake Garda' } });
    fireEvent.click(within(rent).getByRole('radio', { name: 'Rental car' }));
    expect(within(form).getByRole('radio', { name: 'Campervan' })).not.toBeChecked();
    fireEvent.click(within(form).getByRole('button', { name: 'Plan my trip' }));
    expect(screen.getByTestId('plan')).toHaveTextContent('vehicle=rental_car');
  });

  it('asks for both ends before it leaves the homepage', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: 'Plan my trip' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add where you start and where you end.');
    expect(screen.queryByTestId('plan')).toBeNull();
  });

  it('shows the example trip with its costs, split by kind', () => {
    page();
    expect(screen.getByRole('heading', { level: 3, name: 'Utrecht to Reims' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'A day in Annecy' })).toBeInTheDocument();
    const costs = screen.getByRole('heading', { level: 2, name: 'No surprise at the toll gate.' }).closest('section')!;
    for (const [what, price] of [['Diesel', '€184'], ['Tolls in France', '€73'], ['2 campsite nights', '€70']]) {
      expect(within(costs).getByText(what).closest('div')).toHaveTextContent(price);
    }
    expect(within(costs).getByText('€326')).toBeInTheDocument();
  });

  it('links the ready-made road trips with their real days and distance', async () => {
    page();
    const fjords = await screen.findByRole('link', { name: /Norway's fjords by campervan/ });
    expect(fjords).toHaveAttribute('href', '/road-trips/norway-fjords-campervan');
    expect(fjords).toHaveTextContent('7 days · 700 km · campervan');
    expect(screen.getByRole('link', { name: /Tuscany with kids/ })).toHaveTextContent('6 days · 350 km · car');
    expect(screen.getByRole('link', { name: 'All ready-made road trips' })).toHaveAttribute('href', '/road-trips');
  });

  it('shows the three prices and no longer the community challenge', () => {
    page();
    const pricing = screen.getByRole('heading', { level: 2, name: 'Pay for a trip, not for a year.' }).closest('section')!;
    expect(within(pricing).getByText('€0')).toBeInTheDocument();
    expect(within(pricing).getByText('€4.99')).toBeInTheDocument();
    expect(within(pricing).getByText('€9')).toBeInTheDocument();
    expect(screen.queryByText(/Snap the challenge/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Plan my road trip' })).toHaveAttribute('href', '#plan');
  });

  it('gives every photo a text, a size and lazy loading', () => {
    const { container } = page();
    const photos = [...container.querySelectorAll('img')];
    expect(photos.length).toBeGreaterThanOrEqual(6);
    for (const img of photos) {
      expect(img).toHaveAttribute('alt');
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(img).toHaveAttribute('width');
      expect(img).toHaveAttribute('height');
    }
  });
});

describe('LandingPage photos (12 Dec: lighter photos)', () => {
  // The days sit in the story's narrow panels; the gems and trips are a third of the page from 768 px.
  const DAY = '(min-width: 640px) 560px, calc(100vw - 82px)';
  const THIRD = '(min-width: 1240px) 374px, (min-width: 768px) calc((100vw - 120px) / 3), calc(100vw - 32px)';

  it('offers each photo in three widths, keeping the same photo, its size and lazy loading', async () => {
    page();
    await screen.findByRole('link', { name: /Tuscany with kids/ });
    const imgs = [...document.querySelectorAll<HTMLImageElement>('img[src^="/photos/"]')];
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual([
      '/photos/verzy.webp', '/photos/chateau-chalon.webp', '/photos/annecy.webp',
      '/photos/gem-verzy.webp', '/photos/gem-chateau-chalon.webp', '/photos/gem-annecy.webp',
      '/photos/trip-fjord.webp', '/photos/trip-tuscany.webp',
    ]);
    imgs.forEach((img, i) => {
      const name = img.getAttribute('src')!.replace(/\.webp$/, '');
      expect(img.getAttribute('srcset')).toBe(`${name}-480.webp 480w, ${name}-800.webp 800w, ${name}.webp 1200w`);
      expect(img.getAttribute('sizes')).toBe(i < 3 ? DAY : THIRD);
      expect([img.getAttribute('width'), img.getAttribute('height'), img.getAttribute('loading'), img.getAttribute('decoding')]).toEqual(['1200', '800', 'lazy', 'async']);
    });
  });

  it('has every width of every homepage photo in public/photos', async () => {
    const { existsSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { DEMO, TRIP_PHOTOS } = await import('@/components/home/demoTrip');
    const names = [...DEMO.days.map((d) => d.photo), ...DEMO.gemCards.map((g) => g.photo), ...Object.values(TRIP_PHOTOS)];
    for (const n of names) for (const f of [`${n}.webp`, `${n}-480.webp`, `${n}-800.webp`]) {
      expect(existsSync(join(process.cwd(), 'public', 'photos', f)), f).toBe(true);
    }
  });
});
