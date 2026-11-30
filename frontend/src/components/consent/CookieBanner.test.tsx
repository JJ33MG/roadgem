import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { CookieBanner } from './CookieBanner';
import { readConsent } from '@/lib/consent';
import { resetPixelForTest } from '@/lib/pixel';

const show = (pixelId: string) => render(<MemoryRouter><CookieBanner pixelId={pixelId} /></MemoryRouter>);

describe('cookie banner', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPixelForTest();
  });

  it('stays away while there is nothing to choose (no Pixel configured)', () => {
    show('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers no and yes side by side, and remembers a no without loading anything', () => {
    show('123');
    const no = screen.getByRole('button', { name: 'Only necessary' });
    expect(screen.getByRole('button', { name: 'Accept all' })).toBeTruthy();
    fireEvent.click(no);
    expect(readConsent()?.marketing).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('script[src*="connect.facebook.net"]')).toBeNull();
  });
});
