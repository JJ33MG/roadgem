import { describe, expect, it } from 'vitest';
import { attributionFields, attributionFromMetadata, attributionMetadata, parseAttribution, readAttribution } from './attribution';

const a = {
  first: { source: 'youtube', medium: 'shorts', campaign: 'launch', content: 'alps-01', landing: '/', at: '2026-12-17T10:00:00.000Z' },
  last: { source: 'google', medium: 'organic', referrer: 'www.google.com', landing: '/road-trip/route-des-grandes-alpes' },
};

describe('parseAttribution', () => {
  it('reads the URI-encoded JSON the site sends in x-rg-src', () => {
    expect(parseAttribution(encodeURIComponent(JSON.stringify(a)))).toEqual(a);
  });

  it('accepts an object (body) and fills a missing last touch with the first', () => {
    expect(parseAttribution({ first: { source: 'direct' } })).toEqual({ first: { source: 'direct' }, last: { source: 'direct' } });
  });

  it('cleans every value: lower case, safe characters, short, landing a path without query', () => {
    const p = parseAttribution({
      first: { source: ' YouTube<script> ', medium: 'x'.repeat(200), campaign: 'Launch 2026!', referrer: 'evil.com/path?x=1', landing: '/route?email=a@b.com#x' },
    });
    expect(p!.first.source).toBe('youtube-script');
    expect(p!.first.medium!.length).toBe(64);
    expect(p!.first.campaign).toBe('launch-2026');
    expect(p!.first.referrer).toBeUndefined();
    expect(p!.first.landing).toBe('/route');
  });

  it('gives null for junk, a missing source or a broken header', () => {
    for (const bad of [undefined, null, '', '%E0%A4%A', 'not json', 42, {}, { first: {} }, { first: { source: '' } }, '[]']) expect(parseAttribution(bad)).toBeNull();
  });

  it('drops an impossible date', () => {
    expect(parseAttribution({ first: { source: 'direct', at: 'yesterday' } })!.first.at).toBeUndefined();
  });
});

describe('readAttribution', () => {
  it('prefers the header, then the body field', () => {
    const header = encodeURIComponent(JSON.stringify({ first: { source: 'reddit' } }));
    expect(readAttribution({ headers: { 'x-rg-src': header }, body: { attribution: a } })!.first.source).toBe('reddit');
    expect(readAttribution({ headers: {}, body: { attribution: a } })!.first.source).toBe('youtube');
    expect(readAttribution({ headers: {}, body: undefined })).toBeNull();
  });
});

describe('attributionFields', () => {
  it('maps to the User/Trip columns, leaving out what is unknown', () => {
    expect(attributionFields(a)).toEqual({
      firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstContent: 'alps-01', firstLanding: '/', firstSeenAt: new Date('2026-12-17T10:00:00.000Z'),
      lastSource: 'google', lastMedium: 'organic', lastReferrer: 'www.google.com', lastLanding: '/road-trip/route-des-grandes-alpes',
    });
    expect(attributionFields(null)).toEqual({});
  });
});

describe('Stripe metadata round trip', () => {
  it('puts the touches on the checkout and reads them back for the Purchase row', () => {
    const meta = attributionMetadata(a);
    expect(Object.keys(meta).every((k) => k.length <= 40)).toBe(true);
    expect(Object.values(meta).every((v) => v.length <= 500)).toBe(true);
    expect(attributionFromMetadata({ ...meta, type: 'plus' })).toEqual({
      firstSource: 'youtube', firstMedium: 'shorts', firstCampaign: 'launch', firstContent: 'alps-01', firstLanding: '/',
      lastSource: 'google', lastMedium: 'organic',
    });
    expect(attributionMetadata(null)).toEqual({});
    expect(attributionFromMetadata(null)).toEqual({});
  });
});
