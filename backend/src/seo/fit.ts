// Titles and descriptions that fit Google's result (17 Dec, the Brain's audit: 20 of 25 titles were cut off):
// a <title> of at most 65 characters and a meta description of 70 to 160. The app's tab title uses the same rule
// (frontend usePageTitle), so the server's title and the rendered page's title agree.
export const TITLE_MAX = 65;
export const DESC_MIN = 70;
export const DESC_MAX = 160;
export const BRAND_SUFFIX = ' | RoamGem';

const cut = (s: string, max: number) => {
  if (s.length <= max) return s;
  const head = s.slice(0, max - 1);
  return `${head.slice(0, Math.max(head.lastIndexOf(' '), max / 2)).replace(/[\s,;:.·–-]+$/, '')}…`;
};

/** The page's own title: the first candidate that still fits with " | RoamGem", else the first that fits alone. */
export function fitTitle(candidates: string[]): string {
  const c = candidates.map((s) => s.trim()).filter(Boolean);
  return c.find((s) => s.length + BRAND_SUFFIX.length <= TITLE_MAX) ?? c.find((s) => s.length <= TITLE_MAX) ?? cut(c[0] ?? '', TITLE_MAX);
}

/** The <title>: with the brand when it fits. */
export const fullTitle = (title: string) => (title.length + BRAND_SUFFIX.length <= TITLE_MAX ? `${title}${BRAND_SUFFIX}` : title);

/** The first candidate of 70 to 160 characters; else the longest one under 160, else the first cut at a word. */
export function fitDescription(candidates: string[]): string {
  const c = candidates.map((s) => s.trim()).filter(Boolean);
  return c.find((s) => s.length >= DESC_MIN && s.length <= DESC_MAX)
    ?? c.filter((s) => s.length <= DESC_MAX).sort((a, b) => b.length - a.length)[0]
    ?? cut(c[0] ?? '', DESC_MAX);
}
