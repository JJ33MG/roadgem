import { Router, Request, Response, NextFunction } from 'express';
import axios from 'axios';
import { findPlacePhotoRefs, buildPlacePhotoUrl } from '../utils/places';
import { photoAuthor, photoMediaUrl, placePhotos } from '../utils/google';
import { commonsCredit, commonsImage, type Attribution } from '../utils/commonsPhoto';
import { prisma } from '../utils/prisma';

const router = Router();

/** Passes Google's photo on to the browser; anything that is not an image is "no photo" (29 Dec). */
function sendImage(res: Response, from: { headers: Record<string, unknown>; data: NodeJS.ReadableStream & { destroy?: () => void } }) {
  const type = String(from.headers['content-type'] || 'image/jpeg');
  if (!type.startsWith('image/')) {
    from.data.destroy?.();
    res.status(404).json({ error: 'Photo not available' });
    return;
  }
  res.set('Content-Type', type);
  res.set('Cache-Control', 'public, max-age=86400');
  from.data.pipe(res);
}

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = String(req.query.query || '').trim();
    if (!query) {
      return res.status(400).json({ error: 'query is required' });
    }

    const count = Math.min(Math.max(Number(req.query.count) || 1, 1), 5);
    const refs = await findPlacePhotoRefs(query, count);
    const photos = refs.map((ref) => `/api/photos/image/${encodeURIComponent(ref)}`);

    res.json({ photos });
  } catch (err) {
    next(err);
  }
});

router.get('/image/:photoReference', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const maxWidth = Math.min(Math.max(Number(req.query.maxwidth) || 800, 100), 1600);
    const url = buildPlacePhotoUrl(req.params.photoReference, maxWidth);
    if (!url) return res.status(404).json({ error: 'Photo not available' });

    const response = await axios.get(url, { responseType: 'stream' });
    sendImage(res, response);
  } catch (err) {
    // Google refusing one photo (expired reference, key without permission) is not a server error: no photo.
    const status = (err as { response?: { status?: number } }).response?.status;
    if (status && status >= 400 && status < 500) {
      console.warn(`[photos] Google answered ${status} for a photo`);
      return res.status(404).json({ error: 'Photo not available' });
    }
    next(err);
  }
});

// A gem saved before the move to Places (New) keeps an old photo reference: look its photo up again by place.
const placePhoto = new Map<string, string | null>();
router.get('/place/:placeId', async (req: Request, res: Response, next: NextFunction) => {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  const id = String(req.params.placeId).slice(0, 300);
  try {
    if (!key) return res.status(404).json({ error: 'Photo not available' });
    if (!placePhoto.has(id)) {
      const [name] = await placePhotos(id, key);
      if (name) {
        if (placePhoto.size > 5000) placePhoto.clear();
        placePhoto.set(id, name);
        // Keep the new name in the gem library, so the next trip links it directly.
        prisma.placeGem.updateMany({ where: { placeId: id }, data: { photoRef: name } }).catch(() => undefined);
      }
    }
    const name = placePhoto.get(id);
    if (!name) return res.status(404).json({ error: 'Photo not available' });
    const response = await axios.get(photoMediaUrl(name, 800, key), { responseType: 'stream' });
    sendImage(res, response);
  } catch (err) {
    const status = (err as { response?: { status?: number } }).response?.status;
    if (status && status >= 400 && status < 500) return res.status(404).json({ error: 'Photo not available' });
    next(err);
  }
});

// Wikimedia Commons photos through our server at a fixed width (9 Dec QA: hotlinked originals broke and got HTTP 429).
router.get('/commons/:file', async (req: Request, res: Response) => {
  const photo = await commonsImage(String(req.params.file));
  if (!photo) return res.status(404).json({ error: 'Photo not available' });
  res.set('Content-Type', photo.type);
  res.set('Cache-Control', 'public, max-age=604800');
  res.send(photo.bytes);
});

const googleCredits = new Map<string, Attribution>();

/** Who took a photo RoamGem serves (and its licence, for Commons); null when unknown. Google and CC BY-SA
 * require showing it with the photo (9 Dec QA). */
export async function photoCreditOf(src: string): Promise<Attribution | null> {
  const m = /^\/api\/photos\/(image|place|commons)\/([^?#]+)/.exec(src);
  if (!m) return null;
  let value: string;
  try {
    value = decodeURIComponent(m[2]);
  } catch {
    return null;
  }
  if (m[1] === 'commons') return commonsCredit(value).catch(() => null);
  const key = process.env.GOOGLE_MAPS_API_KEY;
  // Photo names of Places (New): "places/<place id>/photos/<ref>". Older references have no author to ask for.
  const photo = m[1] === 'image' ? /^places\/([^/]+)\/photos\/[^/]+$/.exec(value) : null;
  const placeId = m[1] === 'place' ? value : photo?.[1];
  if (!key || !placeId) return null;
  const cacheKey = photo ? value : `place:${placeId}`;
  const hit = googleCredits.get(cacheKey);
  if (hit) return hit;
  const found = await photoAuthor(placeId, key, photo ? value : undefined).catch(() => null);
  // Never cache an empty answer (project rule).
  if (found) {
    if (googleCredits.size > 10_000) googleCredits.clear();
    googleCredits.set(cacheKey, found);
  }
  return found;
}

router.get('/credit', async (req: Request, res: Response) => {
  const credit = await photoCreditOf(String(req.query.src ?? '').slice(0, 600));
  // No credit known is a normal answer, not an error (live check 22 Dec: a 404 on every trip page); never cached.
  if (!credit) return res.status(204).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.json(credit);
});

export default router;
