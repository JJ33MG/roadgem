import { describe, expect, it, vi } from 'vitest';
import { buildCapiEvent, capiConfig, hashForMeta, metaContextFromMetadata, metaEventId, purchaseCapiInput, readMetaContext, sendCapiEvent, withMetaCheckout } from './metaCapi';

const ENV = { META_PIXEL_ID: '123456789012345', META_CAPI_TOKEN: 'EAAsecret-token' } as NodeJS.ProcessEnv;
const YES = { headers: { 'x-rg-consent': '1', 'x-rg-fb': 'fb.1.1700000000000.123456789|fb.1.1700000000000.AbC_dEf', 'user-agent': 'Mozilla/5.0 test', referer: 'https://roamgem.com/plan?code=secret' }, ip: '203.0.113.9' };

describe('Meta Conversions API', () => {
  it('is off without both the pixel id and the token', () => {
    expect(capiConfig({} as NodeJS.ProcessEnv)).toBeNull();
    expect(capiConfig({ META_PIXEL_ID: '123456789012345' } as NodeJS.ProcessEnv)).toBeNull();
    expect(capiConfig({ META_CAPI_TOKEN: 'x' } as NodeJS.ProcessEnv)).toBeNull();
    expect(capiConfig({ META_PIXEL_ID: 'not-a-number', META_CAPI_TOKEN: 'x' } as NodeJS.ProcessEnv)).toBeNull();
    expect(capiConfig(ENV)).toEqual({ pixelId: '123456789012345', token: 'EAAsecret-token' });
  });

  it('reads nothing from a visitor without a marketing yes', () => {
    expect(readMetaContext({ headers: { 'x-rg-fb': 'fb.1.1700000000000.1|', 'user-agent': 'x' }, ip: '1.2.3.4' })).toEqual({ consent: false });
    expect(readMetaContext({ headers: { 'x-rg-consent': '0' } })).toEqual({ consent: false });
  });

  it('with a yes: fbp, fbc, IP, user agent and the page without its query', () => {
    expect(readMetaContext(YES)).toEqual({ consent: true, fbp: 'fb.1.1700000000000.123456789', fbc: 'fb.1.1700000000000.AbC_dEf', ip: '203.0.113.9', ua: 'Mozilla/5.0 test', url: 'https://roamgem.com/plan' });
    // Rubbish in the cookie header is dropped.
    expect(readMetaContext({ headers: { 'x-rg-consent': '1', 'x-rg-fb': '<script>|x' } })).toEqual({ consent: true });
  });

  it('hashes the e-mail and the user id as Meta asks, and sends no event without consent', () => {
    expect(hashForMeta('  Jane@Example.COM ')).toBe(hashForMeta('jane@example.com'));
    expect(hashForMeta('jane@example.com')).toMatch(/^[0-9a-f]{64}$/);
    const e = buildCapiEvent({ name: 'Lead', eventId: metaEventId.lead('t1'), ctx: readMetaContext(YES), email: 'Jane@Example.com', userId: 'u1', at: new Date('2026-12-22T10:00:00Z') })!;
    expect(e).toMatchObject({ event_name: 'Lead', event_id: 'lead-t1', event_time: 1797933600, action_source: 'website', event_source_url: 'https://roamgem.com/plan' });
    const u = e.user_data as Record<string, unknown>;
    expect(u.em).toEqual([hashForMeta('jane@example.com')]);
    expect(u.external_id).toEqual([hashForMeta('u1')]);
    expect(u).toMatchObject({ fbp: 'fb.1.1700000000000.123456789', client_ip_address: '203.0.113.9', client_user_agent: 'Mozilla/5.0 test' });
    expect(JSON.stringify(e)).not.toContain('Jane@');
    expect(e.custom_data).toBeUndefined();
    expect(buildCapiEvent({ name: 'Lead', eventId: 'lead-t1', ctx: { consent: false } })).toBeNull();
  });

  it('a paid checkout gives a Purchase with value and currency and the shared event id; unpaid or no yes gives none', () => {
    const meta = { type: 'trip_pass', tripId: 't1', userId: 'u1', ...withMetaCheckout({ metadata: {} as Record<string, string> }, readMetaContext(YES)).metadata };
    const ev = (o: Record<string, unknown>, type = 'checkout.session.completed') => ({ type, data: { object: { id: 'cs_test_1', payment_status: 'paid', amount_total: 499, currency: 'eur', metadata: meta, customer_details: { email: 'a@b.cz' }, ...o } } });
    const p = purchaseCapiInput(ev({}))!;
    expect(p).toMatchObject({ name: 'Purchase', eventId: 'purchase-cs_test_1', value: 4.99, currency: 'eur', email: 'a@b.cz', userId: 'u1' });
    expect(buildCapiEvent(p)!.custom_data).toEqual({ value: 4.99, currency: 'EUR' });
    expect(purchaseCapiInput(ev({ payment_status: 'unpaid' }))).toBeNull();
    expect(purchaseCapiInput(ev({ metadata: { type: 'trip_pass' } }))).toBeNull();
    expect(purchaseCapiInput(ev({}, 'invoice.payment_succeeded'))).toBeNull();
    expect(purchaseCapiInput(ev({}, 'checkout.session.async_payment_succeeded'))).not.toBeNull();
  });

  it('a checkout keeps nothing extra without a yes, and always gets the session id in its success URL', () => {
    const plain = withMetaCheckout({ metadata: { type: 'trip_pass' }, success_url: 'https://roamgem.com/trips/t1?pass=ok' }, { consent: false });
    expect(plain.metadata).toEqual({ type: 'trip_pass' });
    expect(plain.success_url).toBe('https://roamgem.com/trips/t1?pass=ok&cs={CHECKOUT_SESSION_ID}');
    const book = withMetaCheckout({ metadata: {}, success_url: 'https://roamgem.com/trips/t1?book=ok#kids-book' }, readMetaContext(YES));
    expect(book.success_url).toBe('https://roamgem.com/trips/t1?book=ok&cs={CHECKOUT_SESSION_ID}#kids-book');
    expect(book.metadata).toMatchObject({ metaConsent: '1', metaFbp: 'fb.1.1700000000000.123456789', metaUa: 'Mozilla/5.0 test' });
    for (const v of Object.values(book.metadata!)) expect(String(v).length).toBeLessThanOrEqual(500);
    expect(metaContextFromMetadata(book.metadata as Record<string, string>)).toEqual(readMetaContext(YES));
    expect(withMetaCheckout({ success_url: 'https://x.test/gift/RG?paid=1' }, { consent: false }).success_url).toBe('https://x.test/gift/RG?paid=1&cs={CHECKOUT_SESSION_ID}');
  });

  it('sends to the pixel with the token in the body, and is a no-op without config or consent; never logs the token', async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 400 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const input = { name: 'CompleteRegistration' as const, eventId: 'reg-u1', ctx: readMetaContext(YES), email: 'a@b.cz' };
    expect(await sendCapiEvent(input, { env: {} as NodeJS.ProcessEnv, fetchFn })).toBe(false);
    expect(await sendCapiEvent({ ...input, ctx: { consent: false } }, { env: ENV, fetchFn })).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(await sendCapiEvent(input, { env: ENV, fetchFn })).toBe(false);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toMatch(/^https:\/\/graph\.facebook\.com\/v\d+\.0\/123456789012345\/events$/);
    const body = JSON.parse(init.body);
    expect(body.access_token).toBe('EAAsecret-token');
    expect(body.data[0]).toMatchObject({ event_name: 'CompleteRegistration', event_id: 'reg-u1' });
    for (const c of warn.mock.calls) expect(String(c.join(' '))).not.toContain('EAAsecret');
    fetchFn.mockRejectedValueOnce(new Error('network EAAsecret-token'));
    expect(await sendCapiEvent(input, { env: ENV, fetchFn })).toBe(false);
    for (const c of warn.mock.calls) expect(String(c.join(' '))).not.toContain('EAAsecret');
    warn.mockRestore();
  });
});
