import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('axios', () => ({ default: { get: (...a: unknown[]) => get(...a) } }));

import { artistOf, commonsCredit, commonsImage, commonsPage, commonsPath, commonsPhotoNear, fixGemPhoto, pickCommonsPhoto, pickWikipediaPhoto } from './commonsPhoto';

const meta = (artist: string, licence: string) => ({ Artist: { value: artist }, LicenseShortName: { value: licence } });
const page = (title: string, index: number, mime = 'image/jpeg', ext: Record<string, { value: string }> | undefined = meta('Anna Rossi', 'CC BY-SA 4.0')) =>
  ({ title, index, imageinfo: [{ mime, extmetadata: ext }] });

// Google sends no photos for this Cloud project (EEA terms, 26 Nov): Wikimedia Commons fills in.
describe('pickCommonsPhoto: the photo that belongs to the place', () => {
  const pages = [page('File:Brno street 2019.jpg', 1), page('File:Pekárna cave entrance.jpg', 2), page('File:Map of caves.svg', 0, 'image/svg+xml')];
  it('prefers a photo whose title names the place, accents aside', () => {
    expect(pickCommonsPhoto(pages, 'Pekarna Cave')?.file).toBe('Pekárna cave entrance.jpg');
  });
  it('never takes a photo that does not name the place (27 Nov: "Špilberk Castle" showed a tree), nor a map or drawing', () => {
    expect(pickCommonsPhoto(pages, 'Something else')).toBeNull();
    expect(pickCommonsPhoto([pages[2]], 'Caves map')).toBeNull();
  });
  it('needs a real word of the name, not a common one like "castle" or "museum" alone', () => {
    const p = [page('File:Castle ruins somewhere.jpg', 1)];
    expect(pickCommonsPhoto(p, 'Špilberk Castle')).toBeNull();
    expect(pickCommonsPhoto([page('File:Spilberk castle Brno.jpg', 1)], 'Špilberk Castle')?.file).toBe('Spilberk castle Brno.jpg');
  });
  it('refuses a photo of another kind of building in the same town (9 Dec: the champagne house showed the town hall)', () => {
    const name = 'Manoir de Verzy – Veuve Clicquot Ponsardin';
    expect(pickCommonsPhoto([page('File:Mairie de Verzy.jpg', 1)], name)).toBeNull();
    expect(pickCommonsPhoto([page('File:Église Saint-Basle de Verzy.jpg', 1)], name)).toBeNull();
    expect(pickCommonsPhoto([page('File:Manoir de Verzy (Veuve Clicquot).jpg', 1)], name)?.file).toBe('Manoir de Verzy (Veuve Clicquot).jpg');
    // A kind the name itself has is fine, also with another kind next to it.
    expect(pickCommonsPhoto([page('File:Spilberk castle tower.jpg', 1)], 'Špilberk Castle')?.file).toBe('Spilberk castle tower.jpg');
  });
  it('carries the author and licence, and refuses a photo without a licence', () => {
    const linked = page('File:Pekarna cave.jpg', 1, 'image/jpeg', meta('<a href="//commons.wikimedia.org/wiki/User:Anna">Anna <b>Rossi</b></a>', 'CC BY-SA 4.0'));
    expect(pickCommonsPhoto([linked], 'Pekarna Cave')).toEqual({ file: 'Pekarna cave.jpg', author: 'Anna Rossi', licence: 'CC BY-SA 4.0' });
    expect(pickCommonsPhoto([page('File:Pekarna cave.jpg', 1, 'image/jpeg', { Artist: { value: 'Anna' } })], 'Pekarna Cave')).toBeNull();
  });
});

describe('artistOf: the author as plain text', () => {
  it('strips tags and entities, never passes HTML on', () => {
    expect(artistOf('<span class="x"><a href="//commons.wikimedia.org/wiki/User:Ben">Ben &amp; Co</a></span>')).toBe('Ben & Co');
    expect(artistOf('<script>alert(1)</script>Eve')).toBe('Eve');
    expect(artistOf('I would appreciate being notified. More of <a href="//commons.wikimedia.org/wiki/User:Ben_Skala">Ben Skála</a>\'s work')).toBe('Ben Skála');
    expect(artistOf('A very long note without any link that goes on and on about how to credit this photo properly')).toBe('');
  });
});

