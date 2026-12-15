// The Onderweg-boekje (15 Dec): a printable activity book for children, made from the trip's own route facts.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { findRoadTrip } from '../seo/roadTrips';
import { bingoPool, fromRoadTrip, fromStoredTrip, planPages, quizFor, type BookInput } from './model';
import { bookPdf, buildBook, pageSvg, previewPngs } from './render';
import { SAMPLE_BOOKS, costRouteKm } from './samples';
import { BOOK_LANGS, bookText } from './text';
import { bookUnlocked, cleanNames } from './access';
import { BookCache } from './cache';

const tuscany = fromRoadTrip(findRoadTrip('tuscany-with-kids')!);
const norway = fromRoadTrip(findRoadTrip('norway-fjords-campervan')!);

/** A trip as the planner stores it: stops with coordinates, gems with their day, legs with km per country. */
const stored = {
  destination: 'Lake Garda',
  days: 3,
  totalDistance: 1150,
  stops: JSON.stringify([
    { location: 'Brussels, Belgium', latitude: 50.85, longitude: 4.35 },
    { location: 'Munich, Germany', latitude: 48.14, longitude: 11.58 },
    { location: 'Innsbruck, Austria', latitude: 47.27, longitude: 11.4 },
    { location: 'Riva del Garda, Italy', latitude: 45.89, longitude: 10.84 },
  ]),
  hiddenGems: JSON.stringify([
    { name: 'Englischer Garten', description: 'A big park', latitude: 48.15, longitude: 11.59, category: 'nature', day: 1 },
    { name: 'Golden Roof', description: 'An old balcony', latitude: 47.27, longitude: 11.39, category: 'historic', day: 2 },
    { name: 'Cascata del Varone', description: 'A waterfall in a gorge', latitude: 45.9, longitude: 10.82, category: 'nature', day: 3 },
  ]),
  planner: JSON.stringify({
    overnights: ['Munich', 'Innsbruck', 'Riva del Garda'],
    legs: [
      { km: 780, hours: 8, countries: [{ code: 'BE', km: 120 }, { code: 'DE', km: 660 }] },
      { km: 160, hours: 2, countries: [{ code: 'DE', km: 90 }, { code: 'AT', km: 70 }] },
      { km: 210, hours: 3, countries: [{ code: 'AT', km: 40 }, { code: 'IT', km: 170 }] },
    ],
  }),
};

describe('the book is made from the route facts', () => {
  it('takes a ready-made road trip: its stops, gems, countries and days', () => {
    expect(tuscany.from).toBe('Florence');
    expect(tuscany.to).toBe('Saturnia');
    expect(tuscany.stops.map((s) => s.name)).toContain('Lucca');
    expect(tuscany.stops.find((s) => s.name === 'Collodi')!.gems[0].name).toBe('Parco di Pinocchio');
    expect(tuscany.countries).toEqual(['IT']);
    expect(tuscany.totalKm).toBe(350);
    expect(tuscany.days.length).toBe(6);
    expect(tuscany.days.reduce((n, d) => n + (d.km ?? 0), 0)).toBe(350);
  });

  it('takes a planned trip: overnights become days with their km, gems go to the nearest stop', () => {
    const b = fromStoredTrip(stored);
    expect(b.from).toBe('Brussels');
    expect(b.to).toBe('Riva del Garda');
    expect(b.countries).toEqual(['BE', 'DE', 'AT', 'IT']);
    expect(b.stops.map((s) => s.country)).toEqual(['BE', 'DE', 'AT', 'IT']);
    expect(b.stops[2].gems.map((g) => g.name)).toEqual(['Golden Roof']);
    expect(b.days).toEqual([
      { day: 1, from: 'Brussels', to: 'Munich', km: 780 },
      { day: 2, from: 'Munich', to: 'Innsbruck', km: 160 },
      { day: 3, from: 'Innsbruck', to: 'Riva del Garda', km: 210 },
    ]);
    expect(b.totalKm).toBe(1150);
  });

  it('a planned trip without planner data still makes a book', () => {
    const b = fromStoredTrip({ ...stored, planner: '{}', hiddenGems: null });
    expect(b.stops.length).toBe(4);
    expect(b.days.length).toBe(3);
    expect(b.days[0].km).toBeUndefined();
  });
});

