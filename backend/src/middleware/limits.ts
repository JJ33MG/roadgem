// Limits on routes that cost money per request (Claude, Google): one visitor, or a script, cannot
// run up the bill. Counted in memory per instance; a restart resets them, which is fine for a guard.
import type { NextFunction, Response } from 'express';
import type { AuthRequest } from './auth';
import { rateLimiter } from '../routes/track';
import { hasPlus } from '../utils/billing';
import { alertError } from '../utils/brain';

const HOUR = 60 * 60_000;

/** The address a visitor is counted by. One IPv6 connection owns a whole /64 network, so that is one visitor (29 Dec). */
export function visitorKey(ip: string | undefined): string {
  if (!ip) return 'unknown';
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}

/** At most `max` requests per `windowMs` per visitor (signed-in user, else IP address). */
export function limit(name: string, max: number, windowMs: number, message = 'Too many requests. Please wait a moment and try again.') {
  const allow = rateLimiter(max, windowMs);
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const who = req.userId ? `u:${req.userId}` : `ip:${visitorKey(req.ip)}`;
    if (allow(`${name}:${who}`)) return next();
    res.status(429).json({ error: message, code: 'RATE_LIMITED' });
  };
}

/** A fixed-window counter whose check and count are separate: a slot is used only when `add` is called. */
function windowCounter(max: number, windowMs: number) {
  const hits = new Map<string, { start: number; count: number }>();
  const current = (key: string, now: number) => {
    const h = hits.get(key);
    return h && now - h.start <= windowMs ? h : null;
  };
  return {
    full: (key: string, now = Date.now()) => (current(key, now)?.count ?? 0) >= max,
    add: (key: string, now = Date.now()) => {
      const h = current(key, now);
      if (h) h.count += 1;
      else {
        if (hits.size > 10_000) hits.clear();
        hits.set(key, { start: now, count: 1 });
      }
    },
  };
}

/**
 * Planning a trip (about €0.30–0.70 each): 6 an hour without an account, 20 a day with one. Only trips that were
 * planned count (a validation error, a 502 or a timeout keeps the slot); every request, planned or not, counts
 * towards 20 attempts an hour per address, so parallel or repeated requests from a script are still stopped.
 */
export function generateLimit() {
  const attempts = rateLimiter(20, HOUR);
  const anonymous = windowCounter(6, HOUR);
  const member = windowCounter(20, 24 * HOUR);
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!attempts(`gen-try:ip:${visitorKey(req.ip)}`)) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.', code: 'RATE_LIMITED' });
    }
    const [counter, key, message] = req.userId
      ? [member, `u:${req.userId}`, 'You planned 20 trips today. Try again tomorrow.']
      : [anonymous, `ip:${visitorKey(req.ip)}`, 'You planned 6 trips this hour. Make a free account to plan more, or try again later.'];
    if (counter.full(key)) return res.status(429).json({ error: message, code: 'RATE_LIMITED' });
    // Counted once the trip is planned and sent (the handler answers after the trip is stored).
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) counter.add(key);
    });
    next();
  };
}

type CapDb = {
  trip: { count: (a: { where: { createdAt: { gte: Date }; fromTemplate: null } }) => Promise<number> };
  user: { findUnique: (a: { where: { id: string } }) => Promise<Parameters<typeof hasPlus>[0]> };
};

/**
 * Site-wide cap on trips the AI planned per day (UTC), counted in the database so restarts and several instances
 * agree. Copies ("Copy this trip") and template clones carry `fromTemplate` and cost nothing, so they do not count;
 * Plus members pay for their trips and are never stopped. At €0.30–0.70 a trip, the default 150 keeps the worst day
 * near €100. Set TRIPS_PER_DAY_MAX to change it. The Brain hears once a day when 80% is reached, and when it is full.
 */
export function dailyTripCap(db: CapDb, max = Number(process.env.TRIPS_PER_DAY_MAX) || 150, alert: (message: string) => void = alertError) {
  let warned = '';
  let full = '';
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const now = new Date();
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
    let count: number;
    try {
      if (req.userId && hasPlus(await db.user.findUnique({ where: { id: req.userId } }))) return next();
      count = await db.trip.count({ where: { createdAt: { gte: new Date(day) }, fromTemplate: null } });
    } catch {
      return next(); // never block planning because the count failed
    }
    if (count >= max * 0.8 && warned !== day) {
      warned = day;
      alert(`Daily trip cap at 80%: ${count} of ${max} AI trips planned today (TRIPS_PER_DAY_MAX).`);
    }
    if (count < max) return next();
    if (full !== day) {
      full = day;
      console.error(`[limits] daily trip cap of ${max} reached`);
      alert(`Trip cap reached: ${max} AI trips planned today; planning is closed until tomorrow (UTC).`);
    }
    res.status(503).json({ error: 'RoamGem is very busy today. Please try again tomorrow.', code: 'DAILY_CAP' });
  };
}
