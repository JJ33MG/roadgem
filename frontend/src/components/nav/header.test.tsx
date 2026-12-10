import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: null, logout: () => {} }) }));
import { Header } from './Header';
import { Footer } from './Footer';

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><Header /><Footer /></MemoryRouter>);

describe('Header', () => {
  it('links the planner, the road trips, the costs and the prices; the community lives in the footer', () => {
    at('/pricing');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/plan', '/road-trips', '/costs', '/pricing']);
    expect(within(nav).queryByRole('link', { name: 'Community' })).toBeNull();
    expect(within(screen.getByRole('navigation', { name: 'Footer' })).getByRole('link', { name: 'Community' })).toHaveAttribute('href', '/community');
  });

  it('takes the night ground on the homepage only', () => {
    const home = at('/');
    expect(home.container.querySelector('header')).toHaveClass('theme-night');
    expect(home.container.querySelector('footer')).toHaveClass('theme-night');
    expect(screen.getByRole('link', { name: 'RoamGem' })).toHaveAttribute('href', '/');
    home.unmount();
    const other = at('/plan');
    expect(other.container.querySelector('header')).not.toHaveClass('theme-night');
    expect(other.container.querySelector('footer')).not.toHaveClass('theme-night');
  });
});
