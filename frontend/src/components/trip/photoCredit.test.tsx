// 9 Dec QA (S9): every photo shows who took it (CC BY-SA: author and licence; Google: authorAttributions).
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoCredit } from './PhotoCredit';

afterEach(() => vi.unstubAllGlobals());

describe('PhotoCredit', () => {
  it('names the author and the licence of a Commons photo, linked to its file page', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(<PhotoCredit src="/api/photos/commons/L.jpg" source="Wikimedia Commons" by={{ author: 'Anna Rossi', licence: 'CC BY-SA 4.0', pageUrl: 'https://commons.wikimedia.org/wiki/File:L.jpg' }} />);
    expect(screen.getByText(/Anna Rossi/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CC BY-SA 4.0, Wikimedia Commons' })).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:L.jpg');
    expect(fetch).not.toHaveBeenCalled(); // the gem carried its credit
  });

  it('asks the server who took a Google photo and links their profile; HTML stays text', async () => {
    const fetch = vi.fn(async (_url: string) => ({ ok: true, json: async () => ({ author: '<b>Jan</b> Peeters', authorUrl: 'https://maps.google.com/maps/contrib/1' }) }));
    vi.stubGlobal('fetch', fetch);
    const { container } = render(<PhotoCredit src="/api/photos/image/places%2FP%2Fphotos%2Fa" />);
    const link = await screen.findByRole('link', { name: '<b>Jan</b> Peeters' });
    expect(link).toHaveAttribute('href', 'https://maps.google.com/maps/contrib/1');
    expect(container.querySelector('b')).toBeNull();
    expect(String(fetch.mock.calls[0][0])).toContain('/api/photos/credit?src=%2Fapi%2Fphotos%2Fimage%2Fplaces%252FP%252Fphotos%252Fa');
  });

  it('never links anything but https', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ author: 'Eve', authorUrl: 'javascript:alert(1)' }) })));
    render(<PhotoCredit src="/api/photos/place/X1" />);
    expect(await screen.findByText(/Eve/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('shows the old line when the server knows no author, and nothing for a photo without any credit', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    const { container, rerender } = render(<PhotoCredit src="/api/photos/commons/Old.jpg" source="Wikimedia Commons" />);
    expect(await screen.findByText('Photo: Wikimedia Commons')).toBeInTheDocument();
    rerender(<PhotoCredit src="/api/photos/image/places%2FQ%2Fphotos%2Fz" />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container.textContent).toBe('');
  });
});

describe('PhotoCredit with no credit known (204)', () => {
  it('reads no body and shows only the source line', async () => {
    const json = vi.fn(async () => { throw new Error('no body'); });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 204, json })));
    render(<PhotoCredit src="/api/photos/place/NoCredit204" source="Google" />);
    expect(await screen.findByText('Photo: Google')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(json).not.toHaveBeenCalled();
  });
});
