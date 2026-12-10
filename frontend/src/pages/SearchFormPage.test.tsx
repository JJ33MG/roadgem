import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateTrip = vi.hoisted(() => vi.fn(async () => null));
vi.mock('@/hooks/useTripGeneration', () => ({
  useTripGeneration: () => ({ isLoading: false, error: null, limitReached: false, generateTrip, dismissLimit: () => {} }),
}));
vi.mock('@/lib/apiClient', () => ({ apiClient: { get: vi.fn(async () => ({ data: { km: null } })) } }));
import { SearchFormPage } from './SearchFormPage';

const SEARCH = '?from=Utrecht&to=Annecy&days=3&vehicle=campervan';
const open = (state: unknown) =>
  render(<MemoryRouter initialEntries={[{ pathname: '/plan', search: SEARCH, state }]}><SearchFormPage /></MemoryRouter>);

describe('SearchFormPage', () => {
  beforeEach(() => generateTrip.mockClear());

  it('starts planning at once when the homepage form hands its fields over', async () => {
    open({ autoStart: true });
    await waitFor(() => expect(generateTrip).toHaveBeenCalledTimes(1));
    expect(generateTrip).toHaveBeenCalledWith(expect.objectContaining({ startLocation: 'Utrecht', destination: 'Annecy', days: 3, vehicle: 'campervan', kmPerDay: 280 }));
    expect(screen.getByLabelText('From')).toHaveValue('Utrecht');
  });

  it('only fills the planner in for an ordinary link', async () => {
    open(null);
    expect(screen.getByLabelText('To')).toHaveValue('Annecy');
    await new Promise((r) => setTimeout(r, 20));
    expect(generateTrip).not.toHaveBeenCalled();
  });
});
