import { describe, expect, it, vi } from 'vitest';
import {
  FOLLOW_UP_MAX_AGE_DAYS,
  followUpEmail,
  mailStatus,
  nextFollowUp,
  sweepFollowUps,
  unsubscribeUrl,
  validToken,
  newToken,
} from './tripFollowUps';

const DAY = 86_400_000;
const now = new Date('2026-12-24T12:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * DAY);

describe('mailStatus: the field only shows when RoamGem can really send (feature flag RESEND_API_KEY)', () => {
  it('no key: no email field and no follow-ups', () => {
    expect(mailStatus({})).toEqual({ email: false, followUps: false });
  });
  it('a key: both; TRIP_FOLLOW_UPS=off keeps the mail but hides the follow-up consent; DRY_RUN sends nothing', () => {
    expect(mailStatus({ RESEND_API_KEY: 're_x' })).toEqual({ email: true, followUps: true });
    expect(mailStatus({ RESEND_API_KEY: 're_x', TRIP_FOLLOW_UPS: 'off' })).toEqual({ email: true, followUps: false });
    expect(mailStatus({ RESEND_API_KEY: 're_x', DRY_RUN: 'true' })).toEqual({ email: false, followUps: false });
  });
});

describe('tokens: the row id is the unsubscribe key', () => {
  it('is long, random and URL-safe; anything else is refused', () => {
    const a = newToken();
    expect(validToken(a)).toBe(true);
    expect(newToken()).not.toBe(a);
    for (const bad of ['', 'short', 'a/b'.repeat(12), 42, null, `${a}<`]) expect(validToken(bad)).toBe(false);
    expect(unsubscribeUrl('https://roamgem.com', a, 'nl')).toBe(`https://roamgem.com/api/trip-mail/unsubscribe/${a}?lang=nl`);
  });
});

describe('nextFollowUp: day 2 and day 5, never twice, never late', () => {
  it('waits until day 2, then sends the first; the second from day 5', () => {
    expect(nextFollowUp({ consentAt: ago(1.9), sent: 0 }, now)).toBeNull();
    expect(nextFollowUp({ consentAt: ago(2), sent: 0 }, now)).toBe(1);
    expect(nextFollowUp({ consentAt: ago(4), sent: 1 }, now)).toBeNull();
    expect(nextFollowUp({ consentAt: ago(5), sent: 1 }, now)).toBe(2);
  });
  it('a first mail that is overdue past day 5 is skipped: only the second goes (no two mails in one hour)', () => {
    expect(nextFollowUp({ consentAt: ago(5.5), sent: 0 }, now)).toBe(2);
  });
  it('too old or done: the row is deleted, nothing sent', () => {
    expect(nextFollowUp({ consentAt: ago(FOLLOW_UP_MAX_AGE_DAYS + 0.1), sent: 1 }, now)).toBe('delete');
    expect(nextFollowUp({ consentAt: ago(6), sent: 2 }, now)).toBe('delete');
  });
});

describe('followUpEmail', () => {
  const base = { link: 'https://roamgem.com/trips/t1', unsubscribe: 'https://roamgem.com/api/trip-mail/unsubscribe/tok', from: 'Munich, Germany', to: 'Ortisei, Italy' };
  it('day 2: the trip is still saved, with the link and an unsubscribe link', () => {
    const m = followUpEmail(1, 'en', { ...base, gems: [], locked: 0 });
    expect(m.subject).toMatch(/still saved/);
    expect(m.subject).toContain('Munich → Ortisei');
    expect(m.html).toContain(base.link);
    expect(m.html).toContain(base.unsubscribe);
    expect(m.text).toContain(base.unsubscribe);
  });
  it('day 5: three gems on the route by name (escaped), and how many more wait', () => {
    const m = followUpEmail(2, 'en', { ...base, gems: ['Seceda ridge', '<b>Lago</b> di Braies', 'Alpe di Siusi', 'Fourth'], locked: 6 });
    expect(m.subject).toBe("3 gems on your route you haven't opened");
    expect(m.html).toContain('Seceda ridge');
    expect(m.html).toContain('&lt;b&gt;Lago&lt;/b&gt;');
    expect(m.html).not.toContain('Fourth');
    expect(m.html).toMatch(/6 more/);
  });
  it('day 5 with fewer than three gems does not promise three', () => {
    const m = followUpEmail(2, 'en', { ...base, gems: ['Seceda ridge'], locked: 0 });
    expect(m.subject).not.toMatch(/^3 /);
  });
  it('exists in all six languages, without gaps', () => {
    for (const lang of ['en', 'nl', 'fr', 'de', 'es', 'it'] as const) {
      for (const n of [1, 2] as const) {
        const m = followUpEmail(n, lang, { ...base, gems: ['A', 'B', 'C'], locked: 2 });
        expect(m.subject.length).toBeGreaterThan(8);
        expect(m.html).toContain(base.unsubscribe);
        expect(m.html + m.subject).not.toMatch(/undefined|\{\w+\}/);
      }
    }
  });
});

describe('sweepFollowUps', () => {
  const gems = JSON.stringify([
    { name: 'Seceda ridge', day: 1 }, { name: 'Locked one', day: 1 },
    { name: 'Lago di Braies', day: 2 }, { name: 'Alpe di Siusi', day: 3 }, { name: 'Locked two', day: 3 },
  ]);
  const trip = { id: 't1', startLocation: 'Munich, Germany', destination: 'Ortisei, Italy', hiddenGems: gems, planner: JSON.stringify({ language: 'nl' }), internal: false };
  function fakeDb(rows: { id: string; email: string; tripId: string; consentAt: Date; sent: number }[], t: typeof trip | null = trip) {
    const store = new Map(rows.map((r) => [r.id, { ...r }]));
    return {
      store,
      db: {
        tripFollowUp: {
          findMany: vi.fn(async () => [...store.values()]),
          updateMany: vi.fn(async (a: { where: { id: string; sent: number }; data: { sent: number } }) => {
            const r = store.get(a.where.id);
            if (!r || r.sent !== a.where.sent) return { count: 0 };
            r.sent = a.data.sent;
            return { count: 1 };
          }),
          deleteMany: vi.fn(async (a: { where: { id: string } }) => ({ count: store.delete(a.where.id) ? 1 : 0 })),
        },
        trip: { findUnique: vi.fn(async () => t) },
      },
    };
  }
  const row = (id: string, days: number, sent = 0) => ({ id: `${id}${'x'.repeat(30)}`, email: `${id}@example.com`, tripId: 't1', consentAt: ago(days), sent });

  it('sends the day-2 mail once, in the trip language, with one-click unsubscribe headers', async () => {
    const { db, store } = fakeDb([row('a', 2.5)]);
    const send = vi.fn(async (_m: { to: string; subject: string; html: string; headers?: Record<string, string> }) => true);
    expect(await sweepFollowUps(db as never, send, now, 'https://roamgem.com')).toEqual({ sent: 1, deleted: 0, failed: 0 });
    const m = send.mock.calls[0][0];
    expect(m.to).toBe('a@example.com');
    expect(m.subject).toMatch(/bewaard/);
    expect(m.headers?.['List-Unsubscribe']).toContain('/api/trip-mail/unsubscribe/');
    expect(m.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect([...store.values()][0].sent).toBe(1);
    // A second sweep the same hour sends nothing.
    await sweepFollowUps(db as never, send, now, 'https://roamgem.com');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('the day-5 mail names the gems everyone can see (never the locked ones), then the row is deleted', async () => {
    const { db, store } = fakeDb([row('b', 5.2, 1)]);
    const send = vi.fn(async (_m: { to: string; subject: string; html: string }) => true);
    expect(await sweepFollowUps(db as never, send, now, 'https://roamgem.com')).toEqual({ sent: 1, deleted: 1, failed: 0 });
    const html = send.mock.calls[0][0].html;
    expect(html).toContain('Seceda ridge');
    expect(html).toContain('Alpe di Siusi');
    expect(html).not.toContain('Locked');
    expect(store.size).toBe(0);
  });

  it('a failed send is tried again next time (the row goes back)', async () => {
    const { db, store } = fakeDb([row('c', 2.5)]);
    const send = vi.fn(async () => false);
    expect(await sweepFollowUps(db as never, send, now, 'https://roamgem.com')).toEqual({ sent: 0, deleted: 0, failed: 1 });
    expect([...store.values()][0].sent).toBe(0);
  });

  it('a gone trip, our own trip or a stale row: deleted without a mail', async () => {
    for (const t of [null, { ...trip, internal: true }]) {
      const { db, store } = fakeDb([row('d', 2.5)], t);
      const send = vi.fn(async () => true);
      await sweepFollowUps(db as never, send, now, 'https://roamgem.com');
      expect(send).not.toHaveBeenCalled();
      expect(store.size).toBe(0);
    }
    const { db, store } = fakeDb([row('e', FOLLOW_UP_MAX_AGE_DAYS + 1)]);
    const send = vi.fn(async () => true);
    await sweepFollowUps(db as never, send, now, 'https://roamgem.com');
    expect(send).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });
});
