// GDPR rights (30 Nov): a traveller downloads everything RoamGem keeps about them (art. 15 and 20) and deletes their
// account themselves (art. 17). Deleting stops a running Plus subscription first, so nobody pays for a gone account.
import type { PrismaClient } from '@prisma/client';

/** Fields that never leave the server: password hashes, edit keys, raw photo bytes. */
const SECRET = new Set(['password', 'editKey', 'editToken', 'photo']);
const clean = <T extends Record<string, unknown>>(rows: T[]) =>
  rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !SECRET.has(k))));

export async function exportAccount(db: PrismaClient, userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const [trips, posts, likes, gemAdds, savedGems, communityGems, checkIns, purchases, clicks, feedback, giftsBought, giftsRedeemed, invites, gemRatings] = await Promise.all([
    db.trip.findMany({ where: { userId } }),
    db.post.findMany({ where: { userId }, select: { id: true, gemId: true, caption: true, status: true, distanceM: true, points: true, createdAt: true } }),
    db.like.findMany({ where: { userId } }),
    db.gemAdd.findMany({ where: { userId } }),
    db.savedGem.findMany({ where: { userId } }),
    db.communityGem.findMany({ where: { userId } }),
    db.checkIn.findMany({ where: { userId } }),
    db.templatePurchase.findMany({ where: { userId } }),
    db.affiliateClick.findMany({ where: { userId } }),
    db.feedback.findMany({ where: { userId } }),
    db.gift.findMany({ where: { buyerUserId: userId } }),
    db.gift.findMany({ where: { redeemedById: userId } }),
    db.invite.findMany({ where: { OR: [{ inviterId: userId }, { inviteeId: userId }] } }),
    db.gemRating.findMany({ where: { userId }, select: { placeId: true, name: true, tripId: true, recommend: true, note: true, noteStatus: true, createdAt: true, updatedAt: true } }),
  ]);
  const { password: _password, resetTokenHash: _hash, resetTokenExpires: _expires, ...account } = user;
  return {
    exportedAt: new Date().toISOString(),
    note: 'Everything RoamGem keeps about your account. Your community photos themselves can be seen on your posts; payments are handled by Stripe, which keeps its own records.',
    account,
    trips: clean(trips as never),
    communityPosts: posts,
    likes,
    gemsAddedToTrips: gemAdds,
    savedGems,
    suggestedGems: clean(communityGems as never),
    checkIns: clean(checkIns as never),
    templatePurchases: purchases,
    partnerClicks: clicks,
    feedback,
    giftsBought: giftsBought,
    giftsRedeemed: giftsRedeemed,
    invites,
    gemRatings,
  };
}

export type CancelSubscription = (subscriptionId: string) => Promise<void>;

/**
 * Deletes the account and what belongs only to it. What helps others stays without the person: a feedback idea
 * keeps its text, a bought gift voucher stays valid for whoever has the code, a friend's account stays.
 */
export async function deleteAccount(db: PrismaClient, userId: string, o: { cancelSubscription?: CancelSubscription } = {}) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  let subscriptionNote: string | null = null;
  if (user.stripeSubscriptionId && o.cancelSubscription) {
    try {
      await o.cancelSubscription(user.stripeSubscriptionId);
    } catch (err) {
      // The account still goes; the team is told to stop the subscription by hand (see the route).
      subscriptionNote = `subscription ${user.stripeSubscriptionId} not cancelled: ${(err as Error).message}`;
    }
  }
  await db.$transaction([
    db.affiliateClick.deleteMany({ where: { userId } }),
    db.checkIn.deleteMany({ where: { userId } }),
    db.templatePurchase.deleteMany({ where: { userId } }),
    db.invite.deleteMany({ where: { OR: [{ inviterId: userId }, { inviteeId: userId }] } }),
    db.feedback.updateMany({ where: { userId }, data: { userId: null, email: '' } }),
    db.purchase.updateMany({ where: { userId }, data: { userId: null } }), // counts per channel stay, without the person
    db.gift.updateMany({ where: { buyerUserId: userId }, data: { buyerUserId: null } }),
    db.gift.updateMany({ where: { redeemedById: userId }, data: { redeemedById: null } }),
    db.user.updateMany({ where: { invitedById: userId }, data: { invitedById: null } }),
    db.booking.updateMany({ where: { userId }, data: { userId: null } }),
    db.trip.deleteMany({ where: { userId } }),
    // Posts, likes, saved and suggested gems and gem ratings go with the user (cascade); found gems keep the place, not the finder.
    db.user.delete({ where: { id: userId } }),
  ]);
  return { deleted: true, subscriptionNote };
}
