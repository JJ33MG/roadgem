// The example on the homepage: Utrecht to Annecy by campervan in three days, as RoamGem planned it (costs planned again on
// 31 Dec 2026 with the measured toll kilometres; the server's /pricing carries the same saving, seo/ssrBody.ts).
// Numbers only; the words are in the translations (home2.*).
export const DEMO = {
  km: 970,
  total: 336,
  gems: 15,
  tollFreeSaves: 95,
  tollFreeHours: 2,
  costs: [
    { key: 'diesel', eur: 183, colour: 'var(--home-gold)' },
    { key: 'tolls', eur: 83, colour: 'var(--home-mint)' },
    { key: 'nights', eur: 70, colour: 'var(--home-cream)' },
  ],
  days: [
    { from: 'Utrecht', to: 'Reims', km: 402, h: 4, m: '42', eur: 112, photo: 'verzy' },
    { from: 'Reims', to: 'Annecy', km: 568, h: 5, m: '36', eur: 224, photo: 'chateau-chalon' },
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
