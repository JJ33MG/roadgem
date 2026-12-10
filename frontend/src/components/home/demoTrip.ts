// The example on the homepage: Utrecht to Annecy by campervan in three days, as RoamGem planned it.
// Numbers only; the words are in the translations (home2.*).
export const DEMO = {
  km: 974,
  total: 326,
  gems: 15,
  tollFreeSaves: 84,
  costs: [
    { key: 'diesel', eur: 184, colour: 'var(--home-gold)' },
    { key: 'tolls', eur: 73, colour: 'var(--home-mint)' },
    { key: 'nights', eur: 70, colour: 'var(--home-cream)' },
  ],
  days: [
    { from: 'Utrecht', to: 'Reims', km: 407, h: 4, m: '42', eur: 126, photo: 'verzy' },
    { from: 'Reims', to: 'Annecy', km: 567, h: 5, m: '30', eur: 201, photo: 'chateau-chalon' },
    { to: 'Annecy', km: 0, h: 0, m: '00', eur: 0, photo: 'annecy' },
  ],
  gemCards: [
    { rating: 4.9, photo: 'gem-verzy' },
    { rating: 4.8, photo: 'gem-chateau-chalon' },
    { rating: 4.9, photo: 'gem-annecy' },
  ],
} as const;

/** Photos of the ready-made trips, by slug; a trip without one gets a plain tinted card. */
export const TRIP_PHOTOS: Record<string, string> = {
  'norway-fjords-campervan': 'trip-fjord',
  'tuscany-with-kids': 'trip-tuscany',
  'christmas-markets-cologne-strasbourg': 'trip-christmas',
};
