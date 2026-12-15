// "Stop Plus" (30 Nov): really stops the Stripe subscription at the end of the paid period, keeps Plus until then,
// and never takes away Plus that was a gift. Runs against Postgres when TEST_DATABASE_URL is set.
import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { stopPlus } from './plusStop';
import { applyStripeEvent, hasPlus } from './billing';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('stop Plus', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  afterAll(() => db?.$disconnect());
  const until = new Date(Date.now() + 20 * 86_400_000);
  const member = (sub: string | null) => db.user.create({ data: { email: `stop-${Date.now()}-${Math.random()}@t.local`, password: 'x', name: 'M', subscriptionTier: 'premium', subscriptionExpires: until, stripeSubscriptionId: sub } });

  it('asks Stripe to end the subscription at the period end and keeps Plus until then', async () => {
    const u = await member('sub_9');
    const asked: string[] = [];
    const r = await stopPlus(db, u.id, { cancelAtPeriodEnd: async (id) => { asked.push(id); } });
    expect(asked).toEqual(['sub_9']);
    expect(r).toEqual({ stopped: true, until });
    const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.plusCancelled).toBe(true);
    expect(hasPlus(after)).toBe(true);
  });

  it('does not touch Plus that has no subscription behind it (a gift or bonus days)', async () => {
    const u = await member(null);
    const r = await stopPlus(db, u.id, { cancelAtPeriodEnd: async () => { throw new Error('must not be called'); } });
    expect(r).toEqual({ stopped: false, until });
    expect(hasPlus(await db.user.findUniqueOrThrow({ where: { id: u.id } }))).toBe(true);
  });

  it('a new subscription after stopping clears the stop', async () => {
    const u = await member('sub_old');
    await stopPlus(db, u.id, { cancelAtPeriodEnd: async () => undefined });
    await applyStripeEvent(db as never, { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', mode: 'subscription', subscription: 'sub_new', metadata: { userId: u.id } } } } as never);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).plusCancelled).toBe(false);
  });
});
