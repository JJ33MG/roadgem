// The corrected texts of the ad trips (31 Dec), against a real database.
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AD_SCENES } from '../seo/adLanding';
import { AD_TEXT_FIXES, AD_TIP_FIXES, fixAdTripTexts } from './adTripTexts';
import { allowedText, brokenRules } from './placeRules';

const url = process.env.TEST_DATABASE_URL;
const ids = [...new Set(AD_TEXT_FIXES.map((f) => f.trip))];

describe('the corrections themselves', () => {
  it('belong to trips our ads open, change the text, and break no rule of a place', () => {
    const ours = Object.values(AD_SCENES).map((s) => s.trip);
    for (const f of AD_TEXT_FIXES) {
      expect(ours).toContain(f.trip);
      expect(f.now.activity).not.toBe(f.was.activity);
      expect(brokenRules([f.now]), f.now.activity).toEqual([]);
      // As the writer is asked: short sentences.
      expect(f.now.description.split(' ').length, f.now.activity).toBeLessThanOrEqual(25);
    }
    for (const f of AD_TIP_FIXES) expect(allowedText(f.now)).toBe(true);
  });
});

describe.skipIf(!url)('fixAdTripTexts', () => {
  const db = new PrismaClient({ datasources: { db: { url: url ?? 'postgresql://unused' } } });
  const other = 'ad-text-test-other';
  const clean = () => db.trip.deleteMany({ where: { id: { in: [...ids, other] } } });
  const make = (id: string) => db.trip.create({
    data: {
      id, startLocation: 'A', destination: 'B', startDate: '2027-06-08', endDate: '2027-06-10', days: 3, budget: 750, travelStyle: 'culture', priorities: '[]', totalCost: 1, totalDistance: 1, stops: '[]', highlights: '[]', weather: '[]',
      tips: JSON.stringify(['First tip.', AD_TIP_FIXES[0].was]),
      itineraryDays: {
        create: [1, 2, 3].map((day) => ({
          day,
          activities: { create: (['morning', 'afternoon', 'evening'] as const).map((slot) => {
            const f = AD_TEXT_FIXES.find((x) => (x.trip === id || (id === other && x.trip === ids[0])) && x.day === day && x.slot === slot);
            return { slot, time: '08:00', location: 'Somewhere', estimatedCost: 0, notes: 'Old note', ...(f ? f.was : { activity: `Day ${day} ${slot}`, description: 'Fine as it is.' }) };
          }) },
        })),
      },
    },
  });
  const texts = async (tripId: string) => (await db.tripActivity.findMany({ where: { tripDay: { tripId } }, include: { tripDay: true }, orderBy: [{ tripDay: { day: 'asc' } }, { slot: 'asc' }] })).map((a) => ({ day: a.tripDay.day, slot: a.slot, time: a.time, activity: a.activity, location: a.location, description: a.description, notes: a.notes }));
  beforeEach(clean);
  afterAll(async () => { await clean(); await db.$disconnect(); });

  it('corrects exactly those texts, once, and no other trip', async () => {
    for (const id of [...ids, other]) await make(id);
    const before = await texts(other);
    expect(await fixAdTripTexts(db)).toBe(AD_TEXT_FIXES.length + AD_TIP_FIXES.length);
    for (const f of AD_TEXT_FIXES) {
      const all = await texts(f.trip);
      expect(all.find((a) => a.day === f.day && a.slot === f.slot)).toEqual({ day: f.day, slot: f.slot, time: '08:00', ...f.now });
      expect(all.filter((a) => a.description === 'Fine as it is.')).toHaveLength(9 - AD_TEXT_FIXES.filter((x) => x.trip === f.trip).length);
    }
    expect(JSON.parse((await db.trip.findUnique({ where: { id: AD_TIP_FIXES[0].trip } }))!.tips)).toEqual(['First tip.', AD_TIP_FIXES[0].now]);
    expect(await texts(other)).toEqual(before);
    expect(JSON.parse((await db.trip.findUnique({ where: { id: other } }))!.tips)[1]).toBe(AD_TIP_FIXES[0].was);
    expect(await fixAdTripTexts(db)).toBe(0);
  });

  it('leaves a text that was changed since, and a database without these trips', async () => {
    expect(await fixAdTripTexts(db)).toBe(0);
    const f = AD_TEXT_FIXES[0];
    await make(f.trip);
    await db.tripActivity.updateMany({ where: { activity: f.was.activity, tripDay: { tripId: f.trip } }, data: { description: 'Changed by hand.' } });
    await fixAdTripTexts(db);
    expect((await texts(f.trip)).find((a) => a.day === f.day && a.slot === f.slot)).toMatchObject({ activity: f.was.activity, description: 'Changed by hand.' });
  });
});
