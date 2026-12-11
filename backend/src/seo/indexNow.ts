// IndexNow (11 Dec): on each deploy, tell Bing and the other IndexNow engines (Bing also feeds ChatGPT search) about
// the sitemap's new addresses, so the cost and road-trip pages are found before launch. Free; needs INDEXNOW_KEY, which
// is also served at https://roamgem.com/<key>.txt to prove the site is ours. Only addresses not sent before go out.
import type { PrismaClient } from '@prisma/client';

const AGENT = 'indexnow';
const HOST = 'roamgem.com';

export function sitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
}

export const validKey = (k: string | undefined): k is string => !!k && /^[A-Za-z0-9-]{8,128}$/.test(k);

export async function runIndexNow(
  db: Pick<PrismaClient, 'agentRun'>,
  { key, xml, fetchImpl = fetch }: { key: string | undefined; xml: string; fetchImpl?: typeof fetch },
): Promise<{ sent: number; skipped?: string }> {
  if (!key) return { sent: 0, skipped: 'no key' };
  const last = await db.agentRun.findFirst({ where: { agentName: AGENT, status: 'done' }, orderBy: { startedAt: 'desc' } });
  let before: string[] = [];
  try { before = last?.result ? JSON.parse(last.result) : []; } catch { /* start over */ }
  const all = sitemapLocs(xml);
  const seen = new Set(before);
  const fresh = all.filter((u) => !seen.has(u));
  if (!fresh.length) return { sent: 0 };
  for (let i = 0; i < fresh.length; i += 10_000) {
    const res = await fetchImpl('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: fresh.slice(i, i + 10_000) }),
    });
    if (!res.ok) throw new Error(`IndexNow ${res.status}`);
  }
  await db.agentRun.create({ data: { agentName: AGENT, status: 'done', finishedAt: new Date(), result: JSON.stringify([...new Set([...before, ...all])]) } });
  return { sent: fresh.length };
}
