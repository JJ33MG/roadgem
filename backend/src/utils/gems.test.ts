import { describe, expect, it } from 'vitest';
import { FREE_GEMS, gemsFor, gemsView, lockedTeasers } from './gems';

const gems = Array.from({ length: 7 }, (_, i) => ({ name: `Gem ${i}` }));

describe('gemsFor', () => {
  it('gives the free plan three gems spread over the route (start, middle, end) and counts the rest as locked', () => {
    expect(FREE_GEMS).toBe(3);
    expect(gemsFor(gems, false)).toEqual({ hiddenGems: [gems[0], gems[3], gems[6]], lockedGems: 4 });
  });

  it('gives Plus every gem', () => {
    expect(gemsFor(gems, true)).toEqual({ hiddenGems: gems, lockedGems: 0 });
  });
});

describe('gemsFor with gems a traveller added from the community', () => {
  it('keeps an added gem visible on the free plan, next to the best gem of its day', () => {
    const day = [{ name: 'Best', day: 1 }, { name: 'Second', day: 1 }, { name: 'Added', day: 1, added: true }];
    expect(gemsFor(day, false)).toEqual({ hiddenGems: [day[0], day[2]], lockedGems: 1 });
  });
});

describe('lockedTeasers (31 Dec: the paywall showed only a number)', () => {
  const full = (i: number, day: number, category: string, rating?: number) => ({
    name: `Secret ${i}`, description: `Rated 4.9 by 647 people at Secret ${i}`, address: `Hidden street ${i}`, latitude: 45.1234 + i, longitude: 15.9876 + i, placeId: `ChIJ${i}`,
    photoUrl: `/api/photos/commons/Secret${i}.jpg`, photoAttribution: { author: 'x', pageUrl: `https://commons.wikimedia.org/Secret${i}` }, mapsUrl: `https://maps/Secret${i}`, reviews: 647, audience: ['family'], category, rating, day,
  });
  const trip = [full(1, 1, 'historic', 4.9), full(2, 1, 'nature', 4.35), full(3, 1, 'viewpoint', 4.8), full(4, 2, 'hike', 4.7), full(5, 2, 'Castle of Secret 5')];

  it('says the kind, day and rating of each locked gem, and nothing else', () => {
    expect(lockedTeasers(trip, false)).toEqual([
      { category: 'viewpoint', day: 1, rating: 4.8 }, { category: 'nature', day: 1, rating: 4.4 }, { category: 'other', day: 2 },
    ]);
    const text = JSON.stringify(lockedTeasers(trip, false));
    for (const leak of ['Secret', 'ChIJ', '45.', '15.', 'http', '/api', '647', 'street', 'photo', 'family']) expect(text).not.toContain(leak);
  });
  it('has exactly as many as are locked, also for older trips without days, and none with Plus or a pass', () => {
    expect(lockedTeasers(trip, false)).toHaveLength(gemsFor(trip, false).lockedGems);
    expect(lockedTeasers(gems, false)).toEqual(Array.from({ length: 4 }, () => ({ category: 'other' })));
    expect(lockedTeasers(trip, true)).toEqual([]);
    expect(gemsView(trip, true)).toEqual({ hiddenGems: trip, lockedGems: 0, lockedTeasers: [] });
  });
});
