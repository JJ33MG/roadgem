// The Anthropic client gives up before the browser does (launch review, 15 Dec): the browser waits 90 s, so one
// call may take at most 45 s and is retried once, instead of the SDK's 10 minutes and 2 retries.
import { describe, expect, it, vi } from 'vitest';

const made = vi.hoisted(() => [] as unknown[]);
vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = {}; constructor(o: unknown) { made.push(o); } } }));

describe('Anthropic client', () => {
  it('times out after 45 s and retries at most once', async () => {
    await import('./claude');
    expect(made[0]).toMatchObject({ timeout: 45_000, maxRetries: 1 });
  });
});
