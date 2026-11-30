import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';

const del = vi.fn().mockResolvedValue({ data: { deleted: true } });
vi.mock('@/lib/apiClient', () => ({ apiClient: { delete: (...a: unknown[]) => del(...a), get: vi.fn() } }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'Ann@Example.com' }, logout: vi.fn() }) }));

const { AccountData } = await import('./AccountData');

describe('your data', () => {
  it('deletes only after the email address is typed again, and sends it as the confirmation', async () => {
    render(<MemoryRouter><AccountData /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
    const forGood = screen.getByRole('button', { name: 'Delete for good' }) as HTMLButtonElement;
    expect(forGood.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Type your email address to confirm'), { target: { value: 'ann@example.com' } });
    expect(forGood.disabled).toBe(false);
    fireEvent.click(forGood);
    await vi.waitFor(() => expect(del).toHaveBeenCalledWith('/auth/me', { data: { confirm: 'ann@example.com' } }));
  });
});
