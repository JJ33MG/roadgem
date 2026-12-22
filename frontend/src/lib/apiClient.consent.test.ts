// Conversions API (22 Dec): the server may tell Meta about a trip, account or payment only after a marketing yes.
// The API client says so with x-rg-consent, plus Meta's own _fbp/_fbc cookies; without a yes neither is sent.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { apiClient } from './apiClient';
import { saveConsent } from './consent';

async function sentHeaders(): Promise<Record<string, unknown>> {
  let seen: Record<string, unknown> = {};
  const res = await apiClient.get('/x', {
    adapter: async (config: InternalAxiosRequestConfig) => {
      seen = { ...(config.headers as unknown as Record<string, unknown>) };
      return { data: null, status: 200, statusText: 'OK', headers: {}, config };
    },
  });
  expect(res.status).toBe(200);
  return seen;
}

describe('API client and marketing consent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    document.cookie = '_fbp=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('sends no consent flag and no Meta cookies without a yes', async () => {
    document.cookie = '_fbp=fb.1.1700000000000.42; path=/';
    let h = await sentHeaders();
    expect(h['x-rg-consent']).toBeUndefined();
    expect(h['x-rg-fb']).toBeUndefined();
    saveConsent({ marketing: false });
    h = await sentHeaders();
    expect(h['x-rg-consent']).toBeUndefined();
  });

  it('after a yes: the flag and the _fbp cookie', async () => {
    saveConsent({ marketing: true });
    document.cookie = '_fbp=fb.1.1700000000000.42; path=/';
    const h = await sentHeaders();
    expect(h['x-rg-consent']).toBe('1');
    expect(h['x-rg-fb']).toBe('fb.1.1700000000000.42|');
  });
});
