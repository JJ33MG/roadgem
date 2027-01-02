import { describe, expect, it } from 'vitest';
import { googleProblem, countGoogle, countLine, flushCounts, googleKind, takeCounts } from './googleWatch';

describe('googleProblem: why Google refused (26 Nov: photos and stays empty after a new key)', () => {
  it('names the API and Google\'s own reason, never the key', () => {
    const line = googleProblem('https://maps.googleapis.com/maps/api/place/nearbysearch/json?key=AIzaSECRET', { status: 'REQUEST_DENIED', error_message: 'This API project is not authorized to use this API.' });
    expect(line).toBe('[google] place/nearbysearch REQUEST_DENIED: This API project is not authorized to use this API.');
  });
  it('stays quiet when all is well or there are simply no results', () => {
    expect(googleProblem('https://maps.googleapis.com/maps/api/place/nearbysearch/json', { status: 'OK' })).toBeNull();
    expect(googleProblem('https://maps.googleapis.com/maps/api/place/nearbysearch/json', { status: 'ZERO_RESULTS' })).toBeNull();
    expect(googleProblem('https://example.com/x', { status: 'REQUEST_DENIED' })).toBeNull();
  });
});

import { googleFailure } from './googleWatch';

describe('googleFailure: the new services answer a refusal with an HTTP error', () => {
  it('names the service and Google\'s message', () => {
    expect(googleFailure('https://places.googleapis.com/v1/places:searchNearby', 403, { error: { status: 'PERMISSION_DENIED', message: 'Places API (New) has not been used in project 1 before or it is disabled.' } }))
      .toBe('[google] places:searchNearby 403 PERMISSION_DENIED: Places API (New) has not been used in project 1 before or it is disabled.');
    expect(googleFailure('https://example.com/x', 403, {})).toBeNull();
  });
});

describe('counting Google calls (30 Dec: a daily limit needs real numbers first)', () => {
  it('names the billed kind of a call and nothing personal', () => {
    expect(googleKind('https://places.googleapis.com/v1/places:searchNearby')).toBe('searchNearby');
    expect(googleKind('https://places.googleapis.com/v1/places:searchText')).toBe('searchText');
    expect(googleKind('https://places.googleapis.com/v1/places/ChIJabc')).toBe('placeDetails');
    expect(googleKind('https://places.googleapis.com/v1/places/ChIJabc/photos/xyz/media?key=SECRET')).toBe('placePhoto');
    expect(googleKind('https://routes.googleapis.com/directions/v2:computeRoutes')).toBe('computeRoutes');
    expect(googleKind('https://maps.googleapis.com/maps/api/staticmap?key=SECRET')).toBe('staticmap');
    expect(googleKind('https://maps.googleapis.com/maps/api/place/photo?key=SECRET')).toBe('place/photo');
    expect(googleKind('https://api.open-meteo.com/v1/forecast')).toBeNull();
    expect(googleKind(undefined)).toBeNull();
  });

  it('gives one line with the counts since the last one, then starts again at zero', () => {
    takeCounts();
    countGoogle('https://places.googleapis.com/v1/places:searchNearby');
    countGoogle('https://places.googleapis.com/v1/places:searchNearby');
    countGoogle('https://routes.googleapis.com/directions/v2:computeRoutes');
    countGoogle('https://example.org/');
    const list = takeCounts();
    expect(list).toEqual([['computeRoutes', 1], ['searchNearby', 2]]);
    expect(countLine(list)).toBe('[google-count] computeRoutes=1 searchNearby=2');
    expect(takeCounts()).toEqual([]);
  });

  it('keeps the numbers for the next time when the database does not answer', async () => {
    takeCounts();
    countGoogle('https://places.googleapis.com/v1/places:searchNearby');
    await flushCounts(async () => { throw new Error('database away'); });
    countGoogle('https://places.googleapis.com/v1/places:searchNearby');
    const stored: [string, number][] = [];
    await flushCounts(async (l) => { stored.push(...l); });
    expect(stored).toEqual([['searchNearby', 2]]);
    expect(takeCounts()).toEqual([]);
  });
});
