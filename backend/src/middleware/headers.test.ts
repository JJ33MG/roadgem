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

describe('corsOrigin: only our own sites read the API from a browser (29 Dec)', () => {
  it('lets our sites and same-origin requests through and refuses the rest as a 403, not a server error', async () => {
    const { corsOrigin } = await import('./headers');
    const { errorResponse } = await import('./errors');
    const check = corsOrigin(['https://roamgem.com']);
    const ask = (o?: string) => new Promise<{ err: unknown; ok?: boolean }>((r) => check(o, (err, ok) => r({ err, ok })));
    expect(await ask('https://roamgem.com')).toEqual({ err: null, ok: true });
    expect(await ask(undefined)).toEqual({ err: null, ok: true });
    const { err } = await ask('https://other.example');
    expect(errorResponse(err)).toEqual({ status: 403, body: { error: 'Origin not allowed' } });
  });
});
