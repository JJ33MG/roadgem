import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { TABLES } from './tables';

// 31 Dec: /pricing says which countries the costs cover; a country added to or taken from the tables must change that text.
describe('what /pricing says the costs cover', () => {
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    it(lang, () => {
      const { a6 } = JSON.parse(readFileSync(path.join(__dirname, `../../../frontend/src/i18n/${lang}.json`), 'utf8')).pricing as { a6: string };
      const name = new Intl.DisplayNames([lang], { type: 'region' });
      const codes = [...Object.keys(TABLES.tollPerTollKm), ...Object.keys(TABLES.vignettes)].sort();
      const all = ['AT', 'BE', 'CH', 'CZ', 'DE', 'ES', 'FR', 'GR', 'HR', 'HU', 'IT', 'PL', 'PT', 'RO', 'SI', 'SK', 'BG'].sort();
      const fold = (s: string) => s.toLowerCase();
      expect(all.filter((c) => fold(a6).includes(fold(name.of(c)!)))).toEqual(codes);
    });
  }
});
