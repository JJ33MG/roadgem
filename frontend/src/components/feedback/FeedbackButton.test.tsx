import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeedbackButton } from './FeedbackButton';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiClient', () => ({ apiClient: { post } }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

// 27 Nov: testers report a bug or an idea in two clicks, from any page.
describe('FeedbackButton', () => {
  it('sends the type, the message, the page and an email, then thanks the tester', async () => {
    post.mockResolvedValue({ data: { ok: true } });
    render(<MemoryRouter initialEntries={['/trips/t1']}><FeedbackButton /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Bug' }));
    fireEvent.change(screen.getByLabelText('What happened or what would you like?'), { target: { value: 'Day 2 map is empty' } });
    fireEvent.change(screen.getByLabelText('Your email (optional, for a reply)'), { target: { value: 't@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/feedback', { type: 'bug', message: 'Day 2 map is empty', page: '/trips/t1', email: 't@example.com' }));
    expect(await screen.findByText('Thanks! We read every message.')).toBeInTheDocument();
  });

  it('does not send an empty message', () => {
    render(<MemoryRouter><FeedbackButton /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });
});

// Live check 22 Dec: at 390px the round button covered the right edge of the "To" field and the cost page's button.
describe('FeedbackButton never covers a field or a button', () => {
  const original = document.elementsFromPoint;
  afterEach(() => { document.elementsFromPoint = original; document.body.innerHTML = ''; });

  it('steps aside while a field or button lies under it, and comes back when the page moves on', async () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    let under: Element[] = [input, document.body];
    document.elementsFromPoint = (() => under) as typeof document.elementsFromPoint;
    render(<MemoryRouter><FeedbackButton /></MemoryRouter>);
    const fab = screen.getByRole('button', { name: 'Feedback' });
    await waitFor(() => expect(fab).toHaveClass('is-tucked'));
    under = [document.body];
    fireEvent.scroll(window);
    await waitFor(() => expect(fab).not.toHaveClass('is-tucked'));
  });

  it('steps aside while the traveller types in a field', async () => {
    document.elementsFromPoint = (() => [document.body]) as typeof document.elementsFromPoint;
    const input = document.createElement('input');
    document.body.appendChild(input);
    render(<MemoryRouter><FeedbackButton /></MemoryRouter>);
    const fab = screen.getByRole('button', { name: 'Feedback' });
    expect(fab).not.toHaveClass('is-tucked');
    input.focus();
    fireEvent.focusIn(input);
    await waitFor(() => expect(fab).toHaveClass('is-tucked'));
    input.blur();
    fireEvent.focusOut(input);
    await waitFor(() => expect(fab).not.toHaveClass('is-tucked'));
  });
});
