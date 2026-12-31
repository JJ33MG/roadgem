// 31 Dec: "Whin Park" in Inverness, a playground, stood on a trip as a nature gem.
import { expect, it } from 'vitest';
import { qualifies } from './routeGems';

const place = (name: string, types: string[], reviews = 400) => ({ placeId: name, name, rating: 4.6, reviews, address: '', lat: 57.47, lng: -4.24, types, photoRef: null });

it('a playground is no gem, by its Google type or its name', () => {
  for (const c of [place('Whin Park', ['playground', 'park']), place('Whin Park', ['playground', 'park', 'tourist_attraction']), place('Speeltuin De Bosrand', ['park']), place('Abenteuerspielplatz Nord', ['park']), place('Aire de jeux du Lac', ['park']), place('Parque infantil Central', ['park']), place('Parco giochi Rio', ['park'])])
    expect(qualifies(c), c.name).toBe(false);
});
it('a real sight that also has a playground stays', () => {
  for (const c of [place('Beacon Hill', ['national_park', 'playground', 'park']), place('Schlossgarten', ['garden', 'playground', 'park']), place('Botanic Garden', ['botanical_garden', 'playground']), place('Castle Park', ['castle', 'park', 'playground', 'tourist_attraction']), place('Vigeland Park', ['park', 'tourist_attraction', 'playground'], 9000), place('Loch Beach', ['beach', 'playground']), place('Highland Zoo', ['zoo', 'playground'])])
    expect(qualifies(c), c.name).toBe(true);
});
