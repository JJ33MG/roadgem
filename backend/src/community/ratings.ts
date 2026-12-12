// Rating a gem after the visit (12 Dec): RoamGem promises checked places, not AI inventions, so travellers who went
// say whether they recommend it, with an optional short note. One rating per traveller and gem, editable.
// Others see only totals (from MIN_RATINGS on) and notes that passed the same AI check as photo captions; never who
// rated. Gems with clearly bad ratings show up quietly in the Brain's list (GET /api/stats/gem-ratings).
import type { PrismaClient } from '@prisma/client';
import { CommunityError } from './service';
import { ownsTrip } from './road';
import { checkNote, type Verdict } from './aiCheck';
import { REPORT_REASONS, type ReportReason } from './report';

/** Ratings a gem needs before its share is shown (fewer says little and could point to one person). */
export const MIN_RATINGS = 3;
export const NOTE_MAX = 280;
/** Notes shown with the totals. */
export const SHOWN_NOTES = 3;
/** Clearly bad: at least MIN_RATINGS ratings and at most this share recommends it. */
export const FLAG_SHARE = 0.4;
/** Tries before a note that cannot be checked is refused (as with photos). */
export const MAX_NOTE_CHECKS = 12;

type Db = PrismaClient;
type NoteStatus = 'none' | 'pending' | 'public' | 'rejected';
type Row = { id: string; recommend: boolean; note: string; noteStatus: string; updatedAt: Date };
export type Summary = { count: number; recommendPct: number | null; notes: { id: string; text: string; recommend: boolean }[] };
export type Mine = { recommend: boolean; note: string; noteStatus: string };
type TripGem = { placeId?: string; name: string; day?: number };

const fail = (msg: string, status = 400) => Object.assign(new CommunityError(msg), { status });

// Links (with or without http), e-mail addresses and phone numbers (7+ digits, spaces and dashes allowed).
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|be|nl|de|fr|es|it|eu|co|info|biz|app|shop)\b)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const PHONE = /\+?\d[\d\s().-]{6,}\d/;

/** A quick check before the AI one: notes are for the place, not for contact details or adverts. */
export function noteProblem(note: string): string | null {
  const digits = (note.match(PHONE)?.[0] ?? '').replace(/\D/g, '');
  if (LINK.test(note) || EMAIL.test(note) || digits.length >= 7) return 'Leave out links, email addresses and phone numbers.';
  return null;
}

export function summarize(rows: Row[]): Summary {
  const count = rows.length;
  if (count < MIN_RATINGS) return { count, recommendPct: null, notes: [] };
  const up = rows.filter((r) => r.recommend).length;
  const notes = rows
    .filter((r) => r.noteStatus === 'public' && r.note)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, SHOWN_NOTES)
    .map((r) => ({ id: r.id, text: r.note, recommend: r.recommend }));
  return { count, recommendPct: Math.round((up / count) * 100), notes };
}

export const isFlagged = (s: { count: number; up: number }) => s.count >= MIN_RATINGS && s.up / s.count <= FLAG_SHARE;

const DAY_MS = 86_400_000;
/** The date a gem is on the road: the trip's start plus its day (1 = the first day). */
export function visitDay(startDate: string, day = 1): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  if (Number.isNaN(start)) return null;
  return new Date(start + (Math.max(1, Math.floor(day)) - 1) * DAY_MS).toISOString().slice(0, 10);
}

/** From that day on, in European time (RoamGem's roads): up to 12 hours ahead of UTC is lenient enough. */
export const dayHasCome = (visit: string | null, now: Date) => !!visit && visit <= new Date(now.getTime() + 12 * 3_600_000).toISOString().slice(0, 10);

type TripRow = { id: string; userId: string | null; planner: string; startDate: string; hiddenGems: string | null };

async function loadTrip(db: Db, tripId: string): Promise<TripRow | null> {
  if (!tripId) return null;
  return db.trip.findUnique({ where: { id: tripId }, select: { id: true, userId: true, planner: true, startDate: true, hiddenGems: true } });
}

const gemsOf = (trip: TripRow): TripGem[] => {
  try {
    return (JSON.parse(trip.hiddenGems || '[]') as TripGem[]).filter((g) => g && g.placeId);
  } catch {
    return [];
  }
};

