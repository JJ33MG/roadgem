import { afterEach, describe, expect, it, vi } from 'vitest';
import { emailTrip, mailingOff, purchaseEmail, sendPurchaseMail, tripLinkEmail, validEmail } from './tripMail';

describe('validEmail', () => {
  it('takes a normal address and refuses junk, header tricks and very long input', () => {
    expect(validEmail(' Ann@Example.com ')).toBe('ann@example.com');
    expect(validEmail('a.b+trip@mail.co.uk')).toBe('a.b+trip@mail.co.uk');
    for (const bad of ['', 'ann', 'ann@', '@x.com', 'a b@x.com', 'a@x', 'a@x.com\nbcc:b@y.com', 'a@x.com,b@y.com', `${'a'.repeat(250)}@x.com`, 42, null]) {
      expect(validEmail(bad)).toBeNull();
    }
  });
});

describe('the purchase confirmation mail', () => {
  const site = 'https://roamgem.com';
  it('a Trip pass mail links to the trip, in the buyer\'s language', () => {
    const m = purchaseEmail({ kind: 'trip_pass', email: 'a@b.co', tripId: 't1', lang: 'nl' }, site);
    expect(m.subject).toMatch(/Trip pass/);
    expect(m.html).toContain('https://roamgem.com/trips/t1');
    expect(m.html).toMatch(/Bekijk je reis/);
  });
  it('the activity book mail opens the book on the trip; a gift links to its voucher; Plus links to the account', () => {
    expect(purchaseEmail({ kind: 'kids_book', email: 'a@b.co', tripId: 't1', lang: 'en' }, site).html).toContain('https://roamgem.com/trips/t1#kids-book');
    expect(purchaseEmail({ kind: 'gift', email: 'a@b.co', giftCode: 'AB12-CD34', lang: 'en' }, site).html).toContain('https://roamgem.com/gift/AB12-CD34');
    expect(purchaseEmail({ kind: 'plus', email: 'a@b.co', lang: 'de' }, site).html).toContain('https://roamgem.com/dashboard');
  });
  it('every language has every kind', () => {
    for (const lang of ['en', 'nl', 'fr', 'de', 'es', 'it'] as const) {
      for (const kind of ['trip_pass', 'kids_book', 'gift', 'plus'] as const) {
        const m = purchaseEmail({ kind, email: 'a@b.co', tripId: 't1', giftCode: 'X', lang }, site);
        expect(m.subject.length).toBeGreaterThan(5);
        expect(m.html).not.toContain('undefined');
      }
    }
  });
});

describe('sendPurchaseMail', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('sends one mail and never throws when sending fails', async () => {
    vi.stubEnv('VITEST', '');
    vi.stubEnv('NODE_ENV', 'production');
    const send = vi.fn(async () => { throw new Error('smtp down'); });
    await expect(sendPurchaseMail({ kind: 'trip_pass', email: 'a@b.co', tripId: 't1', lang: 'en' }, send)).resolves.toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect((send.mock.calls[0] as unknown as [{ to: string }])[0].to).toBe('a@b.co');
  });
  it('sends nothing in tests or with DRY_RUN', async () => {
    expect(mailingOff()).toBe(true); // vitest
    const send = vi.fn(async () => true);
    expect(await sendPurchaseMail({ kind: 'plus', email: 'a@b.co', lang: 'en' }, send)).toBe(false);
    vi.stubEnv('VITEST', '');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DRY_RUN', 'true');
    expect(await sendPurchaseMail({ kind: 'plus', email: 'a@b.co', lang: 'en' }, send)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('"Email me this trip"', () => {
  const trip = { id: 't1', startLocation: 'Gent, Belgium', destination: '<b>Lyon</b>, France' };
  function deps(found = true) {
    return {
      db: { trip: { findUnique: vi.fn(async () => (found ? trip : null)) } },
      send: vi.fn(async (_m: { to: string; subject: string; html: string }) => true),
    };
  }
  const limits = () => ({ ip: () => true, trip: () => true, to: () => true });

  it('sends the trip link to the address, escaped, and stores nothing', async () => {
    const d = deps();
    const out = await emailTrip(d.db as never, { tripId: 't1', to: 'Ann@Example.com', lang: 'fr', ip: '1.2.3.4', site: 'https://roamgem.com' }, d.send, limits());
    expect(out).toEqual({ status: 200, body: { ok: true } });
    const mail = d.send.mock.calls[0][0];
    expect(mail.to).toBe('ann@example.com');
    expect(mail.html).toContain('https://roamgem.com/trips/t1');
    expect(mail.html).not.toContain('<b>Lyon');
    expect(mail.subject).toContain('Lyon');
  });
  it('refuses a bad address (400), an unknown trip (404) and too many sends (429)', async () => {
    const d = deps();
    expect((await emailTrip(d.db as never, { tripId: 't1', to: 'nope', lang: 'en', ip: 'x', site: 's' }, d.send, limits())).status).toBe(400);
    expect((await emailTrip(deps(false).db as never, { tripId: 'zz', to: 'a@b.co', lang: 'en', ip: 'x', site: 's' }, d.send, limits())).status).toBe(404);
    for (const block of ['ip', 'trip', 'to'] as const) {
      const l = { ...limits(), [block]: () => false };
      expect((await emailTrip(d.db as never, { tripId: 't1', to: 'a@b.co', lang: 'en', ip: 'x', site: 's' }, d.send, l)).status).toBe(429);
    }
    expect(d.send).not.toHaveBeenCalled();
  });
  it('says so when the mail could not be sent (503)', async () => {
    const d = deps();
    d.send.mockResolvedValueOnce(false);
    expect((await emailTrip(d.db as never, { tripId: 't1', to: 'a@b.co', lang: 'en', ip: 'x', site: 's' }, d.send, limits())).status).toBe(503);
  });
  it('the trip mail exists in all six languages', () => {
    for (const lang of ['en', 'nl', 'fr', 'de', 'es', 'it'] as const) {
      const m = tripLinkEmail(lang, 'https://x/trips/t1', 'A', 'B');
      expect(m.subject).toContain('A');
      expect(m.html).toContain('https://x/trips/t1');
    }
  });
});
