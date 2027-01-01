import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 1 Jan: on a phone the price and the explanation shared one grid row, so "€4.99" was printed over the text.
describe('the price board on a phone', () => {
  const css = readFileSync('src/components/home/home.css', 'utf8');
  const phone = /@media \(max-width: 767px\) \{\s*\.hm-tariff ul[\s\S]*?\n\}/.exec(css)?.[0] ?? '';

  it('puts the explanation under the name and the price beside it, with a rule strong enough to win', () => {
    expect(phone).toMatch(/\.hm-tariff li p \{[^}]*grid-row: 2;/);
    expect(phone).toMatch(/\.hm-tariff li \.hm-num \{[^}]*grid-column: 2; grid-row: 1;/);
  });
});