/** Been there: the gem's day on the trip has come, or the traveller checked in at it. */
async function visited(db: Db, userId: string, trip: TripRow, gem: TripGem, now: Date): Promise<boolean> {
  if (dayHasCome(visitDay(trip.startDate, gem.day), now)) return true;
  return (await db.checkIn.count({ where: { userId, tripId: trip.id, placeId: gem.placeId! } })) > 0;
}

const mineOf = (r: { recommend: boolean; note: string; noteStatus: string }): Mine => ({ recommend: r.recommend, note: r.note, noteStatus: r.noteStatus });

export async function rateGem(db: Db, i: { userId: string; tripId: string; placeId: string; recommend: unknown; note?: unknown; editKey?: string; now?: Date }) {
  if (typeof i.recommend !== 'boolean') throw fail('Choose thumbs up or thumbs down.');
  const now = i.now ?? new Date();
  const trip = await loadTrip(db, i.tripId);
  if (!trip) throw fail('Trip not found', 404);
  if (!ownsTrip(trip, i.userId, i.editKey)) throw fail('Rate gems on your own trips.', 403);
  const gem = gemsOf(trip).find((g) => g.placeId === i.placeId);
  if (!gem) throw fail('That gem is not on this trip.', 404);
  if (!(await visited(db, i.userId, trip, gem, now))) throw fail('Rate a gem once you have been there.');
  const note = typeof i.note === 'string' ? i.note.replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX) : '';
  if (note) {
    const problem = noteProblem(note);
    if (problem) throw fail(problem);
  }
  const key = { userId: i.userId, placeId: i.placeId };
  const before = await db.gemRating.findUnique({ where: { userId_placeId: key } });
  // A note that was already checked stays as it is when only the thumb changes; a new note waits for the check.
  const noteStatus: NoteStatus = !note ? 'none' : before && before.note === note ? (before.noteStatus as NoteStatus) : 'pending';
  const fresh = noteStatus === 'pending' && before?.note !== note;
  const data = { recommend: i.recommend, note, noteStatus, tripId: trip.id, name: gem.name.slice(0, 120), ...(fresh ? { noteCheckAttempts: 0 } : {}) };
  const saved = await db.gemRating.upsert({ where: { userId_placeId: key }, create: { ...key, ...data }, update: data });
  return { mine: mineOf(saved), id: saved.id };
}

export async function removeRating(db: Db, userId: string, placeId: string) {
  const { count } = await db.gemRating.deleteMany({ where: { userId, placeId } });
  return { removed: count > 0 };
}

/**
 * The totals of some gems for anyone; with a signed-in traveller and their trip, also their own rating and
 * whether they may rate each gem now (so the app shows "Been there? Rate it" only when the server would accept it).
 */
export async function ratingsFor(db: Db, q: { placeIds: string[]; viewerId?: string | null; tripId?: string; editKey?: string; now?: Date }) {
  const placeIds = [...new Set(q.placeIds.filter((p) => typeof p === 'string' && p).map((p) => p.slice(0, 300)))].slice(0, 60);
  const now = q.now ?? new Date();
  const rows = placeIds.length
    ? await db.gemRating.findMany({ where: { placeId: { in: placeIds } }, select: { id: true, placeId: true, userId: true, recommend: true, note: true, noteStatus: true, updatedAt: true } })
    : [];
  const trip = q.viewerId && q.tripId ? await loadTrip(db, q.tripId) : null;
  const own = !!(trip && q.viewerId && ownsTrip(trip, q.viewerId, q.editKey));
  const tripGems = own && trip ? gemsOf(trip) : [];
  const out: Record<string, Summary & { mine: Mine | null; canRate: boolean }> = {};
  for (const placeId of placeIds) {
    const mineRow = q.viewerId ? rows.find((r) => r.placeId === placeId && r.userId === q.viewerId) : undefined;
    const gem = tripGems.find((g) => g.placeId === placeId);
    const canRate = !!(gem && trip && q.viewerId && (await visited(db, q.viewerId, trip, gem, now)));
    out[placeId] = { ...summarize(rows.filter((r) => r.placeId === placeId)), mine: mineRow ? mineOf(mineRow) : null, canRate };
  }
  return out;
}

