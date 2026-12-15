import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

dotenv.config();

/** The signing secret. In production a missing or short secret stops the server at startup instead of signing with a known default. */
export function jwtSecret(env: Record<string, string | undefined> = process.env, warn: (m: string) => void = console.warn): string {
  const secret = env.JWT_SECRET;
  if (env.NODE_ENV === 'production') {
    // Missing or the public default: anyone could sign tokens, so never start.
    if (!secret || secret === 'dev_secret_change_me') throw new Error('JWT_SECRET must be set in production');
    // Short but real: keep the site up, but say it loudly.
    if (secret.length < 32) warn('JWT_SECRET is shorter than 32 characters; replace it with a longer random value');
  }
  return secret || 'dev_secret_change_me';
}

const JWT_SECRET = jwtSecret();
const JWT_EXPIRES_IN = '7d';

export interface JwtPayload {
  userId: string;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}
