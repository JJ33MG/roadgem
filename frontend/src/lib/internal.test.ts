// Own traffic (22 Dec): our own scripts open the site once with ?rg_internal=1; from then on that browser's trips and
// visits are marked internal and left out of the numbers. A normal visitor never has the mark.
import { beforeEach, describe, expect, it } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { INTERNAL_KEY, isInternal, noteInternalFlag } from './internal';
import { apiClient } from './apiClient';

const SITE = 'https://roamgem.com';

async function sentHeaders(): Promise<Record<string, unknown>> {
  let seen: Record<string, unknown> = {};
  await apiClient.get('/x', {
    adapter: async (config: InternalAxiosRequestConfig) => {
      seen = { ...(config.headers as unknown as Record<string, unknown>) };
      return { data: null, status: 200, statusText: 'OK', headers: {}, config };
    },
  });
  return seen;
}

describe('internal marker', () => {
  beforeEach(() => localStorage.clear());

  it('is off for a normal visit, also with other query parameters', () => {
    expect(noteInternalFlag(`${SITE}/plan?utm_source=youtube`)).toBe(false);
    expect(isInternal()).toBe(false);
    expect(localStorage.getItem(INTERNAL_KEY)).toBeNull();
  });

  it('is set by ?rg_internal=1, kept for later pages, and cleared by ?rg_internal=0', () => {
    expect(noteInternalFlag(`${SITE}/plan?rg_internal=1`)).toBe(true);
    expect(noteInternalFlag(`${SITE}/trips/abc`)).toBe(true);
    expect(isInternal()).toBe(true);
    expect(noteInternalFlag(`${SITE}/?rg_internal=0`)).toBe(false);
    expect(isInternal()).toBe(false);
  });

  it('ignores other values and never breaks on blocked storage or a bad address', () => {
    expect(noteInternalFlag(`${SITE}/?rg_internal=yes`)).toBe(false);
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(noteInternalFlag(`${SITE}/?rg_internal=1`, blocked)).toBe(false);
    expect(isInternal(blocked)).toBe(false);
    expect(noteInternalFlag('not a url')).toBe(false);
  });

  it('the API client sends x-rg-internal only for a marked browser', async () => {
    expect((await sentHeaders())['x-rg-internal']).toBeUndefined();
    noteInternalFlag(`${SITE}/plan?rg_internal=1`);
    expect((await sentHeaders())['x-rg-internal']).toBe('1');
  });
});
