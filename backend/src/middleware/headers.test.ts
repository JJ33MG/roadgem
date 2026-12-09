import { describe, expect, it } from 'vitest';
import { cacheFor, SECURITY_HEADERS } from './headers';

describe('site headers', () => {
  it('keeps hashed build files for a year, the rest briefly', () => {
    expect(cacheFor('/assets/index-D5nZUm0z.js')).toBe('public, max-age=31536000, immutable');
    expect(cacheFor('/sw.js')).toBe('no-cache');
    expect(cacheFor('/photos/burgos.jpg')).toBe('public, max-age=3600');
  });
  it('sends the basic security headers', () => {
    expect(SECURITY_HEADERS['Strict-Transport-Security']).toMatch(/max-age=\d+/);
    expect(SECURITY_HEADERS['X-Content-Type-Options']).toBe('nosniff');
    expect(SECURITY_HEADERS['Content-Security-Policy']).toBe("frame-ancestors 'self'");
  });
});