/** Gems travellers clearly do not recommend, worst first: for the Brain and the team to look at, never shown publicly. */
export async function flaggedGems(db: Db) {
  const totals = await db.gemRating.groupBy({ by: ['placeId'], _count: { _all: true }, having: { placeId: { _count: { gte: MIN_RATINGS } } } });
  if (!totals.length) return [];
  const ids = totals.map((t) => t.placeId);
  const ups = await db.gemRating.groupBy({ by: ['placeId'], where: { placeId: { in: ids }, recommend: true }, _count: { _all: true } });
  const upOf = new Map(ups.map((u) => [u.placeId, u._count._all]));
  const bad = totals
    .map((t) => ({ placeId: t.placeId, count: t._count._all, up: upOf.get(t.placeId) ?? 0 }))
    .filter(isFlagged)
    .sort((a, b) => a.up / a.count - b.up / b.count || b.count - a.count)
    .slice(0, 100);
  const out = [];
  for (const b of bad) {
    const rows = await db.gemRating.findMany({ where: { placeId: b.placeId }, orderBy: { updatedAt: 'desc' }, select: { name: true, note: true, noteStatus: true } });
    out.push({
      placeId: b.placeId,
      name: rows.find((r) => r.name)?.name ?? '',
      count: b.count,
      recommendPct: Math.round((b.up / b.count) * 100),
      // Every note that is not refused: the team sees what travellers wrote, also before the check.
      notes: rows.filter((r) => r.note && r.noteStatus !== 'rejected').slice(0, 5).map((r) => r.note),
    });
  }
  return out;
}

type Check = (note: string, gemName: string) => Promise<Verdict>;

/** Checks waiting notes (right after rating, and every 10 minutes with the photo sweep): public, refused or tried again. */
export async function checkPendingNotes(db: Db, check: Check = checkNote, ids?: string[]) {
  const rows = await db.gemRating.findMany({
    where: { noteStatus: 'pending', ...(ids ? { id: { in: ids } } : {}) },
    orderBy: [{ noteCheckAttempts: 'asc' }, { updatedAt: 'asc' }],
    take: 20,
    select: { id: true, note: true, name: true, noteCheckAttempts: true },
  });
  for (const r of rows) {
    const v = await check(r.note, r.name).catch(() => null);
    // Only the same note is updated: a traveller may have changed it while the check ran.
    const same = { id: r.id, note: r.note, noteStatus: 'pending' };
    if (!v || v.failed) {
      const tries = r.noteCheckAttempts + 1;
      await db.gemRating.updateMany({ where: same, data: { noteCheckAttempts: tries, ...(tries >= MAX_NOTE_CHECKS ? { noteStatus: 'rejected' } : {}) } });
    } else {
      await db.gemRating.updateMany({ where: same, data: { noteStatus: v.reject ? 'rejected' : 'public' } });
    }
  }
  return { checked: rows.length };
}

/** Report a note (the same "notice and action" as for photos): kept as a report, and the team hears it at once. */
export async function reportNote(db: Db, r: { ratingId: string; reason: ReportReason; note?: string; reporterId: string | null; email?: string }, tell: (message: string) => Promise<void>) {
  if (!REPORT_REASONS.includes(r.reason)) throw fail('Choose a reason');
  const rating = await db.gemRating.findUnique({ where: { id: r.ratingId }, select: { id: true, name: true, note: true, noteStatus: true } });
  if (!rating || !rating.note) throw fail('Note not found', 404);
  const why = (r.note ?? '').trim().slice(0, 1000);
  await db.feedback.create({
    data: { type: 'report', message: `${r.reason}${why ? `: ${why}` : ''}`, page: `/gem-note/${rating.id}`, email: (r.email ?? '').slice(0, 200), userId: r.reporterId },
  });
  await tell(`🚩 Gem-notitie gemeld (${r.reason}) — ${rating.name}, rating ${rating.id}, status ${rating.noteStatus}: "${rating.note}". ${why ? `Reden: "${why}". ` : ''}Verbergen: POST /api/community/gem-ratings/${rating.id}/hide.`);
  return { reported: true };
}

/** The team takes a note down; the thumb itself still counts. */
export async function hideNote(db: Db, ratingId: string) {
  const { count } = await db.gemRating.updateMany({ where: { id: ratingId }, data: { noteStatus: 'rejected' } });
  return { hidden: count > 0 };
}
