// Stopping Plus (30 Nov). The terms promise: "you can stop it any time and it keeps working until the end of the
// paid month or year". So Stripe ends the subscription at the period end; until then Plus stays on.
import type { PrismaClient } from '@prisma/client';

export async function stopPlus(db: PrismaClient, userId: string, o: { cancelAtPeriodEnd: (subscriptionId: string) => Promise<void> }) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  // Plus without a subscription (a gift voucher, invite bonus days) costs nothing and simply runs out.
  if (!user.stripeSubscriptionId) return { stopped: false, until: user.subscriptionExpires };
  await o.cancelAtPeriodEnd(user.stripeSubscriptionId);
  await db.user.update({ where: { id: userId }, data: { plusCancelled: true } });
  return { stopped: true, until: user.subscriptionExpires };
}
