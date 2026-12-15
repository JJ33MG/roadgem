import { describe, expect, it } from 'vitest';
import { jwtSecret } from './jwt';

describe('the JWT secret (launch review, 15 Dec)', () => {
  it('refuses to start in production without a real secret of at least 32 characters', () => {
    expect(() => jwtSecret({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(() => jwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'dev_secret_change_me' })).toThrow(/JWT_SECRET/);
    // A short but real secret must not take the live site down at deploy: it starts, with a loud warning.
    const warned: string[] = [];
    expect(jwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'short' }, (m) => warned.push(m))).toBe('short');
    expect(warned.join(' ')).toMatch(/32/);
    expect(jwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) })).toBe('x'.repeat(32));
  });

  it('keeps the development fallback outside production (tests and local runs)', () => {
    expect(jwtSecret({})).toBe('dev_secret_change_me');
    expect(jwtSecret({ NODE_ENV: 'test', JWT_SECRET: 'abc' })).toBe('abc');
  });
});
