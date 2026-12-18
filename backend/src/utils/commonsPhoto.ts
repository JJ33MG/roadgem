// A photo of a place from Wikimedia Commons (free, geotagged photos), for when Google sends none.
// Google gives this Cloud project no place photos (EEA terms, 26 Nov 2026), and a gem always needs one.
// Since 9 Dec (launch QA) the photo is served through our server at a fixed width (hotlinked originals broke
// and were rate limited), and it carries its author, licence and file page for the credit (CC BY-SA asks for them).
import axios from 'axios';

type Meta = Record<string, { value?: string } | undefined>;
type CommonsPage = { title: string; index?: number; imageinfo?: { mime?: string; extmetadata?: Meta }[]; categories?: { title: string }[] };

/** Who made a photo and under which licence, for the credit line under it. */
export type Attribution = { author?: string; authorUrl?: string; licence?: string; pageUrl?: string };
/** A Commons photo as a gem carries it. */
export type CommonsPhoto = { photoUrl: string; photoCredit: 'Wikimedia Commons'; photoAttribution: Attribution };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3);
// Words many places share: on their own they do not prove a photo shows this place (27 Nov: a tree for a castle).
const COMMON = new Set(['castle', 'museum', 'church', 'park', 'garden', 'gardens', 'cathedral', 'tower', 'bridge', 'square', 'lake', 'national', 'town', 'gallery', 'original', 'house', 'hall', 'abbey', 'chapel', 'palace', 'monument', 'viewpoint', 'cave', 'caves', 'under', 'with', 'from', 'saint', 'river', 'forest', 'mountain', 'hill', 'beach', 'nature', 'reserve', 'protected', 'landscape', 'area', 'center', 'centre', 'market', 'street', 'place', 'spa', 'beer', 'restaurant', 'cafe', 'hotel', 'camping', 'city', 'center', 'historic', 'historical', 'memorial', 'ruins', 'view', 'trail', 'path',
  // The same in the languages of Europe's roads, and view words (18 Dec: "Le Suquet, quartier historique de Cannes").
  'quartier', 'historique', 'vieille', 'ville', 'altstadt', 'historische', 'storico', 'centro', 'casco', 'antiguo', 'panoramic', 'panorama', 'vista', 'point', 'aussicht', 'belvedere', 'mirador', 'lookout', 'overlook']);

// Kinds of building, in the languages of Europe's roads. A file named for one kind does not show a place of
// another (9 Dec: "Manoir de Verzy – Veuve Clicquot" showed "Mairie de Verzy", the town hall).
const KINDS = [
  ['mairie', 'town hall', 'city hall', 'hotel de ville', 'rathaus', 'stadhuis', 'gemeentehuis', 'municipio', 'ayuntamiento'],
  ['church', 'eglise', 'kirche', 'kerk', 'chiesa', 'iglesia', 'basilica', 'basilique'],
  ['cathedral', 'cathedrale', 'kathedrale', 'kathedraal', 'duomo', 'catedral'],
  ['chapel', 'chapelle', 'kapelle', 'kapel', 'cappella', 'capilla'],
  ['abbey', 'abbaye', 'abtei', 'abdij', 'abbazia', 'abadia', 'monastery', 'kloster', 'klooster'],
  ['castle', 'chateau', 'schloss', 'burg', 'kasteel', 'castello', 'castillo'],
  ['manor', 'manoir', 'herrenhaus', 'landhuis'],
  ['station', 'gare', 'bahnhof', 'stazione', 'estacion'],
  ['bridge', 'pont', 'brucke', 'brug', 'ponte', 'puente'],
  ['museum', 'musee', 'museo'],
  ['school', 'ecole', 'schule', 'scuola', 'escuela'],
  ['cemetery', 'cimetiere', 'friedhof', 'begraafplaats', 'cimitero', 'cementerio'],
  ['war memorial', 'monument aux morts', 'kriegerdenkmal', 'oorlogsmonument'],
  ['mill', 'moulin', 'muhle', 'molen', 'mulino', 'molino'],
  ['fountain', 'fontaine', 'brunnen', 'fontein', 'fontana', 'fuente', 'lavoir'],
  ['lighthouse', 'phare', 'leuchtturm', 'vuurtoren', 'faro'],
  ['tower', 'tour', 'turm', 'toren', 'torre'],
];
const spaced = (s: string) => ` ${fold(s).replace(/[^a-z0-9]+/g, ' ').trim()} `;
const kindsOf = (s: string) => {
  const t = spaced(s);
  return new Set(KINDS.flatMap((group, i) => (group.some((k) => t.includes(` ${k} `)) ? [i] : [])));
};

/** The words of the town in a Google address ("16 Rue Saint-Dizier, Cannes" -> cannes): a photo of the town is no
 * photo of the place (18 Dec: "Le Suquet, quartier historique de Cannes" showed a film director's handprint in Cannes). */
