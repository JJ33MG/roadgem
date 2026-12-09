import { describe, expect, it } from 'vitest';
import { checkSignup, normEmail, makeResetToken, hashResetToken, resetLink } from './authRules';

describe('sign-up check', () => {
  it('accepts a normal sign-up and cleans the email', () => {
    expect(checkSignup({ email: ' Ann@Example.COM ', password: 'longenough', name: ' Ann ' }))
      .toEqual({ ok: true, email: 'ann@example.com', password: 'longenough', name: 'Ann' });
  });
  it('refuses a bad email', () => {
    expect(checkSignup({ email: 'not-an-email', password: 'longenough', name: 'Ann' })).toEqual({ ok: false, code: 'bad_email' });
  });
  it('refuses a short password', () => {
    expect(checkSignup({ email: 'a@b.co', password: 'short', name: 'Ann' })).toEqual({ ok: false, code: 'short_password' });
  });
  it('refuses an empty or very long name', () => {
    expect(checkSignup({ email: 'a@b.co', password: 'longenough', name: '  ' })).toEqual({ ok: false, code: 'bad_name' });
    expect(checkSignup({ email: 'a@b.co', password: 'longenough', name: 'x'.repeat(81) })).toEqual({ ok: false, code: 'bad_name' });
  });
  it('refuses missing fields of the wrong type', () => {
    expect(checkSignup({ email: 5, password: 'longenough', name: 'Ann' })).toEqual({ ok: false, code: 'bad_email' });
  });
});

describe('email', () => {
  it('is trimmed and lower case', () => expect(normEmail(' X@Y.Z ')).toBe('x@y.z'));
});

describe('reset token', () => {
  it('stores only the hash of the token sent by email', () => {
    const { token, hash } = makeResetToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe(hashResetToken(token));
    expect(hash).not.toBe(token);
  });
  it('links to the reset page on the site', () => {
    expect(resetLink('https://roamgem.com/', 'abc')).toBe('https://roamgem.com/reset-password?token=abc');
  });
});
