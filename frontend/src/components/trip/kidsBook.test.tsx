import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const lib = vi.hoisted(() => ({
  kidsBookStatus: vi.fn(),
  kidsBookPreview: vi.fn(),
  downloadKidsBook: vi.fn(async () => undefined),
  buyKidsBook: vi.fn(),
  splitNames: (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean),
  sampleBookUrl: (lang: string) => `/api/kids-book/samples/lake-garda?lang=${lang}`,
}));
vi.mock('@/lib/kidsBook', () => lib);
import { KidsBook } from './KidsBook';

const locked = { unlocked: false, plus: false, priceCents: 399, pages: 18 };
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('the activity book for the kids on the trip page', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens from a clear button and explains what is in it', async () => {
    lib.kidsBookStatus.mockResolvedValue(locked);
    wrap(<KidsBook tripId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Activity book for the kids' }));
    expect(await screen.findByText(/car bingo/)).toBeInTheDocument();
    expect(screen.getByText(/about 18 pages/)).toBeInTheDocument();
    expect(screen.getByText(/never saved/)).toBeInTheDocument();
  });

  it('shows a preview of three pages before paying, with the names and the chosen language', async () => {
    lib.kidsBookStatus.mockResolvedValue(locked);
    lib.kidsBookPreview.mockResolvedValue({ pages: ['data:image/png;base64,AAA', 'data:image/png;base64,BBB', 'data:image/png;base64,CCC'], total: 18 });
    wrap(<KidsBook tripId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Activity book for the kids' }));
    await screen.findByText(/car bingo/);
    fireEvent.change(screen.getByLabelText('Children\'s first names (optional)'), { target: { value: 'Emma, Lars' } });
    fireEvent.change(screen.getByLabelText('Language of the book'), { target: { value: 'nl' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show a preview' }));
    await waitFor(() => expect(lib.kidsBookPreview).toHaveBeenCalledWith('t1', 'nl', ['Emma', 'Lars']));
    expect(await screen.findByText('Preview: 3 of 18 pages')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Preview of page 1' })).toHaveAttribute('src', 'data:image/png;base64,AAA');
    expect(screen.getAllByRole('button', { name: /Preview of page/ })).toHaveLength(3);
  });

  it('sells the book for €3.99 only after the immediate-start consent', async () => {
    lib.kidsBookStatus.mockResolvedValue(locked);
    lib.buyKidsBook.mockResolvedValue('https://checkout.stripe.test/x');
    wrap(<KidsBook tripId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Activity book for the kids' }));
    const buy = await screen.findByRole('button', { name: /Buy the book for €3\.99/ });
    expect(buy).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(buy).toBeEnabled();
    expect(screen.getByRole('link', { name: /Free with Plus/ })).toHaveAttribute('href', '/pricing');
  });

  it('says payments are not open yet when the shop is closed', async () => {
    lib.kidsBookStatus.mockResolvedValue(locked);
    lib.buyKidsBook.mockRejectedValue(Object.assign(new Error('503'), { response: { status: 503 } }));
    wrap(<KidsBook tripId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Activity book for the kids' }));
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Buy the book/ }));
    expect(await screen.findByText(/Payments open soon/)).toBeInTheDocument();
  });

  it('Plus members download it straight away, free', async () => {
    lib.kidsBookStatus.mockResolvedValue({ ...locked, unlocked: true, plus: true });
    wrap(<KidsBook tripId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Activity book for the kids' }));
    expect(await screen.findByText('Free with RoamGem Plus.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Buy the book/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Download the PDF' }));
    await waitFor(() => expect(lib.downloadKidsBook).toHaveBeenCalledWith('t1', 'en', []));
  });

  it('still shows the price under React\'s strict mode (it mounts twice while developing)', async () => {
    lib.kidsBookStatus.mockResolvedValue(locked);
    render(<StrictMode><MemoryRouter><KidsBook tripId="t1" /></MemoryRouter></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Activity book for the kids' }));
    expect(await screen.findByText('€3.99, once, for this trip')).toBeInTheDocument();
  });

  it('opens by itself after paying and waits for the payment to arrive', async () => {
    lib.kidsBookStatus.mockResolvedValueOnce(locked).mockResolvedValue({ ...locked, unlocked: true });
    wrap(<KidsBook tripId="t1" paidReturn pollMs={5} />);
    expect(await screen.findByText('Thank you! Your book is ready.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download the PDF' })).toBeInTheDocument();
  });
});