const townWords = (address?: string) => {
  const parts = (address ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  // "06400 Cannes", "Würzburg-Altstadt": the town is the last part, its postcode aside.
  return new Set(parts.length > 1 || !/\d/.test(parts[0] ?? '') ? words(parts[parts.length - 1] ?? '') : []);
};

/** What a photo shows that is never the place itself, whatever its title names (18 Dec). */
const NOT_THE_PLACE = /\b(hand ?prints?|empreintes?|handabdr(u|ue)ck\w*|footprints?|portrait\w*|autograph\w*|signature|logo|posters?|affiches?|plakat\w*|menu|dish|kitchen|cuisine|selfie|wedding|mariage|hochzeit|cctv)\b/;

/** How strongly a title names the place: 0 when it does not; else the number of the place's own words it has. */
function names(title: string, name: string, address?: string): number {
  // A title naming a kind of building the place is not (and none it is) shows something else.
  const theirs = kindsOf(title);
  const ours = kindsOf(name);
  if (theirs.size && ![...theirs].some((k) => ours.has(k))) return 0;
  const t = fold(title);
  const town = townWords(address);
  const distinct = words(name).filter((w) => !COMMON.has(w) && !town.has(w));
  if (distinct.length) return distinct.filter((w) => t.includes(w)).length;
  // Only common words and the town: the whole name, in order, must be in the title.
  const whole = words(name).join(' ');
  return whole && words(title).join(' ').includes(whole) ? 1 : 0;
}

const plain = (html: string) =>
  html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

/** The author in a Commons Artist field as plain text: the linked user name, else a short name; '' for a long note. */
export function artistOf(html: string): string {
  const linked = /<a[^>]*User:[^>]*>([\s\S]*?)<\/a>/i.exec(html)?.[1];
  const text = plain(linked ?? html);
  return text.length <= 60 ? text : '';
}

const licenceOf = (meta: Meta) => plain(meta.LicenseShortName?.value ?? '').slice(0, 40);

/** A photo (not a map or drawing) with a licence whose title (or one of its categories) names the place; the one
 * naming it best, nearest first; never one whose title or categories show something else. null when none does. */
export function pickCommonsPhoto(pages: CommonsPage[], name: string, address?: string): { file: string; author?: string; licence: string } | null {
  const scored = pages
    .filter((p) => /^image\/(jpeg|png|webp)$/.test(p.imageinfo?.[0]?.mime ?? '') && licenceOf(p.imageinfo?.[0]?.extmetadata ?? {}))
    .map((p) => {
      const title = p.title.replace(/^File:/i, '');
      const cats = (p.categories ?? []).map((c) => c.title.replace(/^Category:/i, ''));
      if ([title, ...cats].some((x) => NOT_THE_PLACE.test(fold(x)))) return { p, score: 0 };
      return { p, score: Math.max(names(title, name, address), ...cats.map((c) => names(c, name, address))) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.p.index ?? 99) - (b.p.index ?? 99));
  const hit = scored[0]?.p;
  if (!hit) return null;
  const meta = hit.imageinfo?.[0]?.extmetadata ?? {};
  const author = artistOf(meta.Artist?.value ?? '');
  return { file: hit.title.replace(/^File:/i, ''), ...(author ? { author } : {}), licence: licenceOf(meta) };
}

/** The lead image of a nearby Wikipedia article about the place; null when no article names it. */
export function pickWikipediaPhoto(pages: { title: string; thumbnail?: { source?: string } }[], name: string, address?: string): string | null {
  return pages.find((p) => p.thumbnail?.source && names(p.title, name, address) > 0)?.thumbnail?.source ?? null;
}

/** The file name behind an upload.wikimedia.org address (full upload or thumbnail), and its wiki. */
export function fileOf(url: string): { wiki: 'commons' | 'en'; file: string } | null {
  const m = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/(commons|en)\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/.exec(url);
  return m ? { wiki: m[1] as 'commons' | 'en', file: decodeURIComponent(m[2]) } : null;
}

/** Our address for a Commons photo (served at a fixed width by /api/photos/commons). */
export const commonsPath = (file: string) => `/api/photos/commons/${encodeURIComponent(file)}`;
/** The photo's page on Commons, where its author and licence are given in full. */
export const commonsPage = (file: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`;

/** Wikimedia asks every client for a name and a contact; anonymous-looking clients get throttled. */
export const WIKI_UA = 'RoamGem/1.0 (https://roamgem.com; hello@roamgem.com)';
const UA = { 'User-Agent': WIKI_UA };
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const credit = (file: string, author: string | undefined, licence: string): Attribution => ({ ...(author ? { author } : {}), licence, pageUrl: commonsPage(file) });

// Never cache an empty answer (project rule); found answers are kept for the life of the server.
const cache = new Map<string, CommonsPhoto>();
const credits = new Map<string, Attribution>();
const images = new Map<string, { bytes: Buffer; type: string }>();
let imageBytes = 0;

/** Author and licence of a Commons file; null when it has no licence or Commons does not answer. */
export async function commonsCredit(file: string): Promise<Attribution | null> {
  const hit = credits.get(file);
  if (hit) return hit;
  const res = await axios.get(COMMONS_API, {
    params: { action: 'query', format: 'json', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName' },
    headers: UA,
    timeout: 6000,
  }).catch(() => null);
  const page = Object.values((res?.data?.query?.pages ?? {}) as Record<string, { imageinfo?: { extmetadata?: Meta }[] }>)[0];
  const meta = page?.imageinfo?.[0]?.extmetadata ?? {};
  const licence = licenceOf(meta);
  if (!licence) return null;
  const out = credit(file, artistOf(meta.Artist?.value ?? '') || undefined, licence);
  if (credits.size > 10_000) credits.clear();
  credits.set(file, out);
  return out;
}

const PHOTO_FILE = /^[^/\\]{1,240}\.(jpe?g|png|webp)$/i;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** A Commons photo 640 px wide (Commons rounds up to its nearest standard size); null when it cannot be had. */
export async function commonsImage(file: string): Promise<{ bytes: Buffer; type: string } | null> {
  if (!PHOTO_FILE.test(file) || file.includes('..')) return null;
  const hit = images.get(file);
  if (hit) return hit;
  try {
    const res = await axios.get<ArrayBuffer>(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}`, {
      params: { width: 640 },
      responseType: 'arraybuffer',
      headers: UA,
      timeout: 10_000,
      maxRedirects: 5,
      maxContentLength: 3_000_000,
    });
    const type = String(res.headers?.['content-type'] ?? '').split(';')[0].trim();
    if (!PHOTO_TYPES.includes(type)) return null;
    const out = { bytes: Buffer.from(res.data), type };
    // Up to about 100 MB of photos in memory; then start again.
    if (imageBytes > 100_000_000) { images.clear(); imageBytes = 0; }
    images.set(file, out);
    imageBytes += out.bytes.length;
    return out;
  } catch {
    return null;
  }
}

