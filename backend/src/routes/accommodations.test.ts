import { describe, expect, it } from 'vitest';
import { isStay, toOption } from './accommodations';

const place = { placeId: 'ChIJabc', name: 'Hotel Das Weitzer', rating: 4.4, priceLevel: null, address: 'Grieskai 12, Graz', latitude: 47.07, longitude: 15.43, photoRef: null };

describe('a stay tonight', () => {
  it('has a photo even when the nearby search returned none: looked up by its place', () => {
    expect(toOption(place, 'hotel', 'Graz').imageUrl).toBe('/api/photos/place/ChIJabc');
  });
  it('uses the photo the search returned when there is one', () => {
    expect(toOption({ ...place, photoRef: 'places/ChIJabc/photos/xyz' }, 'hotel', 'Graz').imageUrl).toBe('/api/photos/image/places%2FChIJabc%2Fphotos%2Fxyz');
  });

  it('shows no made-up price when Google has no price level', () => {
    expect(toOption({ ...place, priceLevel: null }, 'hotel', 'Reims').pricePerNight).toBeNull();
    expect(toOption({ ...place, priceLevel: 3 }, 'hotel', 'Reims').pricePerNight).toBe(170);
  });
});

// Live check 22 Dec: "Jugend im Schwarzwaldverein" (a youth association) was shown as a campsite.
describe('isStay: only real places to sleep become stays', () => {
  const p = (name: string, types?: string[]) => ({ ...place, name, types });
  it('an association, club or Verein is no stay', () => {
    expect(isStay(p('Jugend im Schwarzwaldverein', ['campground', 'point_of_interest']))).toBe(false);
    expect(isStay(p('Jugend im Schwarzwaldverein'))).toBe(false);
    expect(isStay(p('Alpenverein Sektion Freiburg', ['association_or_organization']))).toBe(false);
    expect(isStay(p('Camping Club de Bretagne Association', ['non_profit_organization']))).toBe(false);
    expect(isStay(p('Scouts Gruppe Lahr', ['campground']))).toBe(false);
  });
  it('a place whose Google types name no kind of stay is no stay', () => {
    expect(isStay(p('Sportplatz Titisee', ['sports_complex', 'point_of_interest']))).toBe(false);
  });
  it('real campsites, hostels and hotels stay, also when run by a club', () => {
    expect(isStay(p('Camping Kirchzarten', ['campground', 'lodging']))).toBe(true);
    expect(isStay(p('Jugendherberge Freiburg', ['hostel', 'lodging']))).toBe(true);
    expect(isStay(p('Naturfreunde Zeltplatz Feldberg (Verein)', ['campground']))).toBe(true);
    expect(isStay(p('Hotel Das Weitzer', ['hotel', 'lodging']))).toBe(true);
    expect(isStay(p('Hotel Das Weitzer'))).toBe(true); // no types known: the name decides
  });
});
