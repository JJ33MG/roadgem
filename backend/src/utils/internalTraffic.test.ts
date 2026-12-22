// Own traffic (22 Dec): trips and visits from our own scripts (video captures, checks) are marked internal, so the
// numbers for the ads test count only real visitors. A normal browser is never marked.
import { describe, expect, it } from 'vitest';
import { INTERNAL_HEADER, isAutomationAgent, isInternalRequest } from './internalTraffic';

const req = (ua: string | undefined, extra: Record<string, string> = {}) => ({ headers: { ...(ua === undefined ? {} : { 'user-agent': ua }), ...extra } });

describe('internal traffic', () => {
  it('never marks a real browser', () => {
    for (const ua of [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101',
      'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]',
    ]) {
      expect(isAutomationAgent(ua), ua).toBe(false);
      expect(isInternalRequest(req(ua)), ua).toBe(false);
    }
  });

  it('marks headless and automation browsers (Playwright, Puppeteer, Selenium)', () => {
    expect(isInternalRequest(req('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.6778.33 Safari/537.36'))).toBe(true);
    expect(isAutomationAgent('Mozilla/5.0 ... Chrome/120 Safari/537.36 Playwright/1.49')).toBe(true);
    expect(isAutomationAgent('PhantomJS/2.1.1')).toBe(true);
  });

  it('marks scripts that are no browser (curl, Python, Node) and a request without any user agent', () => {
    for (const ua of ['curl/8.5.0', 'Wget/1.21', 'python-requests/2.32.3', 'Python-urllib/3.12', 'node', 'undici', 'node-fetch/1.0', 'axios/1.7.9', 'Go-http-client/2.0', 'HTTPie/3.2.2', '', undefined]) {
      expect(isInternalRequest(req(ua)), String(ua)).toBe(true);
    }
  });

  it('marks a request carrying our own marker, and only the exact value 1', () => {
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(INTERNAL_HEADER).toBe('x-rg-internal');
    expect(isInternalRequest(req(chrome, { 'x-rg-internal': '1' }))).toBe(true);
    expect(isInternalRequest(req(chrome, { 'x-rg-internal': '0' }))).toBe(false);
    expect(isInternalRequest(req(chrome, { 'x-rg-internal': 'yes' }))).toBe(false);
  });
});
