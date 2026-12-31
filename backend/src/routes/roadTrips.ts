// Public data for the ready-made road trips and the cost pages (no account needed).
import { Router, type Response } from 'express';
import { COST_ROUTES, ROAD_TRIPS, costRouteView, findCostRoute, findRoadTrip, roadTripView } from '../seo/roadTrips';
import { langOf } from '../i18n/lang';
import {
  COST_COUNTRIES, VEHICLE_SLUGS, costRouteText, countryName, countryText, inCountry, countryView, findCostCountry, isCostLang, placeName, planName, vehicleFromSlug,
} from '../seo/costPages';
import { tripCostLinks } from '../seo/tripCostLinks';
import { calcView, parseCalc } from '../seo/calculator';
import { TABLES } from '../costs/tables';
import { TRAINS_OVERVIEW, TRAIN_ROUTES, findTrainRoute, trainRouteView } from '../seo/trainPages';

const router = Router();

// Open to search engines in robots.txt, because the pages load their content here (28 Dec); the JSON itself is no result.
router.use(['/road-trips', '/road-costs', '/train-routes'], (_req, res, next) => { res.set('X-Robots-Tag', 'noindex'); next(); });

// The trips are written in each language (QA 9 Dec, S13): the app's x-lang picks one, English when missing.
router.get('/road-trips', (req, res) => {
  res.vary('x-lang');
  res.json({ updated: TABLES.updated, trips: ROAD_TRIPS.map((t) => { const v = roadTripView(t, langOf(req.headers['x-lang'])); return { slug: v.slug, title: v.title, tagline: v.tagline, days: v.days, vehicle: v.vehicle, season: v.season, km: v.costs.km, total: v.costs.total, wholeTrip: v.wholeTrip }; }) });
});
router.get('/road-trips/:slug', (req, res) => {
  const t = findRoadTrip(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Not found' });
  res.vary('x-lang');
  const lang = langOf(req.headers['x-lang']);
  res.json({ ...roadTripView(t, lang), costLinks: tripCostLinks(t, isCostLang(lang) ? lang : 'en') });
});
// The cost pages (10 Dec: in English, Dutch and German, per vehicle, per country; French, Spanish and Italian since
// 12 Dec). Everything is computed here from the route table and the price tables: no outside API is called, so a
// crawler reading every page costs nothing.
// Browsers and the CDN may keep an answer for an hour (the prices change only when the tables do).
const cacheable = (res: Response, lang: string) => {
  res.vary('x-lang');
  res.set('Cache-Control', 'public, max-age=3600');
  return isCostLang(lang) ? lang : null;
};

router.get('/road-costs', (req, res) => {
  const lang = langOf(req.headers['x-lang']);
  const l = cacheable(res, lang) ?? 'en';
  res.json({
    routes: COST_ROUTES.map((r) => { const v = costRouteView(r); return { slug: v.slug, from: v.from, to: v.to, fromName: placeName(r.from, l), toName: placeName(r.to, l), km: v.km, car: v.byVehicle.car.total }; }),
    countries: COST_COUNTRIES.map((c) => ({ ...c, name: countryName(c.code, lang) })),
  });
});
router.get('/road-costs/country/:country', (req, res) => {
  const c = findCostCountry(req.params.country);
  if (!c) return res.status(404).json({ error: 'Not found' });
  const lang = langOf(req.headers['x-lang']);
  const l = cacheable(res, lang);
  const view = countryView(c.code, lang);
  res.json({
    ...view,
    name: countryName(c.code, lang),
    inName: l ? inCountry(c.code, l) : countryName(c.code, lang),
    routes: view.routes.map((r) => ({ ...r, fromName: placeName(r.from, l ?? 'en'), toName: placeName(r.to, l ?? 'en') })),
    text: l ? countryText(c.code, l) : null,
  });
});
// The calculator (31 Dec): a route or km per country, vehicle and consumption, straight from the tables.
router.get('/road-costs/calculator', (req, res) => {
  const l = cacheable(res, langOf(req.headers['x-lang'])) ?? 'en';
  res.json(calcView(parseCalc(req.query), l));
});
router.get('/road-costs/:slug', (req, res) => {
  const r = findCostRoute(req.params.slug);
  const vehicle = typeof req.query.vehicle === 'string' ? vehicleFromSlug(req.query.vehicle) : null;
  if (!r || (req.query.vehicle !== undefined && !vehicle)) return res.status(404).json({ error: 'Not found' });
  const lang = langOf(req.headers['x-lang']);
  const l = cacheable(res, lang);
  res.json({
    ...costRouteView(r),
    vehicle,
    fromName: placeName(r.from, l ?? 'en'),
    toName: placeName(r.to, l ?? 'en'),
    townName: r.town ? placeName(r.town, l ?? 'en') : undefined,
    // The planner gets the English names with their country, so it finds the right place.
    plan: { from: planName(r.from), to: planName(r.town ?? r.to) },
    // The countries on the way, in route order, that have a page.
    countries: r.leg.countries.flatMap((x) => COST_COUNTRIES.filter((c) => c.code === x.code)).map((c) => ({ ...c, name: countryName(c.code, lang) })),
    vehicleSlugs: VEHICLE_SLUGS,
    text: l ? costRouteText(r, vehicle, l) : null,
  });
});

// Train trip test pages (22 Dec): English only, written from the sourced table in seo/trainPages.ts.
router.get('/train-routes', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ ...TRAINS_OVERVIEW, routes: TRAIN_ROUTES.map((r) => ({ slug: r.slug, from: r.from, to: r.to, title: r.title, description: r.description, time: r.options.map((o) => o.time) })) });
});
router.get('/train-routes/:slug', (req, res) => {
  const r = findTrainRoute(req.params.slug);
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.set('Cache-Control', 'public, max-age=3600');
  res.json(trainRouteView(r));
});

export default router;
