import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 28 Dec: robots.txt closed all of /api/, but the cost, road trip and train pages read their content there. A search
// engine that renders the page could not load it and saw "We could not find this route" on 4,000 pages.
const rules = readFileSync(join(__dirname, '../../public/robots.txt'), 'utf8').split('\n')
  .map((l) => l.match(/^(Allow|Disallow):\s*(\S+)/)).filter((m): m is RegExpMatchArray => !!m).map((m) => ({ allow: m[1] === 'Allow', path: m[2] }));
/** Google's and Bing's rule: the longest matching path wins. */
const allowed = (path: string) => rules.filter((r) => path.startsWith(r.path)).sort((a, b) => b.path.length - a.path.length)[0]?.allow ?? true;

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(f) && !/\.test\./.test(f) ? [p] : []; });

describe('robots.txt', () => {
  it('lets a search engine read what the indexed cost, road trip and train pages load', () => {
    const gets = ['roads', 'trains'].flatMap((d) => files(join(__dirname, '../pages', d))).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/apiClient\.get(?:<.*>)?\([`'](\/[a-z-]+)/g)].map((m) => m[1]));
    expect(new Set(gets)).toEqual(new Set(['/road-costs', '/road-trips', '/train-routes']));
    for (const g of gets) expect(allowed(`/api${g}/x`), g).toBe(true);
  });
  it('keeps the rest of the API closed', () => {
    for (const p of ['/api/trips/abc', '/api/user/trips', '/api/track/visit', '/api/stats', '/api/auth/me']) expect(allowed(p), p).toBe(false);
  });
});
