import { describe, expect, it } from 'vitest';
import { safeNext } from './safeNext';

describe('safeNext: after signing in the visitor stays on RoamGem (29 Dec)', () => {
  it('keeps a page of our own, with its query and hash', () => {
    for (const p of ['/dashboard', '/trips/abc?from_ad=x#keep-trip', '/pricing?plan=monthly&offer=popup50']) expect(safeNext(p)).toBe(p);
  });
  it('refuses every way to write another site', () => {
    for (const p of [null, '', 'dashboard', 'https://other.example', '//other.example', '/\\other.example', '/\t/other.example', '/.//other.example', 'javascript:alert(1)', '\\\\other.example']) {
      expect(safeNext(p)).toBeNull();
    }
  });
});
