// The photo proxy only asks Google for photos: a reference is a photo name and nothing else (29 Dec).
import express from 'express';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
vi.mock('axios', () => ({ default: { get } }));
vi.mock('../utils/prisma', () => ({ prisma: {} }));
import photosRouter from './photos';

describe('GET /api/photos/image/:photoReference', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']>;
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_MAPS_API_KEY = 'k';
    get.mockImplementation(async () => ({ headers: { 'content-type': 'image/png' }, data: Readable.from([Buffer.from('img')]) }));
    server = express().use('/api/photos', photosRouter).listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/photos/image/`;
  });
  afterEach(() => server.close());

  it('serves new photo names and older references', async () => {
    for (const ref of ['places/ChIJ_1-a/photos/AbC_-9', 'AUac_old-ref9']) {
      const r = await fetch(base + encodeURIComponent(ref));
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toBe('image/png');
      expect(await r.text()).toBe('img');
    }
    expect(get.mock.calls[0][0]).toBe('https://places.googleapis.com/v1/places/ChIJ_1-a/photos/AbC_-9/media?maxWidthPx=800&key=k');
  });

  it('answers 404 without asking Google for anything that is not a photo name', async () => {
    for (const ref of ['places/ChIJ1?fields=*', 'places/a/photos/../..', 'places/a/photos/b/c', 'places/a/photos/b#', 'old&x=1', 'old ref']) {
      expect((await fetch(base + encodeURIComponent(ref))).status).toBe(404);
    }
    expect(get).not.toHaveBeenCalled();
  });

  it('never passes on an answer that is not an image', async () => {
    get.mockResolvedValueOnce({ headers: { 'content-type': 'application/json' }, data: Readable.from(['{"a":1}']) });
    const r = await fetch(`${base}abc`);
    expect(r.status).toBe(404);
    expect(await r.text()).not.toContain('"a":1');
  });
});