/** Up to 30 geotagged Commons photos within 400 m, nearest first; else the photo of a Wikipedia article about it. */
export async function commonsPhotoNear(lat: number, lng: number, name: string, address?: string): Promise<CommonsPhoto | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)},${name}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const res = await axios.get(COMMONS_API, {
      params: {
        action: 'query', format: 'json', generator: 'geosearch', ggsnamespace: 6, ggsradius: 400, ggslimit: 30,
        ggscoord: `${lat}|${lng}`, prop: 'imageinfo|categories', iiprop: 'mime|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName',
        // The files' visible categories in the same answer (18 Dec): they say what a photo shows.
        clshow: '!hidden', cllimit: 'max',
      },
      headers: UA,
      timeout: 6000,
    });
    const pages = Object.values((res.data?.query?.pages ?? {}) as Record<string, CommonsPage>);
    const pick = pickCommonsPhoto(pages, name, address);
    let found: { file: string; by: Attribution } | null = pick ? { file: pick.file, by: credit(pick.file, pick.author, pick.licence) } : null;
    if (!found) {
      // No photo that names the place: the lead image of the Wikipedia article about it, if it is on Commons.
      const wiki = await axios.get('https://en.wikipedia.org/w/api.php', {
        params: { action: 'query', format: 'json', generator: 'geosearch', ggsradius: 1000, ggslimit: 20, ggscoord: `${lat}|${lng}`, prop: 'pageimages', piprop: 'thumbnail', pithumbsize: 640 },
        headers: UA,
        timeout: 6000,
      }).catch(() => null);
      const src = pickWikipediaPhoto(Object.values((wiki?.data?.query?.pages ?? {}) as Record<string, { title: string; thumbnail?: { source?: string } }>), name, address);
      const f = src ? fileOf(src) : null;
      // A file only on English Wikipedia is often not free to reuse: only Commons files.
      const by = f?.wiki === 'commons' ? await commonsCredit(f.file) : null;
      if (f && by) found = { file: f.file, by };
    }
    if (!found) return null;
    const out: CommonsPhoto = { photoUrl: commonsPath(found.file), photoCredit: 'Wikimedia Commons', photoAttribution: found.by };
    if (cache.size > 10_000) cache.clear();
    cache.set(key, out);
    return out;
  } catch {
    return null;
  }
}

type GemPhoto = { name: string; placeId?: string; photoUrl?: string; photoCredit?: string; photoAttribution?: Attribution };

/** A gem saved before 9 Dec: its hotlinked Wikimedia photo through our proxy, or, when the file names another
 * place, the Google photo of the place (or none). Other photos are left as they are. */
export function fixGemPhoto<T extends GemPhoto>(gem: T): T {
  const f = gem.photoUrl ? fileOf(gem.photoUrl) : null;
  if (!f) return gem;
  if (f.wiki === 'commons' && names(f.file.replace(/\.[a-z]+$/i, '').replace(/_/g, ' '), gem.name) > 0) return { ...gem, photoUrl: commonsPath(f.file) };
  const { photoUrl: _url, photoCredit: _credit, photoAttribution: _by, ...rest } = gem;
  return (gem.placeId ? { ...rest, photoUrl: `/api/photos/place/${encodeURIComponent(gem.placeId)}` } : rest) as T;
}
