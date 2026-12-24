import { withAttribution } from '../utils/billing';
import { readAttribution } from '../utils/attribution';
import { readMetaContext, withMetaCheckout } from '../utils/metaCapi';
import { checkoutStarted, withOwnMark } from '../utils/funnel';
import { withOfferArm } from '../utils/offer';
// Gift vouchers: buy (Stripe), show the printable voucher, redeem with the code, spend a gift Trip pass.
import { Router, Response, NextFunction } from 'express';
import Stripe from 'stripe';
import { prisma } from '../utils/prisma';
import { optionalAuth, requireAuth, AuthRequest } from '../middleware/auth';
import { langOf } from '../i18n/lang';
import { previewPlusForAll } from '../utils/billing';
import { GIFT_CENTS, giftCheckoutParams, isGiftKind, newGiftCode, normalizeCode, redeemGift, useGiftPass } from '../utils/gifts';

const router = Router();
const frontendUrl = () => process.env.FRONTEND_URL || 'http://localhost:5173';
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

function stripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  // The preview never takes real money (it shares the live key).
  if (previewPlusForAll() || !key || key.startsWith('sk_test_YOUR')) return null;
  return new Stripe(key, { apiVersion: '2025-03-31.basil' as Stripe.LatestApiVersion });
}

// POST /api/gifts/checkout { kind, toName?, fromName?, message? } → { url }
router.post('/checkout', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const kind = req.body?.kind;
    if (!isGiftKind(kind)) return res.status(400).json({ error: 'Choose a year of Plus or a Trip pass.' });
    const s = stripe();
    if (!s) return res.status(503).json({ error: 'Payments are not open yet.' });
    const user = req.userId ? await prisma.user.findUnique({ where: { id: req.userId } }) : null;
    const gift = await prisma.gift.create({
      data: {
        code: newGiftCode(),
        kind,
        amountCents: GIFT_CENTS[kind],
        toName: text(req.body?.toName, 60),
        fromName: text(req.body?.fromName, 60),
        message: text(req.body?.message, 300),
        buyerUserId: user?.id ?? null,
      },
    });
    const session = await s.checkout.sessions.create(withOfferArm(withOwnMark(withMetaCheckout(withAttribution(giftCheckoutParams({ id: gift.id, code: gift.code, kind }, { frontendUrl: frontendUrl(), lang: langOf(req.headers['x-lang']), email: user?.email }), readAttribution(req)), readMetaContext(req)), req), req));
    void checkoutStarted(prisma, req, 'gift', !!user);
    res.json({ url: session.url });
  } catch (err) {
    next(err);
  }
});

// POST /api/gifts/use-pass { tripId }: spend one gift Trip pass on a trip.
router.post('/use-pass', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await useGiftPass(prisma, req.userId!, String(req.body?.tripId ?? ''));
    res.json({ ok: true });
  } catch (err: any) {
    if (/no gift pass|not found/i.test(err.message ?? '')) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// GET /api/gifts/:code → what the voucher shows (only once it is paid).
router.get('/:code', async (req, res: Response, next: NextFunction) => {
  try {
    const gift = await prisma.gift.findUnique({ where: { code: normalizeCode(req.params.code) } });
    if (!gift) return res.status(404).json({ error: 'Gift code not found' });
    if (!gift.paidAt) return res.json({ code: gift.code, kind: gift.kind, paid: false });
    res.json({ code: gift.code, kind: gift.kind, paid: true, redeemed: !!gift.redeemedAt, toName: gift.toName, fromName: gift.fromName, message: gift.message });
  } catch (err) {
    next(err);
  }
});

// POST /api/gifts/:code/redeem → { kind }
router.post('/:code/redeem', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.json(await redeemGift(prisma, req.params.code, req.userId!));
  } catch (err: any) {
    if (/not found|not paid|already used/i.test(err.message ?? '')) return res.status(400).json({ error: err.message });
    next(err);
  }
});

export default router;
