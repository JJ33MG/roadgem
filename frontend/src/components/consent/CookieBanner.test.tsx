import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { CookieBanner } from './CookieBanner';
import { readConsent } from '@/lib/consent';
import { resetPixelForTest } from '@/lib/pixel';

const show = (pixelId: string, tiktokId = '') =>
  render(<MemoryRouter><CookieBanner pixelId={pixelId} tiktokId={tiktokId} /></MemoryRouter>);

describe('cookie banner', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    resetPixelForTest();
    delete (window as { ttq?: unknown }).ttq;
    delete (window as { fbq?: unknown }).fbq;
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

  it('asks too when only the TikTok Pixel is configured, and loads nothing from TikTok on a no (10 Dec)', () => {
    show('', 'TT123');
    fireEvent.click(screen.getByRole('button', { name: 'Only necessary' }));
    expect(readConsent()?.marketing).toBe(false);
    expect(document.querySelector('script[src*="analytics.tiktok.com"]')).toBeNull();
    expect((window as { ttq?: unknown }).ttq).toBeUndefined();
  });

  it('loads both pixels after a yes', () => {
    show('123', 'TT123');
    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
    expect(document.querySelector('script[src*="connect.facebook.net"]')).not.toBeNull();
    expect(document.querySelector('script[src*="analytics.tiktok.com/i18n/pixel/events.js"]')).not.toBeNull();
  });

  it('the banner text names TikTok as well as Meta', () => {
    show('123', 'TT123');
    expect(screen.getByRole('dialog').textContent).toMatch(/Meta Pixel.*TikTok Pixel/);
  });
});
