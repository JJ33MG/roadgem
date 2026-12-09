import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const login = vi.fn().mockResolvedValue(undefined);
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ login, user: null, isLoading: false }) }));
import { AxiosError, AxiosHeaders } from 'axios';
import { LoginPage } from './LoginPage';

describe('LoginPage', () => {
  it('goes back to the page that asked for the login', async () => {
    render(
      <MemoryRouter initialEntries={['/login?next=%2Fcommunity%2Fpost%3FgemId%3Dg1']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/community/post" element={<p>Post page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.c' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /log in/i }));
    await waitFor(() => expect(screen.getByText('Post page')).toBeInTheDocument());
  });

  it('shows the server\'s own words when the password is wrong, not a status code', async () => {
    const res = { status: 401, data: { error: 'Invalid email or password' }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
    login.mockRejectedValueOnce(new AxiosError('Request failed with status code 401', 'ERR_BAD_REQUEST', undefined, undefined, res));
    render(<MemoryRouter initialEntries={['/login']}><Routes><Route path="/login" element={<LoginPage />} /></Routes></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.c' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /log in/i }));
    await waitFor(() => expect(screen.getByText('Invalid email or password')).toBeInTheDocument());
    expect(screen.queryByText(/status code/)).toBeNull();
  });

  it('links to the forgot-password page', () => {
    render(<MemoryRouter initialEntries={['/login']}><Routes><Route path="/login" element={<LoginPage />} /></Routes></MemoryRouter>);
    expect(screen.getByRole('link', { name: /forgot your password/i })).toHaveAttribute('href', '/forgot-password');
  });
});
