// Rating a gem after the visit (12 Dec): recommend or not, an optional short note, one per traveller and gem.
// The rules are tested without a database; the rest runs against Postgres when TEST_DATABASE_URL is set.
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  checkPendingNotes, dayHasCome, flaggedGems, isFlagged, MAX_NOTE_CHECKS, MIN_RATINGS, noteProblem, ratingsFor, rateGem, removeRating, summarize, visitDay,
} from './ratings';
import { newEditKey } from '../utils/edits';
import { deleteAccount, exportAccount } from '../utils/account';

const row = (recommend: boolean, note = '', noteStatus = 'none', at = '2026-12-01T10:00:00Z') => ({ id: `r-${note}`, recommend, note, noteStatus, updatedAt: new Date(at) });

describe('gem rating rules', () => {
  it('shows a share only from 3 ratings on', () => {
    expect(MIN_RATINGS).toBe(3);
    expect(summarize([row(true), row(true)])).toEqual({ count: 2, recommendPct: null, notes: [] });
    const many = [...Array.from({ length: 12 }, () => row(true)), row(false)];
    expect(summarize(many)).toMatchObject({ count: 13, recommendPct: 92 });
  });

  it('shows only checked notes, newest first, at most 3, and none below the minimum', () => {
    const rows = [
      row(true, 'old', 'public', '2026-11-01T10:00:00Z'),
      row(true, 'waiting', 'pending', '2026-12-05T10:00:00Z'),
      row(false, 'nasty', 'rejected', '2026-12-05T10:00:00Z'),
      row(true, 'newest', 'public', '2026-12-04T10:00:00Z'),
      row(true, 'middle', 'public', '2026-12-02T10:00:00Z'),
      row(false, 'older', 'public', '2026-11-20T10:00:00Z'),
    ];
    expect(summarize(rows).notes).toEqual([
      { id: 'r-newest', text: 'newest', recommend: true },
      { id: 'r-middle', text: 'middle', recommend: true },
      { id: 'r-older', text: 'older', recommend: false },
    ]);
    expect(summarize(rows.slice(0, 2)).notes).toEqual([]);
  });

  it('flags a gem quietly when at least 3 travellers rated it and at most 40% recommend it', () => {
    expect(isFlagged({ count: 3, up: 1 })).toBe(true);
    expect(isFlagged({ count: 10, up: 4 })).toBe(true);
    expect(isFlagged({ count: 3, up: 2 })).toBe(false);
    expect(isFlagged({ count: 2, up: 0 })).toBe(false);
  });

  it('refuses links, email addresses and phone numbers in a note, and keeps ordinary text', () => {
    for (const bad of ['see www.example.com', 'https://x.io great', 'mail me at a.b@c.de', 'call +32 470 12 34 56', 'shop.example.com/deal']) {
      expect(noteProblem(bad), bad).toBe('Leave out links, email addresses and phone numbers.');
    }
    for (const ok of ['Lovely spot, park at the church and walk 10 min.', 'Closed on Mondays in 2026.', 'Great views. Busy after 11.']) {
      expect(noteProblem(ok), ok).toBeNull();
    }
  });

  it('a gem\'s visit day is the trip start plus its day; it may be rated from that day (European time)', () => {
    expect(visitDay('2026-12-01', 3)).toBe('2026-12-03');
    expect(visitDay('2026-12-01')).toBe('2026-12-01');
    expect(visitDay('')).toBeNull();
    expect(visitDay('soon')).toBeNull();
    expect(dayHasCome('2026-12-03', new Date('2026-12-03T08:00:00Z'))).toBe(true);
    // 23:30 UTC is already the next day in Europe.
    expect(dayHasCome('2026-12-04', new Date('2026-12-03T23:30:00Z'))).toBe(true);
    expect(dayHasCome('2026-12-05', new Date('2026-12-03T12:00:00Z'))).toBe(false);
    expect(dayHasCome(null, new Date())).toBe(false);
  });
});

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('rating gems in the database', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  const now = new Date('2026-12-10T12:00:00Z');
  const gems = [
    { placeId: 'gr-p1', name: 'Lerma', latitude: 42, longitude: -3.75, day: 1 },
    { placeId: 'gr-p2', name: 'Covarrubias', latitude: 42.06, longitude: -3.52, day: 2 },
    { placeId: 'gr-p3', name: 'Later', latitude: 42.1, longitude: -3.5, day: 30 },
  ];
  let n = 0;
  const traveller = () => db.user.create({ data: { email: `gr${++n}-${Date.now()}@test.local`, password: 'x', name: `Rater ${n}` } });
  const trip = (userId: string | null, startDate = '2026-12-01', planner = '{}') =>
    db.trip.create({ data: { userId, startLocation: 'Burgos', destination: 'Madrid', startDate, endDate: '', days: 30, budget: 0, travelStyle: 'balanced', priorities: '[]', totalCost: 0, totalDistance: 0, stops: '[]', highlights: '[]', tips: '[]', weather: '[]', hiddenGems: JSON.stringify(gems), planner } as never });
  const rate = async (recommend: boolean, note = '', placeId = 'gr-p1') => {
    const u = await traveller();
    const t = await trip(u.id);
    return rateGem(db, { userId: u.id, tripId: t.id, placeId, recommend, note, now });
  };

  beforeEach(async () => {
    await db.gemRating.deleteMany();
  });
  // Check-ins give points: leave none behind for the board and feed tests.
  afterAll(async () => {
    await db.checkIn.deleteMany({ where: { placeId: { startsWith: 'gr-' } } });
    await db?.$disconnect();
  });

  it('keeps one rating per traveller and gem, and a second rating changes it', async () => {
    const u = await traveller();
    const t = await trip(u.id);
    const first = await rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: true, now });
    expect(first.mine).toEqual({ recommend: true, note: '', noteStatus: 'none' });
    const again = await rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: false, note: '  Closed when we came.  ', now });
    expect(again.mine).toEqual({ recommend: false, note: 'Closed when we came.', noteStatus: 'pending' });
    const rows = await db.gemRating.findMany({ where: { placeId: 'gr-p1' } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Lerma', tripId: t.id });
  });

  it('cuts a long note to 280 characters and refuses a note with a link', async () => {
    const r = await rate(true, 'a'.repeat(400));
    expect(r.mine.note).toHaveLength(280);
    await expect(rate(true, 'more at www.spam.example')).rejects.toMatchObject({ status: 400, message: 'Leave out links, email addresses and phone numbers.' });
  });

  it('keeps a checked note public when only the thumb changes', async () => {
    const u = await traveller();
    const t = await trip(u.id);
    await rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: true, note: 'Nice', now });
    await db.gemRating.updateMany({ where: { userId: u.id }, data: { noteStatus: 'public' } });
    const r = await rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: false, note: 'Nice', now });
    expect(r.mine.noteStatus).toBe('public');
  });

  it('only on your own trip, only gems of that trip, and only from the gem\'s day on', async () => {
    const u = await traveller();
    const other = await traveller();
    const t = await trip(u.id);
    await expect(rateGem(db, { userId: other.id, tripId: t.id, placeId: 'gr-p1', recommend: true, now })).rejects.toMatchObject({ status: 403, message: 'Rate gems on your own trips.' });
    await expect(rateGem(db, { userId: u.id, tripId: t.id, placeId: 'nope', recommend: true, now })).rejects.toMatchObject({ status: 404 });
    await expect(rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p3', recommend: true, now })).rejects.toMatchObject({ status: 400, message: 'Rate a gem once you have been there.' });
    await expect(rateGem(db, { userId: u.id, tripId: 'missing', placeId: 'gr-p1', recommend: true, now })).rejects.toMatchObject({ status: 404 });
    await expect(rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: 'yes' as never, now })).rejects.toMatchObject({ status: 400 });
  });

  it('a trip planned on this device counts with its edit key; a trip without dates needs a check-in first', async () => {
    const u = await traveller();
    const key = newEditKey();
    const t = await trip(null, '', JSON.stringify({ editKeyHash: key.hash }));
    await expect(rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: true, editKey: key.key, now })).rejects.toMatchObject({ message: 'Rate a gem once you have been there.' });
    await db.checkIn.create({ data: { userId: u.id, tripId: t.id, placeId: 'gr-p1', name: 'Lerma', lat: 42, lng: -3.75, distanceM: 10, points: 20 } });
    expect((await rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: true, editKey: key.key, now })).mine.recommend).toBe(true);
  });

  it('lists the totals for anyone, and for the traveller their own rating and which gems they may rate', async () => {
    await rate(true, 'Worth it');
    await rate(true);
    await rate(false);
    await db.gemRating.updateMany({ where: { note: 'Worth it' }, data: { noteStatus: 'public' } });
    const anyone = await ratingsFor(db, { placeIds: ['gr-p1', 'gr-p2'], now });
    expect(anyone['gr-p1']).toEqual({ count: 3, recommendPct: 67, notes: [{ id: expect.any(String), text: 'Worth it', recommend: true }], mine: null, canRate: false });
    expect(anyone['gr-p2']).toEqual({ count: 0, recommendPct: null, notes: [], mine: null, canRate: false });
    const u = await traveller();
    const t = await trip(u.id);
    const me = await ratingsFor(db, { placeIds: ['gr-p1', 'gr-p3'], viewerId: u.id, tripId: t.id, now });
    expect(me['gr-p1'].canRate).toBe(true);
    expect(me['gr-p3'].canRate).toBe(false);
    // Never who rated.
    expect(JSON.stringify(anyone)).not.toMatch(/Rater|userId|@test/);
  });

  it('a traveller can take their rating back', async () => {
    const u = await traveller();
    const t = await trip(u.id);
    await rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: true, now });
    expect(await removeRating(db, u.id, 'gr-p1')).toEqual({ removed: true });
    expect(await db.gemRating.count({ where: { userId: u.id } })).toBe(0);
  });

  it('lists clearly bad gems for the Brain, worst first, with their notes', async () => {
    await rate(false, 'Fenced off now', 'gr-p2');
    await rate(false, '', 'gr-p2');
    await rate(true, '', 'gr-p2');
    await rate(true);
    await rate(true);
    await rate(false);
    const flagged = await flaggedGems(db);
    expect(flagged).toEqual([{ placeId: 'gr-p2', name: 'Covarrubias', count: 3, recommendPct: 33, notes: ['Fenced off now'] }]);
  });

  it('the note check publishes fine notes, refuses bad ones and gives up on notes it can never check', async () => {
    await rate(true, 'Lovely');
    await rate(true, 'Rude words');
    await rate(true, 'Unreadable');
    await db.gemRating.updateMany({ where: { note: 'Unreadable' }, data: { noteCheckAttempts: MAX_NOTE_CHECKS - 1 } });
    const check = async (note: string) =>
      note === 'Lovely' ? { reject: false, challengeMet: false, failed: false, note: '' }
        : note === 'Rude words' ? { reject: true, challengeMet: false, failed: false, note: 'insult' }
          : { reject: false, challengeMet: false, failed: true, note: '' };
    expect(await checkPendingNotes(db, check)).toEqual({ checked: 3 });
    const status = Object.fromEntries((await db.gemRating.findMany()).map((r) => [r.note, r.noteStatus]));
    expect(status).toEqual({ Lovely: 'public', 'Rude words': 'rejected', Unreadable: 'rejected' });
  });

  it('a reported note is kept as a report and the team hears it; the team can take a note down', async () => {
    const { reportNote, hideNote } = await import('./ratings');
    const r = await rate(true, 'Meet me there');
    const told: string[] = [];
    expect(await reportNote(db, { ratingId: r.id, reason: 'spam', note: 'advert', reporterId: null }, async (m) => { told.push(m); })).toEqual({ reported: true });
    expect((await db.feedback.findFirst({ where: { type: 'report', page: { contains: r.id } } }))?.message).toMatch(/spam.*advert/);
    expect(told[0]).toContain(r.id);
    await expect(reportNote(db, { ratingId: r.id, reason: 'boring' as never, reporterId: null }, async () => undefined)).rejects.toMatchObject({ status: 400 });
    await expect(reportNote(db, { ratingId: 'nope', reason: 'spam', reporterId: null }, async () => undefined)).rejects.toMatchObject({ status: 404 });
    expect(await hideNote(db, r.id)).toEqual({ hidden: true });
    expect((await db.gemRating.findUniqueOrThrow({ where: { id: r.id } })).noteStatus).toBe('rejected');
  });

  it('goes into the data download and goes with the account', async () => {
    const u = await traveller();
    const t = await trip(u.id);
    await rateGem(db, { userId: u.id, tripId: t.id, placeId: 'gr-p1', recommend: true, note: 'Mine', now });
    expect((await exportAccount(db, u.id)).gemRatings).toMatchObject([{ placeId: 'gr-p1', recommend: true, note: 'Mine' }]);
    await deleteAccount(db, u.id);
    expect(await db.gemRating.count({ where: { userId: u.id } })).toBe(0);
  });
});
