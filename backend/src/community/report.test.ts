// Reporting a community photo (30 Nov, EU Digital Services Act): anyone can flag it with a reason; the team hears it
// at once and the report is kept. Runs against Postgres when TEST_DATABASE_URL is set.
import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { REPORT_REASONS, reportPost } from './report';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('report a photo', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  afterAll(() => db?.$disconnect());

  async function post() {
    const u = await db.user.create({ data: { email: `rep-${Date.now()}-${Math.random()}@t.local`, password: 'x', name: 'P' } });
    const gem = await db.gem.create({ data: { placeId: `pl-${Date.now()}-${Math.random()}`, name: 'Gem', lat: 1, lng: 1, address: '' } as never });
    return db.post.create({ data: { userId: u.id, gemId: gem.id, photo: Buffer.from([1]), photoType: 'image/jpeg', distanceM: 10, status: 'public' } });
  }

  it('keeps the report and tells the team, with the reason and a link', async () => {
    const p = await post();
    const told: string[] = [];
    await reportPost(db, { postId: p.id, reason: 'private', note: 'my face', reporterId: null }, async (m) => { told.push(m); });
    const kept = await db.feedback.findFirst({ where: { type: 'report', page: { contains: p.id } } });
    expect(kept?.message).toMatch(/private.*my face/);
    expect(told[0]).toMatch(new RegExp(p.id));
  });

  it('refuses an unknown reason or a photo that does not exist', async () => {
    expect(REPORT_REASONS).toContain('illegal');
    await expect(reportPost(db, { postId: 'nope', reason: 'private', reporterId: null }, async () => undefined)).rejects.toThrow(/not found/i);
    const p = await post();
    await expect(reportPost(db, { postId: p.id, reason: 'boring' as never, reporterId: null }, async () => undefined)).rejects.toThrow(/reason/i);
  });
});
