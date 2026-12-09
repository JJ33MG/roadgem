import { createHash, randomBytes } from 'crypto';

export type SignupCheck =
  | { ok: true; email: string; password: string; name: string }
  | { ok: false; code: 'bad_email' | 'short_password' | 'bad_name' };

export const normEmail = (email: string) => email.trim().toLowerCase();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The sign-up form, checked on the server too (the browser check is easy to skip). */
export function checkSignup(body: Record<string, unknown>): SignupCheck {
  const { email, password, name } = body;
  if (typeof email !== 'string' || email.length > 254 || !EMAIL.test(email.trim())) return { ok: false, code: 'bad_email' };
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) return { ok: false, code: 'short_password' };
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n || n.length > 80) return { ok: false, code: 'bad_name' };
  return { ok: true, email: normEmail(email), password, name: n };
}

/** A password-reset token: the token goes in the email, only its hash is stored. */
export function makeResetToken() {
  const token = randomBytes(32).toString('hex');
  return { token, hash: hashResetToken(token) };
}

export const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex');

export const resetLink = (site: string, token: string) => `${site.replace(/\/+$/, '')}/reset-password?token=${token}`;
