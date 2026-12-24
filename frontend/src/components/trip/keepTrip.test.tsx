import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('@/lib/apiClient', async (orig) => { const m = await orig<typeof import('@/lib/apiClient')>(); return { ...m, apiClient: { ...m.apiClient, post: api.post, get: api.get } }; });
import { KeepTrip, resetMailStatusForTest } from './KeepTrip';

const wrap = (signedIn: boolean) => render(<MemoryRouter><KeepTrip tripId="t1" signedIn={signedIn} /></MemoryRouter>);

describe('"Keep this trip" on the trip page (launch review, 16 Dec)', () => {
  beforeEach(() => {
    api.post.mockReset();
    api.get.mockReset();
    api.get.mockResolvedValue({ data: { email: true, followUps: true } });
    resetMailStatusForTest();
  });

  it('emails the trip link to the address given, and says the address is not kept', async () => {
    api.post.mockResolvedValue({ data: { ok: true } });
    wrap(false);
    expect(screen.getByText(/do not keep it/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email me this trip'), { target: { value: 'ann@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sent to ann@example.com. Check your inbox.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/trips/t1/email', { email: 'ann@example.com', followUps: false });
  });

  it('shows what went wrong when it could not be sent', async () => {
    api.post.mockRejectedValueOnce(new Error('down'));
    wrap(false);
    fireEvent.change(screen.getByLabelText('Email me this trip'), { target: { value: 'ann@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sending did not work. Please try again.')).toBeInTheDocument();
  });

  it('the 2 follow-ups only with the box ticked (off by default), and the purpose is said next to it (24 Dec)', async () => {
    api.post.mockResolvedValue({ data: { ok: true, followUps: true } });
    wrap(false);
    const box = await screen.findByRole('checkbox', { name: /2 short tips about this trip/ });
    expect(box).not.toBeChecked();
    expect(screen.getByText(/unsubscribe link that deletes your address/)).toBeInTheDocument();
    fireEvent.click(box);
    fireEvent.change(screen.getByLabelText('Email me this trip'), { target: { value: 'ann@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/Two short tips follow in 2 and 5 days/)).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/trips/t1/email', { email: 'ann@example.com', followUps: true });
  });

  it('feature flag: no mailer configured, no email field (the save prompt stays); follow-ups off, no consent box', async () => {
    api.get.mockResolvedValue({ data: { email: false, followUps: false } });
    const { unmount } = wrap(false);
    await waitFor(() => expect(screen.queryByLabelText('Email me this trip')).toBeNull());
    expect(screen.getByRole('link', { name: 'Save this trip' })).toBeInTheDocument();
    unmount();
    resetMailStatusForTest();
    api.get.mockResolvedValue({ data: { email: true, followUps: false } });
    wrap(false);
    expect(await screen.findByLabelText('Email me this trip')).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('a signed-in traveller with no mailer sees nothing at all', async () => {
    api.get.mockResolvedValue({ data: { email: false, followUps: false } });
    const { container } = wrap(true);
    await waitFor(() => expect(container.querySelector('[role=region]')).toBeNull());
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