describe('car bingo only asks for what this route has', () => {
  const keys = (b: BookInput) => bingoPool(b).map((i) => i.key);
  it('vignette stickers on an Austrian route, not on an Italian-only one', () => {
    expect(keys(fromStoredTrip(stored))).toContain('vignette');
    expect(keys(tuscany)).not.toContain('vignette');
  });
  it('the flags of the countries crossed, and no others', () => {
    const k = keys(fromStoredTrip(stored));
    for (const c of ['BE', 'DE', 'AT', 'IT']) expect(k).toContain(`flag:${c}`);
    expect(k).not.toContain('flag:FR');
    expect(keys(tuscany).filter((x) => x.startsWith('flag:'))).toEqual(['flag:IT']);
  });
  it('ferries and waterfalls in Norway, mountains for Alpine countries, a border sign only when a border is crossed', () => {
    expect(keys(norway)).toEqual(expect.arrayContaining(['ferry', 'waterfall', 'tunnel']));
    expect(keys(fromStoredTrip(stored))).toEqual(expect.arrayContaining(['snowPeak', 'border']));
    expect(keys(tuscany)).not.toContain('border');
  });
  it('always has enough for two different 4×4 cards', () => {
    for (const b of [tuscany, norway, fromStoredTrip(stored), ...Object.values(SAMPLE_BOOKS).map((s) => s.input)]) {
      expect(bingoPool(b).length).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('the quiz only uses facts we have', () => {
  it('every answer is among its options and the options differ', () => {
    for (const lang of BOOK_LANGS) {
      for (const b of [tuscany, norway, fromStoredTrip(stored)]) {
        const qs = quizFor(b, lang, 'seed');
        expect(qs.length).toBeGreaterThanOrEqual(6);
        for (const q of qs) {
          expect(q.options).toContain(q.answer);
          expect(new Set(q.options).size).toBe(q.options.length);
        }
      }
    }
  });
  it('asks where a stop is with the right country, and about a gem of that stop', () => {
    const qs = quizFor(fromStoredTrip(stored), 'en', 'seed');
    const where = qs.find((q) => q.question.includes('Innsbruck') && q.question.startsWith('In which country'));
    if (where) expect(where.answer).toBe('Austria');
    const gem = qs.find((q) => q.question.startsWith('Which gem'));
    expect(gem).toBeTruthy();
    const stop = fromStoredTrip(stored).stops.find((s) => gem!.question.includes(s.name))!;
    expect(stop.gems.map((g) => g.name)).toContain(gem!.answer);
  });
});

describe('the pages', () => {
  it('has 16 to 20 pages, with a cover first and the certificate last', () => {
    for (const b of [tuscany, norway, fromStoredTrip(stored), ...Object.values(SAMPLE_BOOKS).map((s) => s.input)]) {
      const plan = planPages(b);
      expect(plan.length).toBeGreaterThanOrEqual(16);
      expect(plan.length).toBeLessThanOrEqual(20);
      expect(plan[0].kind).toBe('cover');
      expect(plan[plan.length - 1].kind).toBe('certificate');
      expect(plan.filter((p) => p.kind === 'bingo').length).toBe(2);
      expect(plan.some((p) => p.kind === 'colour')).toBe(true);
      expect(plan.some((p) => p.kind === 'progress')).toBe(true);
      expect(plan.some((p) => p.kind === 'quiz')).toBe(true);
      expect(plan.some((p) => p.kind === 'map')).toBe(true);
    }
  });
  it('a progress page covers every day', () => {
    const days = planPages(norway).filter((p) => p.kind === 'progress').flatMap((p) => (p.kind === 'progress' ? p.days : []));
    expect(days).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('writes the children\'s names on the cover and the certificate', () => {
    const pages = buildBook(tuscany, { lang: 'nl', names: ['Emma', 'Lars'] });
    const svg = pageSvg(pages[0]);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(pages[0].texts.join(' ')).toContain('Emma & Lars');
    expect(pages[pages.length - 1].texts.join(' ')).toContain('Emma & Lars');
  });
  it('is written in each of the six languages', () => {
    for (const lang of BOOK_LANGS) {
      const pages = buildBook(norway, { lang, names: [] });
      expect(pages[0].texts.join(' ')).toContain(bookText(lang).coverTitle);
    }
  });
});

describe('the PDF', () => {
  it('is a real PDF with one page per planned page, the same bytes every time', async () => {
    const a = await bookPdf(tuscany, { lang: 'en', names: ['Mia'] });
    const b = await bookPdf(tuscany, { lang: 'en', names: ['Mia'] });
    expect(a.subarray(0, 5).toString()).toBe('%PDF-');
    const pages = (a.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;
    expect(pages).toBe(planPages(tuscany).length);
    expect(createHash('sha256').update(a).digest('hex')).toBe(createHash('sha256').update(b).digest('hex'));
  }, 30_000);
  it('handles letters outside Latin-1 (Ålesund, Poreč)', async () => {
    const pdf = await bookPdf(norway, { lang: 'de', names: ['Zoë', 'Łukasz'] });
    expect(pdf.length).toBeGreaterThan(10_000);
  }, 30_000);
  it('preview: three pages as PNG, marked as a preview', async () => {
    const pngs = await previewPngs(tuscany, { lang: 'fr', names: [] });
    expect(pngs.length).toBe(3);
    for (const p of pngs) expect(p.subarray(1, 4).toString()).toBe('PNG');
  }, 30_000);
});

describe('who gets the book', () => {
  it('Plus members and trips where the book was bought', () => {
    expect(bookUnlocked({ kidsBook: true }, null)).toBe(true);
    expect(bookUnlocked({}, { subscriptionTier: 'premium', subscriptionExpires: null })).toBe(true);
    expect(bookUnlocked({}, { subscriptionTier: 'free', subscriptionExpires: null })).toBe(false);
    expect(bookUnlocked({}, null)).toBe(false);
  });
  it('keeps at most four short first names', () => {
    expect(cleanNames(['  Emma ', '', 'Lars<script>', 'A', 'B', 'C', 'D'])).toEqual(['Emma', 'Larsscript', 'A', 'B']);
    expect(cleanNames('Mia')).toEqual(['Mia']);
    expect(cleanNames(undefined)).toEqual([]);
    expect(cleanNames(['x'.repeat(40)])[0].length).toBe(20);
  });
});

describe('the cache', () => {
  it('keeps a few books for a while, never forever', () => {
    let now = 0;
    const c = new BookCache(2, 1000, () => now);
    c.set('a', Buffer.from('1'));
    c.set('b', Buffer.from('2'));
    c.set('c', Buffer.from('3'));
    expect(c.get('a')).toBeUndefined();
    expect(c.get('c')?.toString()).toBe('3');
    now = 2000;
    expect(c.get('c')).toBeUndefined();
  });
});

describe('the ten sample books', () => {
  it('cover the popular routes', () => {
    expect(Object.keys(SAMPLE_BOOKS).sort()).toEqual([
      'bavaria-castles', 'black-forest', 'istria', 'lake-bled', 'lake-garda', 'normandy', 'norway-fjords', 'provence', 'tuscany', 'tyrol',
    ]);
  });
  it('drive the same km as the cost page of their route', () => {
    for (const s of Object.values(SAMPLE_BOOKS).filter((x) => x.driveLegs)) {
      const km = s.input.days.slice(0, s.driveLegs).reduce((n, d) => n + (d.km ?? 0), 0);
      expect(km).toBe(costRouteKm(s.costRoute!));
    }
  });
});
