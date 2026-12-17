import React from 'react';
import ReactDOM from 'react-dom/client';
import './i18n';
import App from './App';
import { registerSW } from 'virtual:pwa-register';
import { startAttribution } from './lib/attribution';
import { baseURL } from './lib/apiClient';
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

// A new version of the site takes over straight away (the page reloads once).
registerSW({ immediate: true });

// Where this visit came from (first-party, see lib/attribution.ts), before the app changes the address.
startAttribution(baseURL);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
