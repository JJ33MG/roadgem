import { stopPlus } from '../utils/plusStop';
import { getStripe } from './stripe';
import { Router, Response, NextFunction } from 'express';
import { prisma } from '../utils/prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { hasPlus } from '../utils/billing';

const router = Router();

router.get('/status', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // An ended period shows as free, also when Stripe's cancellation message never arrived.
    res.json({
      subscriptionTier: hasPlus(user) ? 'premium' : 'free',
      subscriptionExpires: user.subscriptionExpires,
    });
  } catch (err) {
    next(err);
  }
});

/** Plus without paying: only for testing, with ALLOW_DIRECT_UPGRADE=true (never on the live site). */
export const directUpgradeAllowed = (env: Record<string, string | undefined> = process.env) => env.ALLOW_DIRECT_UPGRADE === 'true';

router.post('/upgrade', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!directUpgradeAllowed()) return res.status(403).json({ error: 'Plus is started through checkout.' });
  try {
    const expires = new Date();
    expires.setMonth(expires.getMonth() + 1);

    const user = await prisma.user.update({
      where: { id: req.userId },
      data: { subscriptionTier: 'premium', subscriptionExpires: expires },
    });

    res.json({
      subscriptionTier: user.subscriptionTier,
      subscriptionExpires: user.subscriptionExpires,
    });
  } catch (err) {
    next(err);
  }
});

// "Stop Plus" (30 Nov): Stripe ends the subscription at the end of the paid period; Plus works until then.
// (Before, this only switched the account to free and Stripe kept charging.)
router.post('/downgrade', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const r = await stopPlus(prisma, req.userId!, {
      cancelAtPeriodEnd: async (id) => { await getStripe().subscriptions.update(id, { cancel_at_period_end: true }); },
    });
    res.json({ stopped: r.stopped, subscriptionExpires: r.until });
  } catch (err) {
    next(err);
  }
});

export default router;
