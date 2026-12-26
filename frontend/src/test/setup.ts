import '@testing-library/jest-dom/vitest';
// Tests read the English texts; the other languages are there at once (the app fetches the visitor's own).
import i18n, { loadLanguage, LANGUAGES } from '@/i18n';
await Promise.all(LANGUAGES.map((l) => loadLanguage(l.code)));
void i18n.changeLanguage('en');
