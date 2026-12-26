import React from 'react';
import ReactDOM from 'react-dom/client';
import { languageReady } from './i18n';
import App from './App';
import { registerSW } from 'virtual:pwa-register';
import { startAttribution } from './lib/attribution';
import { baseURL } from './lib/apiClient';
import { preloadTripPage } from './pages/tripPageRoute';
// Fonts from our own server, not Google's (no visitor IP goes to Google for a font; 30 Nov).
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/500.css';
import '@fontsource/figtree/600.css';
// The homepage's display face.
import '@fontsource/bricolage-grotesque/500.css';
import '@fontsource/bricolage-grotesque/700.css';
import './styles/index.css';

// A new version of the site takes over straight away (the page reloads once). On a first visit there is no old version:
// the worker then waits until the page has long loaded (26 Dec: its 3 MB of files for offline use shared a phone's slow
// line with the page itself).
if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) registerSW({ immediate: true });
else window.addEventListener('load', () => window.setTimeout(() => registerSW({ immediate: true }), 10_000), { once: true });

// Where this visit came from (first-party, see lib/attribution.ts), before the app changes the address.
startAttribution(baseURL);

// The visitor's language first; and on a trip whose first screen the server already painted (an ad's landing, 26 Dec) the
// trip page too, so that screen stays until the same screen of the app replaces it in one go.
void Promise.all([languageReady, document.getElementById('ad-first') ? preloadTripPage() : undefined]).then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
