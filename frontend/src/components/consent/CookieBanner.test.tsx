import { afterEach, describe, expect, it, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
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

  it('on a phone: one short line that names both pixels, the long text one tap away, Privacy and both choices as before (25 Dec)', () => {
    show('123', 'TT123');
    const dialog = screen.getByRole('dialog');
    const short = screen.getByText(/^May we use the Meta Pixel and the TikTok Pixel/);
    expect(short.textContent!.length).toBeLessThanOrEqual(90);
    expect(short.closest('.md\\:hidden')).not.toBeNull();
    const long = screen.getByText(/RoamGem only stores what it needs to work/);
    const more = screen.getByRole('button', { name: 'More' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(long.closest('[data-cookie-long]')!.className).toMatch(/(^| )hidden md:block/);
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true');
    expect(long.closest('[data-cookie-long]')!.className).not.toMatch(/(^| )hidden( |$)/);
    expect(dialog.querySelectorAll('a[href="/privacy"]').length).toBeGreaterThan(0);
    const [no, yes] = [screen.getByRole('button', { name: 'Only necessary' }), screen.getByRole('button', { name: 'Accept all' })];
    expect(no.className).toBe(yes.className);
    expect(dialog.querySelector('input')).toBeNull();
  });
});

describe('on a trip opened from an ad the question waits for the first screen (26 Dec)', () => {
  beforeEach(() => { localStorage.clear(); document.head.innerHTML = ''; resetPixelForTest(); vi.useFakeTimers(); vi.spyOn(performance, 'now').mockReturnValue(1500); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><CookieBanner pixelId="123" tiktokId="TT1" /></MemoryRouter>);
  const pixels = () => document.querySelector('script[src*="connect.facebook.net"], script[src*="tiktok"]');

  it('comes 5 seconds after the page was opened, and loads nothing before the choice', () => {
    open('/trips/t1?from_ad=story-split');
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => { vi.advanceTimersByTime(3400); });
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => { vi.advanceTimersByTime(200); });
    expect(screen.getByRole('button', { name: 'Only necessary' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept all' })).toBeInTheDocument();
    expect(pixels()).toBeNull();
  });
  it('comes with the first scroll when that is earlier', () => {
    open('/trips/t1?from_ad=story-split');
    fireEvent.scroll(window);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(pixels()).toBeNull();
  });
  it('comes at once on every other page', () => {
    open('/trips/t1');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
