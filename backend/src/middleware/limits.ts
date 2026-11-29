// Limits on routes that cost money per request (Claude, Google): one visitor, or a script, cannot
// run up the bill. Counted in memory per instance; a restart resets them, which is fine for a guard.
import type { NextFunction, Response } from 'express';
import type { AuthRequest } from './auth';
import { rateLimiter } from '../routes/track';

const HOUR = 60 * 60_000;

/** At most `max` requests per `windowMs` per visitor (signed-in user, else IP address). */
export function limit(name: string, max: number, windowMs: number, message = 'Too many requests. Please wait a moment and try again.') {
  const allow = rateLimiter(max, windowMs);
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const who = req.userId ? `u:${req.userId}` : `ip:${req.ip ?? 'unknown'}`;
    if (allow(`${name}:${who}`)) return next();
    res.status(429).json({ error: message, code: 'RATE_LIMITED' });
  };
}

/** Planning a trip (about €0.30–0.70 each): 3 an hour without an account, 20 a day with one. */
export function generateLimit() {
  const anonymous = limit('gen-anon', 3, HOUR, 'You planned 3 trips this hour. Make a free account to plan more, or try again later.');
  const member = limit('gen-user', 20, 24 * HOUR, 'You planned 20 trips today. Try again tomorrow.');
  return (req: AuthRequest, res: Response, next: NextFunction) => (req.userId ? member : anonymous)(req, res, next);
}

/**
 * Site-wide cap on planned trips per day (UTC), counted in the database so restarts and several instances agree.
 * At €0.30–0.70 a trip, the default 150 keeps the worst day near €100. Set TRIPS_PER_DAY_MAX to change it.
 */
export function dailyTripCap(db: { trip: { count: (a: { where: { createdAt: { gte: Date } } }) => Promise<number> } }, max = Number(process.env.TRIPS_PER_DAY_MAX) || 150) {
  let warned = '';
  return async (_req: AuthRequest, res: Response, next: NextFunction) => {
    const now = new Date();
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    try {
      if ((await db.trip.count({ where: { createdAt: { gte: day } } })) < max) return next();
    } catch {
      return next(); // never block planning because the count failed
    }
    if (warned !== day.toISOString()) {
      warned = day.toISOString();
      console.error(`[limits] daily trip cap of ${max} reached`);
    }
    res.status(503).json({ error: 'RoamGem is very busy today. Please try again tomorrow.', code: 'DAILY_CAP' });
  };
}
