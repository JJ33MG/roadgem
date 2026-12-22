import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, formatNumber, midSentence } from './format';

describe('money, dates and numbers per language', () => {
  it('writes euros the local way', () => {
    expect(formatMoney(9, 'en')).toBe('€9.00');
    expect(formatMoney(9, 'nl')).toMatch(/€\s?9,00/);
    expect(formatMoney(1234.5, 'de')).toMatch(/1\.234,50\s?€/);
    expect(formatMoney(12, 'en', { whole: true })).toBe('€12');
  });
  it('writes dates and numbers the local way', () => {
    expect(formatDate('2026-11-27', 'nl')).toContain('nov');
    expect(formatDate('2026-11-27', 'en')).toContain('Nov');
    expect(formatNumber(54724, 'en')).toBe('54,724');
    expect(formatNumber(54724, 'de')).toBe('54.724');
  });
});

// Live check 22 Dec: "campingplätze oder hotels" — German nouns keep their capital mid-sentence.
describe('midSentence: a label used inside a sentence', () => {
  it('lower-cases where the language does', () => {
    expect(midSentence('Campsites', 'en')).toBe('campsites');
    expect(midSentence('Campings', 'nl')).toBe('campings');
    expect(midSentence('Hôtels', 'fr')).toBe('hôtels');
  });
  it('keeps German nouns capitalised', () => {
    expect(midSentence('Campingplätze', 'de')).toBe('Campingplätze');
    expect(midSentence('Hotels', 'de')).toBe('Hotels');
  });
});
