import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

// Train trip test pages (22 Dec): the server's sourced data on screen, the honest call to action through the feedback
// endpoint, and the same route by car in the planner.
const text = {
  all: 'All train trips', options: 'Ways to go', time: 'Travel time', changes: 'Changes', nights: 'Nights', stops: 'Where to stop for a night',
  gems: 'Gems in town from our road trips', prices: 'Tickets or an Interrail pass?', adult: 'Adult', youth: 'Youth (12–27)', senior: 'Senior (60+)',
  ctaTitle: 'Would you plan this trip by train with RoamGem?', ctaBody: 'RoamGem plans road trips today.', ctaButton: 'Yes, I would plan train trips',
  ctaEmail: 'Your e-mail (optional)', ctaThanks: 'Thank you!', ctaFailed: 'That did not go through.', plan: 'Plan the same route by car', costs: 'What the drive costs',
  sources: 'Sources', passTitle: 'Interrail Global Pass, 2026 prices, 2nd class', checked: 'Travel times and prices as the sources gave them on 22 December 2026.',
};
const route = {
  slug: 'amsterdam-to-rome', from: 'Amsterdam', to: 'Rome', title: 'Amsterdam to Rome by train: two night trains via Munich', h1: 'Amsterdam to Rome by train: two nights, one day in Munich',
  intro: ['There is no direct train from Amsterdam to Rome.'],
  options: [{ title: 'Two Nightjets with a day in Munich', time: 'about 2 nights and a day', changes: '1 (in Munich)', nights: '2 nights on board', summary: 'Evening Nightjet.', refs: [1, 2] }],
  stops: [{ town: 'Florence', why: 'The Nightjet stops here.', refs: [2], gems: [{ name: 'Boboli Gardens', why: 'Room to run.', trip: 'tuscany-with-kids', tripTitle: 'Tuscany with kids' }] }],
  tickets: [{ label: 'Nightjet reservation with a pass', value: 'seat €4.90–24.90', refs: [3] }],
  pass: { rows: [{ label: '4 travel days within 1 month', adult: 283, youth: 212, senior: 255 }], note: 'Second class.', refs: [4], noteRefs: [4] },
  passVerdict: 'Compare that with the two night-train tickets.',
  plan: { from: 'Amsterdam, Netherlands', to: 'Rome, Italy' },
  text,
  sources: [1, 2, 3, 4].map((n) => ({ n, label: `Source ${n}`, url: `https://example.org/${n}` })),
};
const get = vi.fn(async (url: string) => ({ data: url.endsWith('amsterdam-to-rome') ? route : {} }));
const post = vi.fn(async (...args: [string, unknown]) => ({ data: { ok: true }, args }));
vi.mock('@/lib/apiClient', () => ({ apiClient: { get: (url: string) => get(url), post: (url: string, body: unknown) => post(url, body) } }));
const { TrainRoutePage } = await import('./TrainRoutePage');

const show = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/trains/:slug" element={<TrainRoutePage />} /></Routes>
  </MemoryRouter>,
);

afterEach(() => { get.mockClear(); post.mockClear(); });

describe('a train trip test page (22 Dec)', () => {
  it('shows the H1, the option with its time and source numbers, the gem, the pass prices and the sources', async () => {
    show('/trains/amsterdam-to-rome');
    expect(await screen.findByRole('heading', { level: 1, name: route.h1 })).toBeTruthy();
    expect(get).toHaveBeenCalledWith('/train-routes/amsterdam-to-rome');
    expect(screen.getByText('about 2 nights and a day')).toBeTruthy();
    expect(screen.getByText('Boboli Gardens')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tuscany with kids' }).getAttribute('href')).toBe('/road-trips/tuscany-with-kids');
    expect(screen.getByText('€283')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Source 3' }).getAttribute('href')).toBe('https://example.org/3');
    expect(screen.getAllByRole('link', { name: '[2]' })[0].getAttribute('href')).toBe('#src-2');
    expect(screen.getByText(text.checked)).toBeTruthy();
    expect(document.title).toBe(`${route.title} | RoamGem`);
  });

  it('links the same route by car in the planner', async () => {
    show('/trains/amsterdam-to-rome');
    const link = await screen.findByRole('link', { name: text.plan });
    const q = new URLSearchParams(link.getAttribute('href')!.split('?')[1]);
    expect([q.get('from'), q.get('to')]).toEqual(['Amsterdam, Netherlands', 'Rome, Italy']);
    expect(screen.queryByRole('link', { name: text.costs })).toBeNull();
  });

  it('sends "I would use it" through the feedback endpoint, with the optional e-mail, and thanks the reader', async () => {
    show('/trains/amsterdam-to-rome');
    fireEvent.change(await screen.findByLabelText(text.ctaEmail), { target: { value: 'a@b.eu' } });
    fireEvent.click(screen.getByRole('button', { name: text.ctaButton }));
    expect(await screen.findByText(text.ctaThanks)).toBeTruthy();
    expect(post).toHaveBeenCalledWith('/feedback', { type: 'idea', message: 'Train trips: I would use this (Amsterdam to Rome by train)', page: '/trains/amsterdam-to-rome', email: 'a@b.eu' });
  });

  it('says so when a route does not exist', async () => {
    show('/trains/nowhere');
    expect(await screen.findByRole('link', { name: 'All train trips' })).toBeTruthy();
  });
});
