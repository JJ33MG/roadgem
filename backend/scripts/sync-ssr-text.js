// Copies the app's own texts that the server-written page content uses (src/seo/ssrTextData.json) from the frontend's
// translation files, so what a crawler reads before the app starts is word for word what the app shows.
// Run from backend/: node scripts/sync-ssr-text.js  (src/seo/ssrBody.test.ts fails when the copy is out of date).
const fs = require('fs');
const path = require('path');

const LANGS = ['en', 'nl', 'fr', 'de', 'es', 'it'];
/** Whole sections, or [section, keys] for a few keys of a big one. */
const PICK = [
  'nav', 'gift', 'home2', 'pricing', 'vehicle', 'costWarning', 'rt', 'cp', 'privacy', 'terms', 'notFound',
  ['footer', ['label', 'privacy', 'terms']], ['cm', ['title', 'lead', 'topExplorers', 'post', 'moments', 'week']], 'ex', 'planner', 'stay', 'filter', 'filterGroup',
  'adTrip', ['trip', ['day', 'daysNav']],
];

function pick(all) {
  const out = {};
  for (const p of PICK) {
    const [section, keys] = Array.isArray(p) ? p : [p, null];
    const src = all[section];
    if (!src) continue;
    out[section] = keys ? Object.fromEntries(keys.filter((k) => k in src).map((k) => [k, src[k]])) : src;
  }
  return out;
}

/** The prices the app shows (PRICE_EUR in frontend/src/hooks/usePurchaseEvent.ts). */
function prices(frontendSrc) {
  const src = fs.readFileSync(path.join(frontendSrc, 'hooks/usePurchaseEvent.ts'), 'utf8');
  const body = /PRICE_EUR = \{([^}]*)\}/.exec(src);
  if (!body) throw new Error('PRICE_EUR not found');
  return Object.fromEntries([...body[1].matchAll(/(\w+): ([\d.]+)/g)].map((m) => [m[1], Number(m[2])]));
}

function build(frontendSrc) {
  const i18n = path.join(frontendSrc, 'i18n');
  return {
    prices: prices(frontendSrc),
    ...Object.fromEntries(LANGS.map((l) => [l, pick(JSON.parse(fs.readFileSync(path.join(i18n, `${l}.json`), 'utf8')))])),
  };
}

module.exports = { build };

if (require.main === module) {
  const out = path.join(__dirname, '../src/seo/ssrTextData.json');
  fs.writeFileSync(out, JSON.stringify(build(path.join(__dirname, '../../frontend/src')), null, 1) + '\n');
  console.log(`wrote ${out}`);
}
