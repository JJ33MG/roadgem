import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
// Tests read the English texts; the other languages are there at once (the app fetches the visitor's own).
import i18n, { loadLanguage, LANGUAGES } from '@/i18n';
await Promise.all(LANGUAGES.map((l) => loadLanguage(l.code)));
void i18n.changeLanguage('en');
// A busy machine draws a page in more than the default second (1 Jan: one findBy gave up while the page was fine).
configure({ asyncUtilTimeout: 4000 });
