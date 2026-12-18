// Before the soft launch the feed is filled with moments by the RoamGem team: well-rated gems from the gem
// library with a real photo from Wikimedia Commons and its credit. Labelled as the team; no likes, no fake people.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { PrismaClient } from '@prisma/client';
import { embarrassingGem } from '../utils/gemFilter';
import { artistOf, commonsImage, commonsPhotoNear } from '../utils/commonsPhoto';

export { fileOf } from '../utils/commonsPhoto';

type Place = { placeId: string; name: string; lat: number; lng: number; address: string; rating: number; reviews: number; types: string };
type Photo = { bytes: Buffer; type: string; credit: string };
export type FetchPhoto = (place: Place) => Promise<Photo | null>;

const TEAM_EMAIL = 'team@roamgem.com';
const KINDS: [string, string][] = [
  ['observation_deck', 'A viewpoint'], ['hiking_area', 'A hiking spot'], ['national_park', 'A national park'], ['beach', 'A beach'],
  ['botanical_garden', 'A garden'], ['museum', 'A museum'], ['historical_landmark', 'A historic landmark'], ['park', 'A park'],
  ['zoo', 'A zoo'], ['aquarium', 'An aquarium'], ['tourist_attraction', 'A sight'],
];

export function captionFor(p: { types: string; rating: number; reviews: number }): string {
  const types = p.types.split(',').map((t) => t.trim());
  const kind = KINDS.find(([t]) => types.includes(t))?.[1] ?? 'A gem';
  return `${kind} rated ${p.rating.toFixed(1)} by ${p.reviews.toLocaleString('en')} travellers on Google.`;
}

const countryOf = (address: string) => (address.split(',').pop() ?? '').trim().toLowerCase();

/** Places from as many countries as possible: one per country in turn. */
function spread<T extends { address: string }>(places: T[]): T[] {
  const byCountry = new Map<string, T[]>();
  for (const p of places) byCountry.set(countryOf(p.address), [...(byCountry.get(countryOf(p.address)) ?? []), p]);
  const queues = [...byCountry.values()];
  const out: T[] = [];
  for (let i = 0; out.length < places.length; i++) for (const q of queues) if (q[i]) out.push(q[i]);
  return out;
}

type Meta = Record<string, { value?: string } | undefined>;

/** "Photo: author, licence, via Wikimedia Commons", or null when the author or licence is unknown (then the photo is not used). */
export function creditFrom(meta: Meta): string | null {
  const artist = artistOf(meta.Artist?.value ?? '');
  const licence = (meta.LicenseShortName?.value ?? '').replace(/<[^>]*>/g, '').trim().slice(0, 40);
  return artist && licence ? `Photo: ${artist}, ${licence}, via Wikimedia Commons` : null;
}

export const commonsPhoto: FetchPhoto = async (place) => {
  // With the address (18 Dec): the town's name in the place's name is no proof a photo shows the place.
  const found = await commonsPhotoNear(place.lat, place.lng, place.name, place.address);
  const by = found?.photoAttribution;
  if (!found || !by?.author || !by.licence) return null;
  const file = decodeURIComponent(found.photoUrl.replace('/api/photos/commons/', ''));
  const photo = await commonsImage(file);
  return photo ? { ...photo, credit: `Photo: ${by.author}, ${by.licence}, via Wikimedia Commons` } : null;
};

export async function seedTeamMoments(
  db: PrismaClient,
  opts: { fetchPhoto?: FetchPhoto; target?: number; pause?: () => Promise<void>; maxTries?: number } = {},
): Promise<{ created: number }> {
  const fetchPhoto = opts.fetchPhoto ?? commonsPhoto;
  // Wikimedia throttles bursts: one place every 2 seconds, and at most 150 places per run.
  const pause = opts.pause ?? (() => new Promise<void>((r) => setTimeout(r, 2000)));
  let tries = opts.maxTries ?? 150;
  const target = opts.target ?? 50;
  const team = await db.user.upsert({
    where: { email: TEAM_EMAIL },
    create: { email: TEAM_EMAIL, name: 'RoamGem team', isTeam: true, password: await bcrypt.hash(randomBytes(24).toString('hex'), 10) },
    update: { isTeam: true },
  });
  // Team moments with an unreadable credit (an author's whole note, before 27 Nov) are made again.
  const messy = (await db.post.findMany({ where: { userId: team.id }, select: { id: true, credit: true } })).filter((p) => p.credit.length > 110);
  if (messy.length) await db.post.deleteMany({ where: { id: { in: messy.map((p) => p.id) } } });
  let have = await db.post.count({ where: { userId: team.id } });
  if (have >= target) return { created: 0 };
  const done = new Set((await db.post.findMany({ where: { userId: team.id }, select: { gem: { select: { placeId: true } } } })).map((p) => p.gem.placeId));
  // Library rows saved before the gem filter (QA 9 Dec) may still hold a motocross track or a "Viewpoint".
  const rows = await db.placeGem.findMany({ where: { rating: { gte: 4.5 }, reviews: { gte: 200 } }, orderBy: { reviews: 'desc' }, take: 600 });
  const places = spread(rows.filter((r) => !embarrassingGem({ name: r.name, types: r.types.split(',') })));
  let created = 0;
  for (const p of places) {
    if (have >= target) break;
    if (done.has(p.placeId)) continue;
    if (tries-- <= 0) break;
    await pause();
    const photo = await fetchPhoto(p).catch(() => null);
    if (!photo) continue;
    const gem = await db.gem.upsert({
      where: { placeId: p.placeId },
      create: { placeId: p.placeId, name: p.name, lat: p.lat, lng: p.lng, address: p.address, status: 'official' },
      update: {},
    });
    await db.post.create({
      data: { userId: team.id, gemId: gem.id, caption: captionFor(p), photo: photo.bytes, photoType: photo.type, credit: photo.credit, distanceM: 0, status: 'public', points: 0, reviewedAt: new Date() },
    });
    done.add(p.placeId);
    have++;
    created++;
  }
  return { created };
}
