import { describe, expect, it } from 'vitest';
import { toOption } from './accommodations';

const place = { placeId: 'ChIJabc', name: 'Hotel Das Weitzer', rating: 4.4, priceLevel: null, address: 'Grieskai 12, Graz', latitude: 47.07, longitude: 15.43, photoRef: null };

describe('a stay tonight', () => {
  it('has a photo even when the nearby search returned none: looked up by its place', () => {
    expect(toOption(place, 'hotel', 'Graz').imageUrl).toBe('/api/photos/place/ChIJabc');
  });
  it('uses the photo the search returned when there is one', () => {
    expect(toOption({ ...place, photoRef: 'places/ChIJabc/photos/xyz' }, 'hotel', 'Graz').imageUrl).toBe('/api/photos/image/places%2FChIJabc%2Fphotos%2Fxyz');
  });
});
