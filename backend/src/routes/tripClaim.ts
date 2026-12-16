import type { PrismaClient } from '@prisma/client';
import { editKeyMatches } from '../utils/edits';
import { hasPlus } from '../utils/billing';

/**
 * A trip planned before signing up or in joins the account (launch review, 16 Dec). Proof is the trip's edit key,
 * which only the browser that planned it holds. Only a trip without an owner moves, and the free plan keeps one
 * trip as when planning (a trip with a Trip pass is kept anyway, as the pass does).
 */
export async function claimTrip(
  db: Pick<PrismaClient, 'trip' | 'user'>,
  { tripId, userId, key }: { tripId: string; userId: string; key: string | undefined },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const trip = await db.trip.findUnique({ where: { id: tripId } });
  if (!trip) return { status: 404, body: { error: 'Trip not found' } };
  let planner: Record<string, unknown> = {};
  try { planner = JSON.parse(trip.planner || '{}'); } catch { /* unreadable: no key matches */ }
  if (!editKeyMatches(planner.editKeyHash, key)) return { status: 403, body: { error: 'Only whoever planned this trip can do this.' } };
  if (trip.userId === userId) return { status: 200, body: { claimed: true } };
  if (trip.userId) return { status: 200, body: { claimed: false, reason: 'owned' } };
  if (planner.pass !== true) {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!hasPlus(user as never) && (await db.trip.count({ where: { userId } })) >= 1) return { status: 200, body: { claimed: false, reason: 'limit' } };
  }
  const moved = await db.trip.updateMany({ where: { id: tripId, userId: null }, data: { userId } });
  return { status: 200, body: moved.count ? { claimed: true } : { claimed: false, reason: 'owned' } };
}
