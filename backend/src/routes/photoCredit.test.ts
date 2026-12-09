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
