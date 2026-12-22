// 9 Dec QA (S9): every photo shows who took it; Google and CC licences require it.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const google = vi.fn();
const commons = vi.fn();
vi.mock('../utils/google', async (orig) => ({ ...(await orig<typeof import('../utils/google')>()), photoAuthor: (...a: unknown[]) => google(...a) }));
vi.mock('../utils/commonsPhoto', async (orig) => ({ ...(await orig<typeof import('../utils/commonsPhoto')>()), commonsCredit: (...a: unknown[]) => commons(...a) }));
vi.mock('../utils/prisma', () => ({ prisma: {} }));

describe('photoCreditOf: the credit of a photo RoamGem serves', () => {
  beforeEach(() => { google.mockReset(); commons.mockReset(); process.env.GOOGLE_MAPS_API_KEY = 'k'; });

  it('asks Google for the author of a place photo', async () => {
    google.mockResolvedValue({ author: 'Jan', authorUrl: 'https://maps.google.com/maps/contrib/1' });
    const { photoCreditOf } = await import('./photos');
    expect(await photoCreditOf('/api/photos/image/places%2FChIJ1%2Fphotos%2FAbC')).toEqual({ author: 'Jan', authorUrl: 'https://maps.google.com/maps/contrib/1' });
    expect(google).toHaveBeenCalledWith('ChIJ1', 'k', 'places/ChIJ1/photos/AbC');
    await photoCreditOf('/api/photos/place/ChIJ2');
    expect(google).toHaveBeenLastCalledWith('ChIJ2', 'k', undefined);
  });

  it('asks Commons for the author and licence of a Commons photo', async () => {
    commons.mockResolvedValue({ author: 'Anna', licence: 'CC BY-SA 4.0', pageUrl: 'https://commons.wikimedia.org/wiki/File:A_b.jpg' });
    const { photoCreditOf } = await import('./photos');
    expect(await photoCreditOf('/api/photos/commons/A%20b.jpg')).toEqual({ author: 'Anna', licence: 'CC BY-SA 4.0', pageUrl: 'https://commons.wikimedia.org/wiki/File:A_b.jpg' });
    expect(commons).toHaveBeenCalledWith('A b.jpg');
  });

  it('knows nothing of other addresses', async () => {
    const { photoCreditOf } = await import('./photos');
    expect(await photoCreditOf('https://evil.example/x.jpg')).toBeNull();
    expect(await photoCreditOf('/api/photos/image/oldref123')).toBeNull();
    expect(google).not.toHaveBeenCalled();
  });
});

// Live check 22 Dec: an unknown credit answered 404, which browsers log as an error on every trip page.
describe('GET /api/photos/credit', () => {
  const call = async (src: string) => {
    const { default: router } = await import('./photos');
    const layer = (router as unknown as { stack: { route?: { path: string; stack: { handle: Function }[] } }[] }).stack.find((l) => l.route?.path === '/credit')!;
    const res = { statusCode: 200, body: undefined as unknown, headers: {} as Record<string, string>,
      status(c: number) { this.statusCode = c; return this; }, json(b: unknown) { this.body = b; return this; },
      set(k: string, v: string) { this.headers[k] = v; return this; }, end() { return this; }, sendStatus(c: number) { this.statusCode = c; return this; } };
    await layer.route!.stack[0].handle({ query: { src } }, res, () => {});
    return res;
  };
  beforeEach(() => { google.mockReset(); commons.mockReset(); });

  it('answers 204 (no body, not cached) when no credit is known', async () => {
    const res = await call('/api/photos/image/oldref123');
    expect(res.statusCode).toBe(204);
    expect(res.body).toBeUndefined();
    expect(res.headers['Cache-Control']).toBeUndefined();
  });

  it('answers the credit when known', async () => {
    commons.mockResolvedValue({ author: 'Anna', licence: 'CC BY-SA 4.0' });
    const res = await call('/api/photos/commons/A.jpg');
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ author: 'Anna', licence: 'CC BY-SA 4.0' });
  });
});
