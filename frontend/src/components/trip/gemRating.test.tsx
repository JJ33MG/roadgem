import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const lib = vi.hoisted(() => ({
  rateGem: vi.fn(),
  removeGemRating: vi.fn(async () => undefined),
  getGemRatings: vi.fn(),
}));
vi.mock('@/lib/ratings', () => lib);
const api = vi.hoisted(() => ({ post: vi.fn(async () => ({ data: { reported: true } })) }));
vi.mock('@/lib/apiClient', async (orig) => { const m = await orig<typeof import('@/lib/apiClient')>(); return { ...m, apiClient: { ...m.apiClient, post: api.post } }; });
import { GemRating, GemVerdict } from './GemRating';
import type { GemRatings } from '@/lib/ratings';

const none: GemRatings = { count: 0, recommendPct: null, notes: [], mine: null, canRate: false };
const gem = { placeId: 'p1', name: 'Lerma' };

describe('what travellers who went say about a gem', () => {
  it('shows the share that recommends it once enough travellers rated, with their checked notes and no names', () => {
    render(<GemVerdict ratings={{ ...none, count: 12, recommendPct: 92, notes: [{ id: 'r1', text: 'Park at the church.', recommend: true }] }} />);
    expect(screen.getByText('12 travellers: 92% recommend')).toBeInTheDocument();
    expect(screen.getByText('“Park at the church.”')).toBeInTheDocument();
  });

  it('shows nothing below the minimum', () => {
    const { container } = render(<GemVerdict ratings={{ ...none, count: 2 }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lets anyone report a note, like a photo', async () => {
    render(<GemVerdict ratings={{ ...none, count: 3, recommendPct: 100, notes: [{ id: 'r1', text: 'Call me', recommend: true }] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Report' }));
    expect(screen.getByText('Report this note')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Spam or advertising'));
    fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/community/gem-ratings/r1/report', { reason: 'spam', note: '' }));
    expect(await screen.findByText(/takes the note down/)).toBeInTheDocument();
  });
});

describe('Been there? Rate it', () => {
  it('asks only when the traveller may rate (their trip, the day has come)', () => {
    const { container } = render(<GemRating tripId="t1" gem={gem} ratings={none} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('saves a thumb and an optional note, and says the note shows once it is checked', async () => {
    lib.rateGem.mockResolvedValueOnce({ mine: { recommend: true, note: 'Lovely square', noteStatus: 'pending' } });
    const saved = vi.fn();
    render(<GemRating tripId="t1" gem={gem} ratings={{ ...none, canRate: true }} onSaved={saved} />);
    expect(screen.getByRole('group', { name: 'Been there? Rate Lerma' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save rating' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Recommend' }));
    expect(screen.getByRole('button', { name: 'Recommend' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByLabelText('A short note for other travellers (optional)'), { target: { value: 'Lovely square' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rating' }));
    await waitFor(() => expect(lib.rateGem).toHaveBeenCalledWith('t1', 'p1', { recommend: true, note: 'Lovely square' }));
    expect(await screen.findByText('Thanks. Your rating helps other travellers.')).toBeInTheDocument();
    expect(screen.getByText('Your note shows once it has been checked.')).toBeInTheDocument();
    expect(saved).toHaveBeenCalledWith('p1', { recommend: true, note: 'Lovely square', noteStatus: 'pending' });
  });

  it('shows your own rating, lets you change it or take it back', async () => {
    const saved = vi.fn();
    render(<GemRating tripId="t1" gem={gem} ratings={{ ...none, canRate: true, mine: { recommend: false, note: 'Closed', noteStatus: 'public' } }} onSaved={saved} />);
    expect(screen.getByText('You would not recommend this gem')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByRole('button', { name: 'Not worth it' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('A short note for other travellers (optional)')).toHaveValue('Closed');
    fireEvent.click(screen.getByRole('button', { name: 'Remove my rating' }));
    await waitFor(() => expect(lib.removeGemRating).toHaveBeenCalledWith('p1'));
    expect(saved).toHaveBeenCalledWith('p1', null);
  });

  it('shows why the server refused', async () => {
    lib.rateGem.mockRejectedValueOnce(new Error('Rate a gem once you have been there.'));
    render(<GemRating tripId="t1" gem={gem} ratings={{ ...none, canRate: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Not worth it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save rating' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Rate a gem once you have been there.');
  });
});
