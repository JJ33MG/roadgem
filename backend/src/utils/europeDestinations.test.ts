// 22 Dec (while recording a video): "Lake Como" in the planner offered only "Lake Como, NJ", and "Lake Bled" or
// "Cinque Terre" gave nothing, because the suggestions only knew towns. The best-known European lakes, coasts,
// regions and parks are suggested first, and each routes to a real town.
import { describe, expect, it } from 'vitest';
import { EUROPE_AREAS, areaLine, areaOf, matchAreas, routingStop, weatherPlace } from './europeDestinations';
import { inEurope } from '../routes/route';

describe('matchAreas: famous European areas while typing', () => {
  it('suggests the lake, region or coast by its name', () => {
    expect(matchAreas('Lake Como')[0]).toBe('Lake Como, Italy');
    expect(matchAreas('Cinque Terre')[0]).toBe('Cinque Terre, Italy');
    expect(matchAreas('Lake Bled')[0]).toBe('Lake Bled, Slovenia');
    expect(matchAreas('Dolomites')[0]).toBe('Dolomites, Italy');
    expect(matchAreas('plitvice')[0]).toBe('Plitvice Lakes, Croatia');
  });
  it('finds them from the first letters, a later word, an accent-free spelling or a local name', () => {
    expect(matchAreas('lake c')).toEqual(expect.arrayContaining(['Lake Como, Italy', 'Lake Constance, Germany']));
    expect(matchAreas('bled')).toContain('Lake Bled, Slovenia');
    expect(matchAreas('garda')).toContain('Lake Garda, Italy');
    expect(matchAreas('cote d azur')).toContain("Côte d'Azur, France");
    expect(matchAreas('Lago di Como')).toContain('Lake Como, Italy');
    expect(matchAreas('Schwarzwald')).toContain('Black Forest, Germany');
    expect(matchAreas('Dolomiti')).toContain('Dolomites, Italy');
  });
  it('gives nothing for an unrelated word or a single letter, and at most the asked number', () => {
    expect(matchAreas('Ghent')).toEqual([]);
    expect(matchAreas('l')).toEqual([]);
    expect(matchAreas('lake', 3)).toHaveLength(3);
  });
});

describe('areaOf: a chosen area routes to a real town', () => {
  it('maps the suggestion (with or without the country, or a local name) to its routing town', () => {
    expect(areaOf('Lake Como, Italy')?.town).toBe('Como');
    expect(areaOf('lake como')?.town).toBe('Como');
    expect(areaOf('Cinque Terre, Italy')?.town).toBe('La Spezia');
    expect(areaOf('Lake Bled, Slovenia')?.town).toBe('Bled');
    expect(areaOf('Dolomiten')?.town).toBe('Bolzano');
    expect(areaOf('Ghent')).toBeNull();
    expect(areaOf('Como')).toBeNull();
  });
  it('every area has a town in Europe, a unique name and the same town as its cost page where there is one', () => {
    const names = new Set<string>();
    for (const a of EUROPE_AREAS) {
      expect(inEurope({ lat: a.lat, lng: a.lng }), a.name).toBe(true);
      expect(a.town.length, a.name).toBeGreaterThan(1);
      expect(names.has(a.name), a.name).toBe(false);
      names.add(a.name);
    }
    expect(areaOf('Dolomites')?.town).toBe('Bolzano');
    expect(areaOf('Lake Como')?.town).toBe('Como');
    expect(areaOf('Black Forest')?.town).toBe('Freiburg');
  });
  it('a stop named after an area drives to its town; other stops keep their own position', () => {
    expect(routingStop({ location: 'Cinque Terre', latitude: 0, longitude: 0 })).toEqual({ lat: 44.1025, lng: 9.8241, label: 'La Spezia, Italy' });
    expect(routingStop({ location: 'Lyon', latitude: 45.76, longitude: 4.84 })).toEqual({ lat: 45.76, lng: 4.84, label: 'Lyon' });
  });
  it('weather is asked for the town, and the plan is told the area is no town', () => {
    expect(weatherPlace('Cinque Terre, Italy')).toBe('La Spezia, IT');
    expect(weatherPlace('Lyon')).toBe('Lyon');
    expect(areaLine('Lake Bled, Slovenia')).toContain('Bled');
    expect(areaLine('Lake Bled, Slovenia')).toMatch(/area, not one town/);
    expect(areaLine('Lyon')).toBe('');
  });
});
