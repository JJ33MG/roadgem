import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

dotenv.config();

/** The signing secret. In production a missing or short secret stops the server at startup instead of signing with a known default. */
export function jwtSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.JWT_SECRET;
  if (env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production');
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
