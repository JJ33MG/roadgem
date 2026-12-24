// Planner health (24 Dec): the Anthropic credit ran out on 23 Dec and the planner failed for ~13 hours unnoticed.
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { cameFromPaid, classifyPlannerError, costMicroUsd, plannerBlock, plannerBlockOf, recordClaudeCall, recordPlannerOutcome } from './plannerHealth';

// The exact error the SDK threw on 23 Dec (APIError: status 400, error body).
const creditError = Object.assign(
  new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}}'),
  { status: 400, headers: {}, error: { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' } } },
);

describe('classifyPlannerError', () => {
  it('calls the 23 Dec 400 "credit balance is too low" credit_exhausted', () => {
    expect(classifyPlannerError(creditError)).toBe('credit_exhausted');
  });
  it('calls a 402 or a billing_error credit_exhausted, also as permission error', () => {
    expect(classifyPlannerError({ status: 402, message: 'Payment required' })).toBe('credit_exhausted');
    expect(classifyPlannerError({ status: 403, error: { type: 'error', error: { type: 'billing_error', message: 'x' } } })).toBe('credit_exhausted');
    expect(classifyPlannerError({ status: 403, message: '403 permission_error: billing is not set up for this organization' })).toBe('credit_exhausted');
  });
  it('tells the other failures apart', () => {
    expect(classifyPlannerError({ status: 401, message: 'invalid x-api-key' })).toBe('auth');
    expect(classifyPlannerError({ status: 429, message: 'rate limited' })).toBe('rate_limited');
    expect(classifyPlannerError({ status: 529, error: { error: { type: 'overloaded_error' } } })).toBe('overloaded');
    expect(classifyPlannerError(Object.assign(new Error('Request timed out.'), { name: 'APIConnectionTimeoutError' }))).toBe('timeout');
    expect(classifyPlannerError(new Error('Failed to parse'))).toBe('other');
    expect(classifyPlannerError(null)).toBe('other');
  });
});

describe('cameFromPaid', () => {
  it('is true for utm_medium=paid (the Meta ads) on the first or latest touch', () => {
    expect(cameFromPaid({ first: { source: 'facebook', medium: 'paid' }, last: { source: 'facebook', medium: 'paid' } })).toBe(true);
    expect(cameFromPaid({ first: { source: 'youtube', medium: 'shorts' }, last: { source: 'instagram', medium: 'cpc' } })).toBe(true);
    expect(cameFromPaid({ first: { source: 'google', medium: 'organic' }, last: { source: 'google' } })).toBe(false);
    expect(cameFromPaid(null)).toBe(false);
  });
});

describe('costMicroUsd', () => {
  it('prices Sonnet at $3 / $15 per million tokens', () => {
    expect(costMicroUsd('claude-sonnet-4-6', { input_tokens: 1000, output_tokens: 2000 })).toBe(33_000);
    expect(costMicroUsd('claude-haiku-4-5', { input_tokens: 1000, output_tokens: 0 })).toBe(1000);
    expect(costMicroUsd('x', null)).toBe(0);
  });
});

describe('plannerBlockOf', () => {
  const now = new Date('2026-12-24T04:00:00Z');
  const at = (min: number) => new Date(now.getTime() - min * 60_000);
  it('shows the 23 Dec incident: credit out since 23:00, failures counted, paid ones apart', () => {
    const b = plannerBlockOf({
      now,
      rows: [
        { ok: true, reason: null, paid: false, createdAt: at(400) },
        { ok: false, reason: 'credit_exhausted', paid: true, createdAt: at(20) },
        { ok: false, reason: 'credit_exhausted', paid: false, createdAt: at(10) },
        { ok: false, reason: 'credit_exhausted', paid: true, createdAt: at(5) },
        { ok: false, reason: 'credit_exhausted', paid: true, createdAt: at(60) },
      ],
      lastTripOk: at(400),
      lastTripFail: { at: at(5), reason: 'credit_exhausted' },
      lastCallOk: at(310),
      firstCreditFailAfterOk: at(300),
      usageDays: [{ day: '2026-12-23', calls: 40, costMicroUsd: 1_500_000 }, { day: '2026-12-24', calls: 0, costMicroUsd: 0 }],
    });
    expect(b).toMatchObject({ failed24h: 4, failedPaid24h: 3, failedCredit30m: 3, ok24h: 1, creditExhausted: true, creditExhaustedSince: at(300).toISOString(), failReason: 'credit_exhausted' });
    expect(b.usage.last7dUsd).toBe(1.5);
  });
  it('is healthy again after a successful call later than the credit failure', () => {
    const b = plannerBlockOf({ now, rows: [], lastTripOk: at(1), lastTripFail: { at: at(30), reason: 'credit_exhausted' }, lastCallOk: at(1), firstCreditFailAfterOk: null, usageDays: [] });
    expect(b.creditExhausted).toBe(false);
    expect(b.creditExhaustedSince).toBeNull();
  });
});

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('planner health in the database', () => {
  const db = url ? new PrismaClient({ datasources: { db: { url } } }) : (undefined as unknown as PrismaClient);
  beforeEach(async () => {
    await db.plannerEvent.deleteMany();
    await db.claudeUsageDay.deleteMany();
  });
  afterAll(async () => db?.$disconnect());

  it('records outcomes and calls and derives the block; a success ends the credit incident', async () => {
    const now = new Date();
    await recordPlannerOutcome(db, { ok: true });
    await recordClaudeCall(db, { ok: true, model: 'claude-sonnet-4-6', usage: { input_tokens: 1000, output_tokens: 1000 } }, new Date(now.getTime() - 120_000));
    await new Promise((r) => setTimeout(r, 5));
    await recordClaudeCall(db, { ok: false, reason: 'credit_exhausted' });
    await recordPlannerOutcome(db, { ok: false, reason: 'credit_exhausted', paid: true });
    await recordPlannerOutcome(db, { ok: false, reason: 'credit_exhausted', internal: true });
    let b = await plannerBlock(db, new Date());
    expect(b).toMatchObject({ failed24h: 1, failedPaid24h: 1, failedCredit30m: 1, ok24h: 1, creditExhausted: true, failReason: 'credit_exhausted' });
    expect(b.usage.calls7d).toBe(1);
    expect(b.usage.todayUsd).toBe(0.02);
    await new Promise((r) => setTimeout(r, 5));
    await recordClaudeCall(db, { ok: true, model: 'claude-sonnet-4-6', usage: { input_tokens: 10, output_tokens: 10 } });
    b = await plannerBlock(db, new Date());
    expect(b.creditExhausted).toBe(false);
  });
});
