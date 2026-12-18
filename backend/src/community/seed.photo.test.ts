import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('axios', () => ({ default: { get: (...a: unknown[]) => get(...a) } }));

import { commonsPhoto } from './seed';

// 18 Dec (2b8ae53): the town's name in a place's name is no proof a photo shows the place. The team moments
// pass the place's address too, so a photo of the town ("Cannes, July 2019") is never posted as "Le Suquet".
describe('team moment photos: a photo of the town is not a photo of the place (18 Dec)', () => {
  const place = { placeId: 'p', name: 'Le Suquet, quartier historique de Cannes', lat: 43.551, lng: 7.0105, address: '16 Rue Saint-Dizier, Cannes', rating: 4.6, reviews: 900, types: 'tourist_attraction' };
  const commonsPage = (title: string) => ({ title, index: 1, imageinfo: [{ mime: 'image/jpeg', extmetadata: { Artist: { value: 'Anna Rossi' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] });

  // Commons geosearch answers with the given photo, Wikipedia with nothing, Special:FilePath with the image.
  const wikimedia = (title: string) =>
    get.mockImplementation(async (url?: string) =>
      String(url).includes('Special:FilePath') ? { data: Buffer.from([0xff, 0xd8, 0xff]), headers: { 'content-type': 'image/jpeg' } }
      : String(url).includes('commons.wikimedia.org/w/api.php') ? { data: { query: { pages: { 1: commonsPage(title) } } } }
      : { data: { query: { pages: {} } } });

  beforeEach(() => get.mockReset());

  it('refuses a photo that only names the town', async () => {
    wikimedia('File:Cannes, July 2019.jpg');
    expect(await commonsPhoto(place)).toBeNull();
  });

  it('takes a photo that names the place itself', async () => {
    wikimedia('File:Cannes - le Suquet 18.jpg');
    const photo = await commonsPhoto({ ...place, lat: 43.552 });
    expect(photo?.credit).toBe('Photo: Anna Rossi, CC BY-SA 4.0, via Wikimedia Commons');
  });
});
