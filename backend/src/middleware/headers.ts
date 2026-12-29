import type { NextFunction, Request, Response } from 'express';

/** How long a browser may keep a site file: build files have a hash in their name, so they never change (QA 9 Dec). */
export function cacheFor(urlPath: string): string {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (/^\/(sw\.js|workbox-[^/]*\.js|manifest\.webmanifest|registerSW\.js)$/.test(urlPath)) return 'no-cache';
  return 'public, max-age=3600';
}

/** Basic security headers for every answer. No full CSP: Stripe, maps and the pixel load from many hosts. */
export const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=15552000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "frame-ancestors 'self'",
};

export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  next();
}

/** Which sites may read the API from a browser. Another site gets a 403: a refusal is no server error (29 Dec). */
export const corsOrigin = (allowed: string[]) => (origin: string | undefined, cb: (err: Error | null, ok?: boolean) => void) => {
  if (!origin || allowed.includes(origin)) return cb(null, true);
  cb(Object.assign(new Error('Origin not allowed'), { status: 403, expose: true }));
};