describe('pickWikipediaPhoto: the lead image of the Wikipedia article about the place', () => {
  it('takes the image of an article whose title is the place', () => {
    const pages = [
      { title: 'Brno', thumbnail: { source: 'https://upload.wikimedia.org/brno.jpg' } },
      { title: 'Špilberk Castle', thumbnail: { source: 'https://upload.wikimedia.org/spilberk.jpg' } },
    ];
    expect(pickWikipediaPhoto(pages, 'Spilberk Castle')).toBe('https://upload.wikimedia.org/spilberk.jpg');
    expect(pickWikipediaPhoto(pages.slice(0, 1), 'Spilberk Castle')).toBeNull();
  });
});

describe('Commons photos go through our server (9 Dec: hotlinks broke and were rate limited)', () => {
  beforeEach(() => get.mockReset());

  it('links our proxy and the file page, never upload.wikimedia.org', () => {
    expect(commonsPath('Lago di Braies.jpg')).toBe('/api/photos/commons/Lago%20di%20Braies.jpg');
    expect(commonsPage('Lago di Braies.jpg')).toBe('https://commons.wikimedia.org/wiki/File:Lago_di_Braies.jpg');
  });

  it('finds a photo near the place with its credit', async () => {
    get.mockResolvedValueOnce({ data: { query: { pages: { 1: page('File:Pekarna cave.jpg', 1, 'image/jpeg', meta('Anna Rossi', 'CC BY 4.0')) } } } });
    expect(await commonsPhotoNear(49.1, 16.7, 'Pekarna Cave')).toEqual({
      photoUrl: '/api/photos/commons/Pekarna%20cave.jpg',
      photoCredit: 'Wikimedia Commons',
      photoAttribution: { author: 'Anna Rossi', licence: 'CC BY 4.0', pageUrl: 'https://commons.wikimedia.org/wiki/File:Pekarna_cave.jpg' },
    });
  });

  it('asks Commons for a fixed-width thumbnail with a descriptive User-Agent, and keeps only a good answer', async () => {
    get.mockRejectedValueOnce(Object.assign(new Error('429'), { response: { status: 429 } }));
    expect(await commonsImage('Verzy test.jpg')).toBeNull();
    get.mockResolvedValueOnce({ data: new Uint8Array([0xff, 0xd8]).buffer, headers: { 'content-type': 'image/jpeg' } });
    expect(await commonsImage('Verzy test.jpg')).toEqual({ bytes: Buffer.from([0xff, 0xd8]), type: 'image/jpeg' });
    expect(await commonsImage('Verzy test.jpg')).toEqual({ bytes: Buffer.from([0xff, 0xd8]), type: 'image/jpeg' });
    expect(get).toHaveBeenCalledTimes(2); // the failure was not kept, the photo was
    const [url, opts] = get.mock.calls[1] as [string, { params: { width: number }; headers: Record<string, string> }];
    expect(url).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Verzy%20test.jpg');
    expect(opts.params.width).toBe(640);
    expect(opts.headers['User-Agent']).toMatch(/^RoamGem\/[\d.]+ \(https:\/\/roamgem\.com/);
  });

  it('refuses what is not a photo', async () => {
    get.mockResolvedValueOnce({ data: new ArrayBuffer(2), headers: { 'content-type': 'text/html' } });
    expect(await commonsImage('Page.jpg')).toBeNull();
    expect(await commonsImage('../etc/passwd')).toBeNull();
  });

  it('looks up the credit of a file', async () => {
    get.mockResolvedValueOnce({ data: { query: { pages: { 5: { imageinfo: [{ extmetadata: meta('<a href="//commons.wikimedia.org/wiki/User:Jo">Jo</a>', 'CC0') }] } } } } });
    expect(await commonsCredit('Credit test.jpg')).toEqual({ author: 'Jo', licence: 'CC0', pageUrl: 'https://commons.wikimedia.org/wiki/File:Credit_test.jpg' });
  });
});

describe('fixGemPhoto: gems saved before 9 Dec', () => {
  it('serves a hotlinked Commons photo through our proxy', () => {
    const g = { name: 'Lago di Braies', photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Lago_di_Braies.jpg', photoCredit: 'Wikimedia Commons' };
    expect(fixGemPhoto(g).photoUrl).toBe('/api/photos/commons/Lago_di_Braies.jpg');
  });
  it('drops a photo of another place and falls back to the Google photo of the place', () => {
    const g = { name: 'Manoir de Verzy – Veuve Clicquot Ponsardin', placeId: 'abc', photoUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Mairie_de_Verzy.jpg/960px-Mairie_de_Verzy.jpg', photoCredit: 'Wikimedia Commons' };
    expect(fixGemPhoto(g)).toEqual({ name: g.name, placeId: 'abc', photoUrl: '/api/photos/place/abc' });
    expect(fixGemPhoto({ name: g.name, photoUrl: g.photoUrl, photoCredit: g.photoCredit })).toEqual({ name: g.name });
  });
  it('leaves Google photos alone', () => {
    const g = { name: 'x', photoUrl: '/api/photos/image/places%2Fa%2Fphotos%2Fb' };
    expect(fixGemPhoto(g)).toBe(g);
  });
});

// 18 Dec: "Le Suquet, quartier historique de Cannes" showed "Akira Kurosawa handprint in Cannes": the town's
// name in the place's name matched every photo of the town.
describe('pickCommonsPhoto: a photo of the town is not a photo of the place (18 Dec)', () => {
  const name = 'Le Suquet, quartier historique de Cannes';
  const town = '16 Rue Saint-Dizier, Cannes';
  it('the town\'s name alone proves nothing', () => {
    expect(pickCommonsPhoto([page('File:Akira Kurosawa handprint in Cannes.JPG', 1)], name, town)).toBeNull();
    expect(pickCommonsPhoto([page('File:Cannes beach 2019.jpg', 1)], name, town)).toBeNull();
  });
  it('a word of the place\'s own name does, and is preferred over a nearer photo', () => {
    const pages = [page('File:Cannes - la Croisette.jpg', 1), page('File:Cannes - le Suquet 18.jpg', 2)];
    expect(pickCommonsPhoto(pages, name, town)?.file).toBe('Cannes - le Suquet 18.jpg');
  });
  it('never a handprint, portrait, logo or poster, also when the title names the place', () => {
    expect(pickCommonsPhoto([page('File:Handprint of a director, le Suquet.jpg', 1)], name, town)).toBeNull();
    expect(pickCommonsPhoto([page('File:Le Suquet poster 1950.jpg', 1)], name, town)).toBeNull();
  });
  it('reads the file\'s categories: one that points elsewhere refuses it, one that names the place takes it', () => {
    const cat = (title: string, index: number, cats: string[]) => ({ ...page(title, index), categories: cats.map((c) => ({ title: `Category:${c}` })) });
    expect(pickCommonsPhoto([cat('File:IMG 2041 Suquet.jpg', 1, ['Handprints in Cannes'])], name, town)).toBeNull();
    expect(pickCommonsPhoto([cat('File:IMG 2041.jpg', 1, ['Le Suquet', 'Streets in Cannes'])], name, town)?.file).toBe('IMG 2041.jpg');
  });
  it('a name that is nothing but its town still needs the whole name in the title', () => {
    expect(pickCommonsPhoto([page('File:Camera in Monaco.jpg', 1)], 'Panoramic view of Monaco', 'Monaco')).toBeNull();
    expect(pickCommonsPhoto([page('File:Panoramic view of Monaco from the Rock.jpg', 1)], 'Panoramic view of Monaco', 'Monaco')?.file).toBe('Panoramic view of Monaco from the Rock.jpg');
  });
  it('asks Commons for the categories in the same call (no extra request)', async () => {
    get.mockReset();
    get.mockResolvedValueOnce({ data: { query: { pages: { 1: page('File:Cannes - le Suquet 18.jpg', 1) } } } });
    expect((await commonsPhotoNear(43.551, 7.0105, name, town))?.photoUrl).toBe('/api/photos/commons/Cannes%20-%20le%20Suquet%2018.jpg');
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][1].params.prop).toBe('imageinfo|categories');
  });
});
