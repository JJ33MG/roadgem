import { describe, expect, it } from 'vitest';
import { resetEmail } from './resetEmail';

describe('reset email', () => {
  it('has the link and is in the traveller\'s language', () => {
    const m = resetEmail('nl', 'Ann', 'https://roamgem.com/reset-password?token=abc');
    expect(m.subject).toContain('wachtwoord');
    expect(m.html).toContain('href="https://roamgem.com/reset-password?token=abc"');
    expect(m.html).toContain('Ann');
  });
  it('never puts a name in as HTML', () => {
    expect(resetEmail('en', '<b>x</b>', 'https://x/y').html).not.toContain('<b>x</b>');
  });
});
