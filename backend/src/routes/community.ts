import { Router, Response, NextFunction } from 'express';
import { prisma } from '../utils/prisma';
import { optionalAuth, requireAuth } from '../middleware/auth';

const router = Router();
// The older community lists. New gems come in through /api/community/suggest (play.ts), where each photo is reviewed;
// the old POST /gems here put them on the site after an automatic yes and is gone (29 Dec).

// ─── GET /api/community/gems — list approved gems (public) ───────────────────
router.get('/gems', optionalAuth, async (_req: any, res: Response, next: NextFunction) => {
  try {
    const gems = await prisma.communityGem.findMany({
      where: { status: 'approved' },
      select: { id: true, name: true, category: true, location: true, description: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ gems });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/community/my-gems — user's own submissions ────────────────────
router.get('/my-gems', requireAuth, async (req: any, res: Response, next: NextFunction) => {
  try {
    const gems = await prisma.communityGem.findMany({
      where: { userId: req.userId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ gems });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/community/leaderboard ─────────────────────────────────────────
router.get('/leaderboard', async (_req: any, res: Response, next: NextFunction) => {
  try {
    const leaders = await prisma.communityGem.groupBy({
      by: ['userId'],
      where: { status: 'approved' },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    });

    const userIds = leaders.map(l => l.userId).filter(Boolean) as string[];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true },
    });

    const result = leaders.map(l => ({
      name: users.find(u => u.id === l.userId)?.name ?? 'Anonymous',
      gemCount: l._count.id,
    }));

    res.json({ leaderboard: result });
  } catch (err) {
    next(err);
  }
});

export default router;
