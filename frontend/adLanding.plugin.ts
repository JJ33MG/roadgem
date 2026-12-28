import postcss, { type AtRule, type ChildNode, type Rule } from 'postcss';
import type { Plugin } from 'vite';

/** The classes the server's first screen uses (backend/src/seo/adLanding.ts; its test fails when one is missing here). */
export const FIRST_SCREEN_CLASSES = [
  // the page and its header, as Header.tsx
  'flex', 'min-h-screen', 'flex-col', 'flex-1', 'bg-paper', 'text-ink', 'text-ink-2', 'site-header', 'sticky', 'top-0', 'z-50', 'border-b', 'border', 'border-rule',
  'mx-auto', 'max-w-[1240px]', 'items-center', 'justify-between', 'justify-center', 'gap-24', 'gap-12', 'gap-8', 'gap-[28px]', 'px-16', 'py-12', 'md:px-40', 'font-display', 'text-[24px]', 'no-underline',
  'hidden', 'lg:flex', 'lg:hidden', 'nav-link', 'whitespace-nowrap', 'text-[17px]', 'btn-header', 'lang', 'lang-button', 'h-[48px]', 'w-[48px]', 'rounded-btn',
  // the first screen and the days under it, as AdHero.tsx and TripResultsPage.tsx
  'ad-hero', 'is-long', 'is-low', 'ad-hero-photo', 'ad-hero-tag', 'ad-hero-text', 'ad-hero-title', 'ad-hero-stats', 'ad-hero-cta', 'ad-hero-form', 'ad-hero-from', 'ad-hero-links',
  'trip-page', 'is-ad', 'trip-layout', 'trip-map-col', 'trip-map-frame', 'trip-plan-col', 'trip-plan', 'trip-tabs', 'trip-tab', 'trip-card', 'trip-day-title', 'text-[16px]', 'text-muted', 'mt-4', 'ad-day-list',
];

const allowed = new Set(FIRST_SCREEN_CLASSES);
const fits = (selector: string): boolean => {
  if (/#(?!trip-days)/.test(selector) || /::?(selection|-webkit|-moz|file|placeholder)/.test(selector)) return false;
  const classes = (selector.match(/\.(?:\\.|[\w-])+/g) ?? []).map((c) => c.slice(1).replace(/\\/g, ''));
  return classes.every((c) => allowed.has(c));
};

/** The rules of the built stylesheet that the first screen needs: element rules, and rules whose every class it uses. */
export function criticalCss(css: string): string {
  const root = postcss.parse(css);
  const walk = (nodes: ChildNode[] | undefined) => {
    for (const n of [...(nodes ?? [])]) {
      if (n.type === 'comment') n.remove();
      else if (n.type === 'rule') {
        const keep = (n as Rule).selectors.filter(fits);
        if (keep.length) (n as Rule).selectors = keep;
        else n.remove();
      } else if (n.type === 'atrule') {
        const a = n as AtRule;
        // The site's fonts come with the full stylesheet: the photo goes first (the text shows in Arial, just as wide).
        if (!['media', 'supports'].includes(a.name) || /print/.test(a.params)) a.remove();
        else {
          walk(a.nodes);
          if (!a.nodes?.length) a.remove();
        }
      }
    }
  };
  walk(root.nodes);
  return root.toString();
}

/**
 * Writes ad-landing.json next to index.html (26 Dec): what the server needs to paint a trip's first screen before any
 * JavaScript and to load the rest without a waterfall. { css, entry, entryCss, preload, lang }.
 */
export function adLandingPlugin(): Plugin {
  return {
    name: 'roamgem-ad-landing',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).flatMap((f) => (f.type === 'chunk' ? [f] : []));
      const entry = chunks.find((c) => c.isEntry);
      const page = chunks.find((c) => c.facadeModuleId?.endsWith('/src/pages/TripResultsPage.tsx'));
      if (!entry || !page) this.error('ad-landing: the entry or the trip page chunk was not found');
      const cssFile = Array.from(entry.viteMetadata?.importedCss ?? [])[0];
      const css = cssFile ? bundle[cssFile] : undefined;
      if (!css || css.type !== 'asset') this.error('ad-landing: the stylesheet was not found');
      const all = new Set<string>();
      const add = (file: string) => {
        if (all.has(file) || file === entry.fileName) return;
        all.add(file);
        const c = bundle[file];
        if (c?.type === 'chunk') c.imports.forEach(add);
      };
      add(page.fileName);
      const lang = Object.fromEntries(chunks.flatMap((c) => {
        const code = /\/src\/i18n\/([a-z]{2})\.json$/.exec(c.facadeModuleId ?? '')?.[1];
        return code ? [[code, `/${c.fileName}`]] : [];
      }));
      this.emitFile({
        type: 'asset',
        fileName: 'ad-landing.json',
        source: JSON.stringify({ css: criticalCss(String(css.source)), entry: `/${entry.fileName}`, entryCss: `/${cssFile}`, preload: Array.from(all).map((f) => `/${f}`), lang }),
      });
    },
  };
}
