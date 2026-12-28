var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
import postcss from 'postcss';
/** The classes the server's first screen uses (backend/src/seo/adLanding.ts; its test fails when one is missing here). */
export var FIRST_SCREEN_CLASSES = [
    // the page and its header, as Header.tsx
    'flex', 'min-h-screen', 'flex-col', 'flex-1', 'bg-paper', 'text-ink', 'text-ink-2', 'site-header', 'sticky', 'top-0', 'z-50', 'border-b', 'border', 'border-rule',
    'mx-auto', 'max-w-[1240px]', 'items-center', 'justify-between', 'justify-center', 'gap-24', 'gap-12', 'gap-8', 'gap-[28px]', 'px-16', 'py-12', 'md:px-40', 'font-display', 'text-[24px]', 'no-underline',
    'hidden', 'lg:flex', 'lg:hidden', 'nav-link', 'whitespace-nowrap', 'text-[17px]', 'btn-header', 'lang', 'lang-button', 'h-[48px]', 'w-[48px]', 'rounded-btn',
    // the first screen and the days under it, as AdHero.tsx and TripResultsPage.tsx
    'ad-hero', 'is-long', 'is-low', 'ad-hero-photo', 'ad-hero-tag', 'ad-hero-text', 'ad-hero-title', 'ad-hero-stats', 'ad-hero-cta', 'ad-hero-form', 'ad-hero-from', 'ad-hero-links',
    'trip-page', 'is-ad', 'trip-layout', 'trip-map-col', 'trip-map-frame', 'trip-plan-col', 'trip-plan', 'trip-tabs', 'trip-tab', 'trip-card', 'trip-day-title', 'text-[16px]', 'text-muted', 'mt-4', 'ad-day-list',
];
var allowed = new Set(FIRST_SCREEN_CLASSES);
var fits = function (selector) {
    var _a;
    if (/#(?!trip-days)/.test(selector) || /::?(selection|-webkit|-moz|file|placeholder)/.test(selector))
        return false;
    var classes = ((_a = selector.match(/\.(?:\\.|[\w-])+/g)) !== null && _a !== void 0 ? _a : []).map(function (c) { return c.slice(1).replace(/\\/g, ''); });
    return classes.every(function (c) { return allowed.has(c); });
};
/** The rules of the built stylesheet that the first screen needs: element rules, and rules whose every class it uses. */
export function criticalCss(css) {
    var root = postcss.parse(css);
    var walk = function (nodes) {
        var _a;
        for (var _i = 0, _b = __spreadArray([], (nodes !== null && nodes !== void 0 ? nodes : []), true); _i < _b.length; _i++) {
            var n = _b[_i];
            if (n.type === 'comment')
                n.remove();
            else if (n.type === 'rule') {
                var keep = n.selectors.filter(fits);
                if (keep.length)
                    n.selectors = keep;
                else
                    n.remove();
            }
            else if (n.type === 'atrule') {
                var a = n;
                // The site's fonts come with the full stylesheet: the photo goes first (the text shows in Arial, just as wide).
                if (!['media', 'supports'].includes(a.name) || /print/.test(a.params))
                    a.remove();
                else {
                    walk(a.nodes);
                    if (!((_a = a.nodes) === null || _a === void 0 ? void 0 : _a.length))
                        a.remove();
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
export function adLandingPlugin() {
    return {
        name: 'roamgem-ad-landing',
        apply: 'build',
        enforce: 'post',
        generateBundle: function (_options, bundle) {
            var _a, _b;
            var chunks = Object.values(bundle).flatMap(function (f) { return (f.type === 'chunk' ? [f] : []); });
            var entry = chunks.find(function (c) { return c.isEntry; });
            var page = chunks.find(function (c) { var _a; return (_a = c.facadeModuleId) === null || _a === void 0 ? void 0 : _a.endsWith('/src/pages/TripResultsPage.tsx'); });
            if (!entry || !page)
                this.error('ad-landing: the entry or the trip page chunk was not found');
            var cssFile = Array.from((_b = (_a = entry.viteMetadata) === null || _a === void 0 ? void 0 : _a.importedCss) !== null && _b !== void 0 ? _b : [])[0];
            var css = cssFile ? bundle[cssFile] : undefined;
            if (!css || css.type !== 'asset')
                this.error('ad-landing: the stylesheet was not found');
            var all = new Set();
            var add = function (file) {
                if (all.has(file) || file === entry.fileName)
                    return;
                all.add(file);
                var c = bundle[file];
                if ((c === null || c === void 0 ? void 0 : c.type) === 'chunk')
                    c.imports.forEach(add);
            };
            add(page.fileName);
            var lang = Object.fromEntries(chunks.flatMap(function (c) {
                var _a, _b;
                var code = (_b = /\/src\/i18n\/([a-z]{2})\.json$/.exec((_a = c.facadeModuleId) !== null && _a !== void 0 ? _a : '')) === null || _b === void 0 ? void 0 : _b[1];
                return code ? [[code, "/".concat(c.fileName)]] : [];
            }));
            this.emitFile({
                type: 'asset',
                fileName: 'ad-landing.json',
                source: JSON.stringify({ css: criticalCss(String(css.source)), entry: "/".concat(entry.fileName), entryCss: "/".concat(cssFile), preload: Array.from(all).map(function (f) { return "/".concat(f); }), lang: lang }),
            });
        },
    };
}
