// Train trip test pages (/trains/<slug>, 22 Dec, Jarne: "a cheap test before deciding on a train mode"): a few
// English pages on the long train trips people search for, to see whether Google picks them up. RoamGem does not plan
// train trips; each page says so and asks the reader whether they would use it (the feedback button's endpoint).
// Every number below names its source and the day it was checked; times are "about" because timetables change twice
// a year and the sources do not agree to the minute. The research is in docs/train-demand-dec-2026.md. No place is
// invented: the gems shown come from RoamGem's own ready-made road trips (roadTrips.ts), only where a stop matches.
import { ROAD_TRIPS } from './roadTrips';

/** The day every source below was checked. */
export const TRAINS_CHECKED = '2026-12-22';
const CHECKED_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${TRAINS_CHECKED}T12:00:00Z`));

export interface TrainSource { id: string; label: string; url: string }

const SOURCES: TrainSource[] = [
  { id: 'interrail-fees', label: 'Interrail: night train reservation fees (June 2026 table)', url: 'https://www.interrail.com/en/book-reservations/reservation-fees/night-train-reservation-fees' },
  { id: 'railpassguide-interrail', label: 'Rail Pass Guide: Interrail Global Pass prices 2026 (EUR)', url: 'https://www.railpassguide.com/en/passes/interrail-global' },
  { id: 'eurorailtimes-interrail', label: 'Euro Rail Times: Interrail 2026, which pass and reservations', url: 'https://eurorailtimes.com/blog/interrail-guide-2026/' },
  { id: 'hostelworld-2027', label: 'Hostelworld: Interrail 2027 prices not yet published (December 2026)', url: 'https://www.hostelworld.com/blog/europe-by-rail-packages-or-an-interrail-pass/' },
  { id: 'wiki-nightjet', label: 'Wikipedia: Nightjet, route list', url: 'https://en.wikipedia.org/wiki/Nightjet' },
  { id: 'wiki-es', label: 'Wikipedia: European Sleeper', url: 'https://en.wikipedia.org/wiki/European_Sleeper' },
  { id: 'nachtzug-ams-vie', label: 'nachtzug.net: night train Amsterdam to Vienna', url: 'https://nachtzug.net/en/night-train/amsterdam-vienna/' },
  { id: 'alpsbyrail-nightjet', label: 'Alps by Rail: Vienna to Amsterdam Nightjet 2026 (timetable change of December 2026)', url: 'https://alpsbyrail.com/vienna-to-amsterdam-nightjet-guide/' },
  { id: 'ns-vienna', label: 'NS International: night train to Vienna, prices', url: 'https://www.nsinternational.com/en/trains/nighttrain/night-train-vienna' },
  { id: 'amsterdamtips-vienna', label: 'Amsterdam Tips: Amsterdam to Vienna by train (2026 guide)', url: 'https://www.amsterdamtips.com/travel-amsterdam-vienna' },
  { id: 'romeauthority-nj295', label: 'Rome Authority: Munich to Rome night train (timetable from 14 Dec 2026)', url: 'https://romeauthority.com/en/articles/munich-rome-night-train' },
  { id: 'nachtzug-muc-rome', label: 'nachtzug.net: night train Munich to Rome', url: 'https://nachtzug.net/en/night-train/munich-rome/' },
  { id: 'nachtzug-ams-muc', label: 'nachtzug.net: night train Munich and Amsterdam', url: 'https://nachtzug.net/en/munich-amsterdam/' },
  { id: 'trainline-ams-rome', label: 'Trainline: Amsterdam to Rome train times', url: 'https://www.thetrainline.com/en/train-times/amsterdam-to-roma' },
  { id: 'raileurope-ams-rome', label: 'Rail Europe: Amsterdam to Rome train', url: 'https://www.raileurope.com/en-us/destinations/amsterdam-rome-train' },
  { id: 'eurostar-bru-par', label: 'Eurostar: Brussels to Paris', url: 'https://www.eurostar.com/be-en/train/brussels-to-paris' },
  { id: 'beurope-tgv', label: 'B-Europe (SNCB): TGV France–Spain', url: 'https://www.b-europe.com/EN/Trains/TGV-France-Spain' },
  { id: 'sncf-par-bcn', label: 'SNCF Connect: Paris to Barcelona train', url: 'https://www.sncf-connect.com/en-en/train/route/paris/barcelona' },
  { id: 'sncf-bru-bcn', label: 'SNCF Connect: Brussels to Barcelona timetables', url: 'https://www.sncf-connect.com/en-en/train/timetables/brussels/barcelona' },
  { id: 'rome2rio-bru-bcn', label: 'Rome2rio: Brussels to Barcelona', url: 'https://www.rome2rio.com/s/Brussels/Barcelona' },
  { id: 'railpassguide-par-bcn', label: 'Rail Pass Guide: Paris to Barcelona by train (2026)', url: 'https://www.railpassguide.com/en/routes/paris-to-barcelona' },
  { id: 'es-ams-prg', label: 'European Sleeper: night train Amsterdam to Prague', url: 'https://www.europeansleeper.eu/night-train-amsterdam-prague' },
  { id: 'railero-ams-ber', label: 'Railero: Amsterdam to Berlin by train (works Hanover–Berlin)', url: 'https://www.railero.com/routes/amsterdam-berlin' },
  { id: 'eurail-ber-prg', label: 'Eurail: Berlin to Prague by train', url: 'https://www.eurail.com/en/plan-your-trip/trip-ideas/popular-routes/how-get-berlin-prague-train' },
  { id: 'trainmap-ams-prg', label: 'TrainMap: Amsterdam to Prague train route', url: 'https://trainmap.app/routes/amsterdam-to-prague' },
];
const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

/** A way to make the trip: how long, how many changes, how many nights on board or on the way. */
export interface TrainOption { title: string; time: string; changes: string; nights: string; summary: string; sources: string[] }
/** A town to sleep in on the way; `gems` are filled in from RoamGem's road trips (trainRouteView). */
export interface TrainStop { town: string; why: string; sources: string[] }
export interface TrainPrice { label: string; value: string; sources: string[] }

export interface TrainRoute {
  slug: string;
  from: string;
  to: string;
  /** The planner's names, with the country, so /plan finds the right place for the same route by car. */
  planFrom: string;
  planTo: string;
  title: string;
  description: string;
  h1: string;
  intro: string[];
  options: TrainOption[];
  stops: TrainStop[];
  tickets: TrainPrice[];
  /** Pass or tickets for this trip, in plain words. */
  passVerdict: string;
  /** The cost page of the same drive, when RoamGem has one. */
  costSlug?: string;
}

/** Interrail Global Pass, 2nd class, the 2026 prices (adult; youth 12-27 and senior 60+ are 25% and 10% off). */
export const INTERRAIL = {
  year: 2026,
  rows: [
    { label: '4 travel days within 1 month', adult: 283, youth: 212, senior: 255 },
    { label: '7 travel days within 1 month', adult: 381, youth: 286, senior: 343 },
  ],
  sources: ['railpassguide-interrail', 'eurorailtimes-interrail'],
  note: 'Second class. Night trains, TGV and Eurostar need a paid reservation on top of the pass. Interrail had not yet published its 2027 prices when we checked.',
  noteSources: ['eurorailtimes-interrail', 'hostelworld-2027'],
};

export const NIGHTJET_RESERVATION: TrainPrice = {
  label: 'Nightjet reservation with a pass (per person)',
  value: 'seat €4.90–24.90, 6-berth couchette €19.90–64.90, 4-berth couchette €29.90–94.90, depending on the date',
  sources: ['interrail-fees'],
};

export const TRAIN_ROUTES: TrainRoute[] = [
  {
    slug: 'amsterdam-to-vienna',
    from: 'Amsterdam', to: 'Vienna', planFrom: 'Amsterdam, Netherlands', planTo: 'Vienna, Austria',
    title: 'Amsterdam to Vienna by train: night train or by day',
    description: 'Amsterdam to Vienna by train: the Nightjet in about 14-16 hours or day trains in about 13, the fares, an Interrail pass compared, and where to stop.',
    h1: 'Amsterdam to Vienna by train: the night train or a day on the rails',
    intro: [
      'There are two ways to do Amsterdam to Vienna by train: the direct ÖBB Nightjet, which leaves Amsterdam in the evening and arrives in Vienna the next morning, or day trains through Germany in about 13 hours.',
      'Below are the travel times and fares as the operators and timetable sites gave them on 22 December 2026, what an Interrail pass would cost instead, and the towns on the line where you can break the trip for a night.',
    ],
    options: [
      {
        title: 'Nightjet, direct', time: 'about 14–16 hours', changes: 'none', nights: '1 night on board',
        summary: 'Evening departure from Amsterdam Centraal, morning arrival at Wien Hauptbahnhof; the times move with the timetable change of mid-December 2026, so check the date you travel.',
        sources: ['nachtzug-ams-vie', 'alpsbyrail-nightjet', 'wiki-nightjet'],
      },
      {
        title: 'Day trains through Germany', time: 'about 13 hours', changes: 'at least 1', nights: 'none, or 1 if you stop on the way',
        summary: 'A long day: leave in the morning, arrive in the evening. Many travellers split it with a night in a town on the line.',
        sources: ['amsterdamtips-vienna'],
      },
    ],
    stops: [
      { town: 'Cologne', why: 'On the Nightjet line out of Amsterdam: a night here makes the first day short.', sources: ['wiki-nightjet'] },
      { town: 'Nuremberg', why: 'On the Nightjet line about halfway: the old town is a walk from the station.', sources: ['wiki-nightjet'] },
      { town: 'Linz', why: 'The last big stop before Vienna on the line.', sources: ['wiki-nightjet'] },
    ],
    tickets: [
      { label: 'Nightjet ticket, Amsterdam to Vienna', value: 'seat from €35, couchette from €55, bed from €100 (up to €165, €230 and €1,030)', sources: ['ns-vienna'] },
      { label: 'Day trains', value: 'from about €80', sources: ['amsterdamtips-vienna'] },
      NIGHTJET_RESERVATION,
    ],
    passVerdict: 'For Amsterdam to Vienna alone, a ticket is cheaper: a couchette from about €55, against €283 for the smallest Global Pass plus a couchette reservation. The pass starts to pay off when Vienna is one stop of a longer trip with three or four more long legs.',
  },
  {
    slug: 'amsterdam-to-rome',
    from: 'Amsterdam', to: 'Rome', planFrom: 'Amsterdam, Netherlands', planTo: 'Rome, Italy',
    title: 'Amsterdam to Rome by train: two night trains via Munich',
    description: 'Amsterdam to Rome by train: two Nightjets with a day in Munich, or about 15 hours by day with 2 changes. Fares, an Interrail pass compared, nights on the way.',
    h1: 'Amsterdam to Rome by train: two nights, one day in Munich',
    intro: [
      'There is no direct train from Amsterdam to Rome. The fastest day connections take about 15 hours with two changes; the calmer way is two night trains with a free day in Munich in between.',
      'Here is how both work, with the times and fares the timetable sites and operators gave on 22 December 2026, what an Interrail pass would cost, and where to sleep on the way.',
    ],
    options: [
      {
        title: 'Two Nightjets with a day in Munich', time: 'about 2 nights and a day', changes: '1 (in Munich)', nights: '2 nights on board',
        summary: 'Evening Nightjet from Amsterdam to Munich (it continues to Innsbruck), a day in Munich, then the evening Nightjet from Munich to Rome, about 14 hours, arriving the next morning. Not every date runs: check before you plan.',
        sources: ['nachtzug-ams-muc', 'romeauthority-nj295', 'nachtzug-muc-rome', 'wiki-nightjet'],
      },
      {
        title: 'By day, the fastest connections', time: 'about 15 hours', changes: '2', nights: 'none, or 1 if you stop on the way',
        summary: 'The fastest listed day connections take about 15 hours; the average is closer to 18. Most people would split this with a night on the way.',
        sources: ['trainline-ams-rome', 'raileurope-ams-rome'],
      },
    ],
    stops: [
      { town: 'Munich', why: 'Between the two night trains: a whole day in the city, no hotel needed.', sources: ['nachtzug-ams-muc', 'romeauthority-nj295'] },
      { town: 'Florence', why: 'The Munich–Rome Nightjet stops here early in the morning: get off for a day or a night in Florence, then go on to Rome.', sources: ['wiki-nightjet', 'romeauthority-nj295'] },
      { town: 'Bologna', why: 'Also on the Munich–Rome Nightjet, before Florence.', sources: ['wiki-nightjet', 'romeauthority-nj295'] },
    ],
    tickets: [
      { label: 'Amsterdam to Rome, one-way tickets as sold by Rail Europe', value: 'from US$98.70 on its US site, varying a lot by date', sources: ['raileurope-ams-rome'] },
      NIGHTJET_RESERVATION,
    ],
    passVerdict: 'Two night trains use two travel days of a pass: the smallest Global Pass (€283) plus two reservations, a couchette from €19.90 each. Compare that with the two night-train tickets on your dates: for one trip to Rome the pass only wins when tickets are dear, and it gains as you add more long legs.',
  },
  {
    slug: 'brussels-to-barcelona',
    from: 'Brussels', to: 'Barcelona', planFrom: 'Brussels, Belgium', planTo: 'Barcelona, Spain',
    title: 'Brussels to Barcelona by train via Paris in one day',
    description: 'Brussels to Barcelona by train in about 9-10 hours: Eurostar to Paris, the direct TGV to Barcelona, the fares, a pass compared and where to stop for a night.',
    h1: 'Brussels to Barcelona by train: one day via Paris',
    intro: [
      'Brussels to Barcelona by train is a one-day trip with one change in Paris: Eurostar from Brussels-Midi to Paris Nord, across Paris to Gare de Lyon, then the direct TGV to Barcelona Sants.',
      'There is no night train on this route. Below are the times and fares the operators gave on 22 December 2026, what an Interrail pass would cost, and the towns on the TGV line where you can stop for a night.',
    ],
    options: [
      {
        title: 'Eurostar + direct TGV', time: 'about 9–10 hours', changes: '1 (and a change of station in Paris)', nights: 'none',
        summary: 'Eurostar Brussels to Paris takes about 1 hour 22 minutes; the direct TGV Paris to Barcelona about 6½–6¾ hours, usually once or twice a day. Leave room in Paris to cross from Gare du Nord to Gare de Lyon.',
        sources: ['eurostar-bru-par', 'beurope-tgv', 'sncf-par-bcn', 'rome2rio-bru-bcn', 'sncf-bru-bcn'],
      },
    ],
    stops: [
      { town: 'Paris', why: 'Where you change anyway: one night makes the station change easy and both days short.', sources: ['rome2rio-bru-bcn'] },
      { town: 'Montpellier', why: 'A stop of the TGV to Barcelona, about two-thirds of the way.', sources: ['railpassguide-par-bcn'] },
      { town: 'Perpignan', why: 'The last French stop of the TGV, close to the Spanish border.', sources: ['railpassguide-par-bcn'] },
    ],
    tickets: [
      { label: 'Eurostar Brussels to Paris', value: 'from €29 one way (limited seats)', sources: ['eurostar-bru-par'] },
    ],
    passVerdict: 'For this one day, tickets are the cheaper way: Eurostar from €29 plus a TGV ticket, against €283 for the smallest Global Pass, and Eurostar and the TGV both need a paid reservation with a pass as well.',
    costSlug: 'brussels-to-barcelona',
  },
  {
    slug: 'amsterdam-to-prague',
    from: 'Amsterdam', to: 'Prague', planFrom: 'Amsterdam, Netherlands', planTo: 'Prague, Czechia',
    title: 'Amsterdam to Prague by train: night train or via Berlin',
    description: 'Amsterdam to Prague by train: the European Sleeper three nights a week, or about 11-12.5 hours by day via Berlin. Fares, a pass compared and where to stop.',
    h1: 'Amsterdam to Prague by train: the sleeper or a day via Berlin',
    intro: [
      'Amsterdam to Prague has a direct night train, the European Sleeper, three evenings a week. By day it takes about 11 to 12½ hours with one change in Berlin.',
      'These are the times and fares the operator and timetable sites gave on 22 December 2026, what an Interrail pass would cost, and where to sleep if you split the trip.',
    ],
    options: [
      {
        title: 'European Sleeper, direct', time: 'about 13–14 hours', changes: 'none', nights: '1 night on board',
        summary: 'Monday, Wednesday and Friday evenings from Amsterdam Centraal, arriving in Prague late the next morning, via Berlin and Dresden.',
        sources: ['es-ams-prg', 'wiki-es'],
      },
      {
        title: 'By day via Berlin', time: 'about 11–12½ hours', changes: '1 (in Berlin)', nights: 'none, or 1 in Berlin',
        summary: 'Direct train Amsterdam to Berlin, then the EuroCity Berlin to Prague, about 4 hours. From 2 October 2026 to December 2027 works between Hanover and Berlin divert the Amsterdam–Berlin trains via Hamburg, to about 7 hours.',
        sources: ['trainmap-ams-prg', 'eurail-ber-prg', 'railero-ams-ber'],
      },
    ],
    stops: [
      { town: 'Berlin', why: 'Where the day trains change: a night here turns one very long day into two easy ones.', sources: ['trainmap-ams-prg', 'eurail-ber-prg'] },
      { town: 'Dresden', why: 'On the line from Berlin to Prague, the sleeper stops here too.', sources: ['wiki-es'] },
    ],
    tickets: [
      { label: 'European Sleeper, Amsterdam to Prague', value: 'from €59.99', sources: ['es-ams-prg'] },
    ],
    passVerdict: 'For Amsterdam to Prague alone, the sleeper ticket from €59.99 costs far less than a pass (from €283) plus its reservation. A pass is only worth it when Prague is one stop on a longer trip.',
    costSlug: 'amsterdam-to-prague',
  },
];

export const findTrainRoute = (slug: string) => TRAIN_ROUTES.find((r) => r.slug === slug);
export const trainPagePaths = () => ['/trains', ...TRAIN_ROUTES.map((r) => `/trains/${r.slug}`)];
export const trainSource = (id: string) => SOURCE_BY_ID.get(id);

export interface TrainGem { name: string; why: string; trip: string; tripTitle: string }

/** Gems of RoamGem's own ready-made road trips in this town (an exact stop-name match), never invented. */
export function gemsIn(town: string): TrainGem[] {
  return ROAD_TRIPS.flatMap((t) => t.stops.filter((s) => s.name === town).flatMap((s) => s.gems.map((g) => ({ name: g.name, why: g.why, trip: t.slug, tripTitle: t.title }))));
}

/** The page's own words, the same for the app and the server-written page (English only). */
export const TRAIN_TEXT = {
  all: 'All train trips',
  options: 'Ways to go',
  time: 'Travel time',
  changes: 'Changes',
  nights: 'Nights',
  stops: 'Where to stop for a night',
  gems: 'Gems in town from our road trips',
  prices: 'Tickets or an Interrail pass?',
  adult: 'Adult', youth: 'Youth (12–27)', senior: 'Senior (60+)',
  ctaTitle: 'Would you plan this trip by train with RoamGem?',
  ctaBody: 'RoamGem plans road trips today: the days, a bed every night, the costs and the gems on the way. A train version, with the trains, the nights and the sights in one plan, is something we are considering. Tell us if you would use it.',
  ctaButton: 'Yes, I would plan train trips',
  ctaEmail: 'Your e-mail, if you want to hear when it is ready (optional)',
  ctaThanks: 'Thank you! We count every answer before we decide.',
  ctaFailed: 'That did not go through. Try again in a moment.',
  plan: 'Plan the same route by car',
  costs: 'What the drive costs',
  sources: 'Sources',
};

/** The page's data: the route with its gems per stop and the sources it cites, numbered in order of first use. */
export function trainRouteView(r: TrainRoute) {
  const ids: string[] = [];
  const cite = (list: string[]) => list.map((id) => { if (!ids.includes(id)) ids.push(id); return ids.indexOf(id) + 1; });
  const options = r.options.map((o) => ({ ...o, refs: cite(o.sources) }));
  const stops = r.stops.map((s) => ({ ...s, refs: cite(s.sources), gems: gemsIn(s.town) }));
  const tickets = r.tickets.map((t) => ({ ...t, refs: cite(t.sources) }));
  const pass = { ...INTERRAIL, refs: cite(INTERRAIL.sources), noteRefs: cite(INTERRAIL.noteSources) };
  return {
    slug: r.slug, from: r.from, to: r.to, title: r.title, description: r.description, h1: r.h1, intro: r.intro,
    options, stops, tickets, pass, passVerdict: r.passVerdict,
    plan: { from: r.planFrom, to: r.planTo },
    costSlug: r.costSlug,
    checked: TRAINS_CHECKED,
    text: {
      ...TRAIN_TEXT,
      passTitle: `Interrail Global Pass, ${INTERRAIL.year} prices, 2nd class`,
      checked: `Travel times and prices as the sources gave them on ${CHECKED_DAY}. Timetables change in December and June, and fares move with demand: check the operator before you book.`,
    },
    sources: ids.map((id, i) => ({ n: i + 1, ...SOURCE_BY_ID.get(id)! })),
  };
}
export type TrainRouteView = ReturnType<typeof trainRouteView>;

export const TRAINS_OVERVIEW = {
  title: 'Europe by train: long trips from Amsterdam and Brussels',
  h1: 'Long train trips from Amsterdam and Brussels',
  description: 'Long train trips from Amsterdam and Brussels to Vienna, Rome, Barcelona and Prague: travel times, night trains, fares and an Interrail pass compared.',
  all: TRAIN_TEXT.all,
  intro: 'Night trains and day trains to four cities people often ask about, with the travel time, the fares, what an Interrail pass would cost and where to stop for a night. RoamGem plans road trips; these pages help us decide whether to plan train trips too.',
};
