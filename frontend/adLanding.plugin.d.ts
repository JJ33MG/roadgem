import type { Plugin } from 'vite';
/** The classes the server's first screen uses (backend/src/seo/adLanding.ts; its test fails when one is missing here). */
export declare const FIRST_SCREEN_CLASSES: string[];
/** The rules of the built stylesheet that the first screen needs: element rules, and rules whose every class it uses. */
export declare function criticalCss(css: string): string;
/**
 * Writes ad-landing.json next to index.html (26 Dec): what the server needs to paint a trip's first screen before any
 * JavaScript and to load the rest without a waterfall. { css, entry, entryCss, preload, lang }.
 */
export declare function adLandingPlugin(): Plugin;
