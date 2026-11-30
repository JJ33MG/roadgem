// Cookie consent (30 Nov): nothing for marketing loads before a clear yes, "no" is as easy as "yes", and the
// choice can be changed at any time. The Meta Pixel only exists when an id is set and marketing was accepted.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_KEY, readConsent, saveConsent } from './consent';
import { loadPixel, pixelEvent, resetPixelForTest } from './pixel';

describe('consent', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    resetPixelForTest();
    delete (window as { fbq?: unknown }).fbq;
  });

  it('has no choice until the visitor makes one, and remembers it with a date', () => {
    expect(readConsent()).toBeNull();
    saveConsent({ marketing: false });
    const c = readConsent()!;
    expect(c.marketing).toBe(false);
    expect(c.at).toMatch(/^\d{4}-/);
  });

  it('ignores a stored choice it cannot read', () => {
    localStorage.setItem(CONSENT_KEY, '{nonsense');
    expect(readConsent()).toBeNull();
  });

  it('loads the Pixel only with an id and a yes to marketing', () => {
    expect(loadPixel('123')).toBe(false); // no choice yet
    saveConsent({ marketing: false });
    expect(loadPixel('123')).toBe(false);
    saveConsent({ marketing: true });
    expect(loadPixel('')).toBe(false); // no id configured
    expect(loadPixel('123')).toBe(true);
    expect(document.head.querySelector('script[src*="connect.facebook.net"]')).not.toBeNull();
  });

  it('sends events only once the Pixel is loaded', () => {
    const fbq = vi.fn();
    pixelEvent('Lead');
    expect(fbq).not.toHaveBeenCalled();
    saveConsent({ marketing: true });
    loadPixel('123');
    (window as unknown as { fbq: typeof fbq }).fbq = fbq;
    pixelEvent('Purchase', { value: 4.99, currency: 'EUR' });
    expect(fbq).toHaveBeenCalledWith('track', 'Purchase', { value: 4.99, currency: 'EUR' });
  });
});
