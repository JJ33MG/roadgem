import { afterEach, describe, expect, it } from 'vitest';
import { dropEmbeddedTrip, embeddedTrip } from './embeddedTrip';

const put = (text: string) => { document.body.innerHTML = `<script type="application/json" id="trip-data">${text}</script>`; };

describe('the trip the server wrote into the page (26 Dec)', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  it('is used for its own page only, and once', () => {
    put('{"tripId":"t1","days":3}');
    expect(embeddedTrip('t2')).toBeNull();
    expect(embeddedTrip(undefined)).toBeNull();
    expect(embeddedTrip('t1')).toMatchObject({ days: 3 });
    dropEmbeddedTrip();
    expect(embeddedTrip('t1')).toBeNull();
  });
  it('is ignored when it is missing or broken', () => {
    expect(embeddedTrip('t1')).toBeNull();
    put('{"tripId":');
    expect(embeddedTrip('t1')).toBeNull();
  });
});
