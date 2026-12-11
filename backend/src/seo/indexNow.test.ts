import { describe, expect, it, vi } from 'vitest';
import { runIndexNow, sitemapLocs } from './indexNow';

const xml = `<urlset><url><loc>https://roamgem.com/</loc></url>
  <url><loc>https://roamgem.com/costs/a?lang=nl&amp;x=1</loc><xhtml:link rel="alternate" href="https://roamgem.com/other" /></url></urlset>`;

function db(last: string[] | null) {
  const created: Record<string, unknown>[] = [];
  return {
    created,
    agentRun: {
      findFirst: vi.fn(async () => (last ? { result: JSON.stringify(last) } : null)),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { created.push(data); return data; }),
    },
  };
}

describe('IndexNow (11 Dec: Bing, and the search behind ChatGPT, learn every new page on deploy)', () => {
  it('reads the page addresses from the sitemap, not the alternates', () => {
    expect(sitemapLocs(xml)).toEqual(['https://roamgem.com/', 'https://roamgem.com/costs/a?lang=nl&x=1']);
  });

  it('sends only addresses it has not sent before, with the key file on roamgem.com, and remembers them', async () => {
    const d = db(['https://roamgem.com/']);
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    const r = await runIndexNow(d as never, { key: 'k123', xml, fetchImpl: fetchImpl as never });
    expect(r).toEqual({ sent: 1 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.indexnow.org/indexnow');
    expect(JSON.parse(String(init.body))).toEqual({ host: 'roamgem.com', key: 'k123', keyLocation: 'https://roamgem.com/k123.txt', urlList: ['https://roamgem.com/costs/a?lang=nl&x=1'] });
    expect(JSON.parse(String(d.created[0].result))).toHaveLength(2);
  });

  it('does nothing without a key or when nothing is new, and remembers nothing when the send fails', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 403 }));
    expect(await runIndexNow(db(null) as never, { key: '', xml, fetchImpl: fetchImpl as never })).toEqual({ sent: 0, skipped: 'no key' });
    expect(await runIndexNow(db(sitemapLocs(xml)) as never, { key: 'k', xml, fetchImpl: fetchImpl as never })).toEqual({ sent: 0 });
    const d = db(null);
    await expect(runIndexNow(d as never, { key: 'k', xml, fetchImpl: fetchImpl as never })).rejects.toThrow(/403/);
    expect(d.created).toHaveLength(0);
  });
});
