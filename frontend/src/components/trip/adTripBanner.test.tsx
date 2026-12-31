import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AdTripBanner } from './AdTripBanner';

const trip = { destination: 'Ortisei, Italy', days: 3, stops: [{ location: 'Munich, Germany' }, { location: 'Innsbruck, Austria' }, { location: 'Ortisei, Italy' }], planner: { vehicle: 'car' } };

describe('the banner on a trip opened from an ad (24 Dec)', () => {
  it('says it is the trip from the video, and the main button opens the planner with the same route', () => {
    render(<MemoryRouter><AdTripBanner trip={trip} showEmail /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'This is the trip from the video' })).toBeInTheDocument();
    expect(screen.getByText('Munich to Ortisei, 3 days: the route, the stops and the gems are ready below.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan your own version' })).toHaveAttribute('href', '/plan?from=Munich%2C+Germany&to=Ortisei%2C+Italy&via=Innsbruck%2C+Austria&nights=0&days=3&vehicle=car');
    expect(screen.getByRole('link', { name: 'Email it to me' })).toHaveAttribute('href', '#keep-trip');
  });
  it('no email link when the page has no email box', () => {
    render(<MemoryRouter><AdTripBanner trip={trip} showEmail={false} /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Email it to me' })).toBeNull();
  });
});
