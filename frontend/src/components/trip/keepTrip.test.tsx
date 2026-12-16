import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/apiClient', async (orig) => { const m = await orig<typeof import('@/lib/apiClient')>(); return { ...m, apiClient: { ...m.apiClient, post: api.post } }; });
import { KeepTrip } from './KeepTrip';

const wrap = (signedIn: boolean) => render(<MemoryRouter><KeepTrip tripId="t1" signedIn={signedIn} /></MemoryRouter>);

describe('"Keep this trip" on the trip page (launch review, 16 Dec)', () => {
  beforeEach(() => api.post.mockReset());

  it('emails the trip link to the address given, and says the address is not kept', async () => {
    api.post.mockResolvedValue({ data: { ok: true } });
    wrap(false);
    expect(screen.getByText(/do not keep it/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email me this trip'), { target: { value: 'ann@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sent to ann@example.com. Check your inbox.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/trips/t1/email', { email: 'ann@example.com' });
  });

  it('shows what went wrong when it could not be sent', async () => {
    api.post.mockRejectedValueOnce(new Error('down'));
    wrap(false);
    fireEvent.change(screen.getByLabelText('Email me this trip'), { target: { value: 'ann@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sending did not work. Please try again.')).toBeInTheDocument();
  });

  it('asks a visitor without an account to save the trip, through signup and back here', () => {
    wrap(false);
    expect(screen.getByRole('link', { name: 'Save this trip' })).toHaveAttribute('href', '/signup?next=%2Ftrips%2Ft1');
  });

  it('a signed-in traveller gets no save prompt', () => {
    wrap(true);
    expect(screen.queryByRole('link', { name: 'Save this trip' })).toBeNull();
  });
});
