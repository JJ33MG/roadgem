// Public data for the ready-made road trips and the cost pages (no account needed).
import { Router } from 'express';
import { COST_ROUTES, ROAD_TRIPS, costRouteView, findCostRoute, findRoadTrip, roadTripView } from '../seo/roadTrips';

const router = Router();

router.get('/road-trips', (_req, res) => {
  res.json({ trips: ROAD_TRIPS.map((t) => { const v = roadTripView(t); return { slug: v.slug, title: v.title, tagline: v.tagline, days: v.days, vehicle: v.vehicle, season: v.season, km: v.costs.km, total: v.costs.total, wholeTrip: v.wholeTrip }; }) });
});
router.get('/road-trips/:slug', (req, res) => {
  const t = findRoadTrip(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Not found' });
  res.json(roadTripView(t));
});
router.get('/road-costs', (_req, res) => {
  res.json({ routes: COST_ROUTES.map((r) => { const v = costRouteView(r); return { slug: v.slug, from: v.from, to: v.to, km: v.km, car: v.byVehicle.car.total }; }) });
});
router.get('/road-costs/:slug', (req, res) => {
  const r = findCostRoute(req.params.slug);
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json(costRouteView(r));
});

export default router;
