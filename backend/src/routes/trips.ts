import { areaOf, routingStop, weatherPlace } from '../utils/europeDestinations';
import { isLang, langOf } from '../i18n/lang';
import { Router, Response, NextFunction } from 'express';
import { generateExperiences, generateTripDay, generateTripSkeleton } from '../utils/claude';
import { verifiedExperience, type ExperienceGem } from '../utils/experiences';
import { searchText } from '../utils/google';
import { editKeyMatches } from '../utils/edits';
import { cleanStop, gemsFilling, planningState } from '../utils/dayByDay';
import { logLine } from '../middleware/errors';
import { alertError } from '../utils/brain';
import { missingDays } from '../utils/dayByDay';
import { calculateRoute } from '../utils/googleMaps';
import { getWeather, weatherForTrip } from '../utils/weather';
import { findNearbyPlaces } from '../utils/places';
import { buildBookingUrl } from '../utils/affiliates';
import { isStay } from './accommodations';
import { prisma } from '../utils/prisma';
import { optionalAuth, requireAuth, AuthRequest } from '../middleware/auth';
import { dailyTripCap, generateLimit, limit, visitorKey } from '../middleware/limits';
import { gemsView } from '../utils/gems';
import { placeSavedGems } from '../community/adds';
import { decodePolyline, routeLine, type RoadLeg } from '../utils/routeGems';
import { closedRoadsOnTrip, dropClosedRoadGems, dropClosedStops, planTexts } from '../utils/seasonalRoads';
import { findDayGems, nightIndexes } from '../utils/dayGems';
import { withTolls } from '../costs/tollKm';
import { dropAbroad, routeCountries } from '../utils/borders';
import { dayProblems, dayRoad, dropForbidden, dropWrongDistances, gist, stayChains, tidyPlan } from '../utils/dayRoute';
import type { PlannedDay } from '../utils/dayByDay';
import { dayKms, googleTownNear, maxDayKm, rebalanceTrip, type LongDay } from '../utils/dayDistance';
import { commonsPhotoNear, fixGemPhoto } from '../utils/commonsPhoto';
import { costsOfPlanner, tripCostOf } from '../costs/costs';
import { hasPlus, tripUnlocked } from '../utils/billing';
import { candidatesAt, libraryDeps } from '../gems/library';
import { newEditKey } from '../utils/edits';
import { editTrip } from './tripEdits';
import { copyTrip } from './tripCopy';
import { claimTrip } from './tripClaim';
import { attributionFields, readAttribution } from '../utils/attribution';
import { isInternalRequest } from '../utils/internalTraffic';
import { capiConfig, capiInBackground, metaEventId, readMetaContext } from '../utils/metaCapi';
import { rateLimiter } from './track';
import { emailTrip, mailingOff } from '../utils/tripMail';
import { mailStatus } from '../utils/tripFollowUps';
import { funnelEvent, recordFunnel } from '../utils/funnel';
import { sendEmail } from '../utils/email';
import { fetchGoogleImage, tripMapImage } from './tripMap';
import { parseGenerateBody } from '../utils/tripRequest';
import { rulesLine } from '../utils/placeRules';
import { fixedNights } from '../utils/viaStops';
import { cameFromPaid, classifyPlannerError, recordPlannerOutcome } from '../utils/plannerHealth';

const HOTEL_PRICE_BY_LEVEL = [45, 70, 110, 170, 260];
const RESTAURANT_PRICE_LEVEL_DEFAULT = 2;

function estimateHotelPrice(priceLevel: number | null): number | null {
  if (priceLevel === null || priceLevel < 0 || priceLevel >= HOTEL_PRICE_BY_LEVEL.length) return null;
  return HOTEL_PRICE_BY_LEVEL[priceLevel];
}

function firstStopCoords(stopsJson: string): { lat: number; lng: number; location: string } | null {
  try {
    const stops = JSON.parse(stopsJson);
    const stop = Array.isArray(stops) ? stops[0] : null;
    if (!stop || typeof stop.latitude !== 'number' || typeof stop.longitude !== 'number') return null;
    return { lat: stop.latitude, lng: stop.longitude, location: stop.location || '' };
  } catch {
    return null;
  }
}

const router = Router();
// Gems come from the library; Google is asked only for stretches of road not searched yet.
const gemLibrary = libraryDeps(prisma);
const gemSource = (p: { lat: number; lng: number }) => candidatesAt(gemLibrary, p, 'trip').then((r) => r.cands);

router.post('/generate', optionalAuth, generateLimit(), dailyTripCap(prisma), async (req: AuthRequest, res: Response, next: NextFunction) => {
  // Planner health (24 Dec): every generation leaves one outcome row (no personal data), so a dead planner is seen
  // within minutes, with whether the visitor came from paid ads.
  const outcome = { paid: cameFromPaid(readAttribution(req)), internal: isInternalRequest(req) };
  try {
    const parsed = parseGenerateBody(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    const {
      startLocation, destination, startDate, endDate, budget, travelStyle, priorities, transportType, days: reqDays,
      kmPerDay, gemsPerDay, gemsEnabled, stayTypes, filters, vehicle, rental, travellers, via,
    } = parsed.value;
    // rental: the trip page shows the rental block for these dates and places (10 Dec).
    const planner = { kmPerDay, gemsPerDay, gemsEnabled, stayTypes, filters, vehicle, ...(rental ? { rental } : {}), travellers };

    let isPremium = hasPlus(null); // true only on the preview (PREVIEW_PLUS_FOR_ALL)
    let notKept = false;
    if (req.userId) {
      const user = await prisma.user.findUnique({ where: { id: req.userId } });
      isPremium = hasPlus(user);
      if (user && !isPremium) {
        // The free plan keeps one trip. Further trips are still planned (as for a visitor without an
        // account) but not kept in the account; a Trip pass or Plus keeps them (9 Dec).
        const existingTrips = await prisma.trip.count({ where: { userId: req.userId } });
        if (existingTrips >= 1) notKept = true;
      }
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const daysFromDates = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const days = reqDays ? Math.max(1, Number(reqDays)) : daysFromDates;

    // Weather needs only the destination and dates: fetched while Claude writes the plan.
    const t0 = Date.now();
    const lang = langOf(req.headers['x-lang']);
    // An area ("Cinque Terre, Italy") has no weather of its own: its town's (22 Dec).
    const weatherP = getWeather(weatherPlace(destination), startDate, endDate).catch(() => []);
    // First only the route (stops and where each night is): the trip page opens in seconds and the
    // day texts are written afterwards, one per day, in parallel (fillDays below).
    const tripData = await generateTripSkeleton(
      startLocation,
      destination,
      days,
      budget,
      travelStyle || 'balanced',
      priorities || [],
      transportType || 'own_car',
      { ...planner, startDate, endDate, via },
      lang
    );
    // A plan with fewer than 2 stops is no road trip: refused like a failed plan, never stored (the slot stays free).
    if (!Array.isArray(tripData.stops) || tripData.stops.length < 2) {
      console.error(`[generate] plan came back with ${tripData.stops?.length ?? 0} stops`);
      void recordPlannerOutcome(prisma, { ok: false, reason: 'bad_plan', ...outcome });
      return res.status(502).json({ error: 'Trip planning is not available right now. Please try again later.' });
    }

    // The page follows each day's overnight town as the plan names it.
    const editKey = newEditKey();
    const savedPlanner: typeof planner & { overnights: string[]; longDays?: LongDay[]; planning?: boolean; transportType?: string; route?: string; legs?: RoadLeg[]; hiddenGems?: string[]; alt?: { route: string; legs: RoadLeg[]; tollFree: boolean }; language?: string; closedStops?: string[] } = { ...planner, transportType: transportType || 'own_car', overnights: tripData.overnights, planning: true, language: lang };

    const tPlan = Date.now();
    // A pass the traveller asked for, closed on these dates: the road goes round it and the page says why (1 Jan).
    const open = dropClosedStops(tripData.stops, tripData.overnights ?? [], startDate, endDate);
    tripData.stops = open.stops;
    if (open.closed.length) savedPlanner.closedStops = open.closed;

    // The real road (also drawn on the trip map); its legs give the distance, so no second route call.
    // A stop named after an area (a lake, a coast, a region) drives to that area's town and is shown there (22 Dec).
    for (const st of tripData.stops as any[]) {
      if (!areaOf(String(st?.location ?? ''))) continue;
      const at = routingStop(st);
      st.latitude = at.lat;
      st.longitude = at.lng;
    }
    let roadStops = (tripData.stops || []).map((st: any) => routingStop(st));
    let road = await routeLine(roadStops).catch(() => ({ points: [], encoded: '', legs: [] as RoadLeg[] }));
    // The daily distance, checked on the real road (live check 22 Dec: day 1 Amsterdam → Freiburg 687 km at 350 km a
    // day): a night moves along the road when a better split exists, otherwise the long day is flagged.
    if ((transportType || 'own_car') !== 'public' && road.legs.length) {
      const fixed = await rebalanceTrip({
        stops: tripData.stops, overnights: tripData.overnights, road, kmPerDay,
        townNear: googleTownNear,
        // The visitor's version of a shown trip keeps the nights it was shown (31 Dec).
        fixed: fixedNights(tripData.overnights, via, dayKms(road.legs.map((l) => l.km), nightIndexes(tripData.stops, tripData.overnights, days)), kmPerDay),
        reroute: (stops) => routeLine(stops.map((st) => routingStop(st))),
      }).catch(() => null);
      if (fixed?.moved) {
        console.log(`[generate] nights moved to keep every day under ${maxDayKm(kmPerDay)} km: ${fixed.overnights.join(', ')}`);
        tripData.stops = fixed.stops;
        tripData.overnights = fixed.overnights;
        savedPlanner.overnights = fixed.overnights;
        road = fixed.road;
        roadStops = tripData.stops.map((st: any) => routingStop(st));
      }
      if (fixed?.longDays.length) savedPlanner.longDays = fixed.longDays;
    }
    savedPlanner.route = road.encoded;
    savedPlanner.legs = road.legs;
    // The highlights, tips and stop texts were written before the road was known (25 Dec): what does not match it goes.
    if ((transportType || 'own_car') !== 'public' && road.legs.length) {
      const legKm = road.legs.map((l) => l.km);
      Object.assign(tripData, tidyPlan(tripData, { points: road.points, legKm, legs: road.legs, dayKm: dayKms(legKm, nightIndexes(tripData.stops, tripData.overnights, days)), startDate, endDate }));
    }
    let totalDistance = road.legs.reduce((n, l) => n + l.km, 0);
    if (!totalDistance && Array.isArray(tripData.stops) && tripData.stops.length > 1) {
      totalDistance = (await calculateRoute(tripData.stops).catch(() => ({ totalDistance: 0 }))).totalDistance;
    }

    // At the same time: the toll-free road (when the fastest pays tolls; Plus can switch) and real
    // gems for every day from the gem library (Google only for stretches not searched yet).
    const paysTolls = Boolean(costsOfPlanner(savedPlanner)?.legs.some((l) => l.tolls > 0));
    const [free, hiddenGems, weather] = await Promise.all([
      paysTolls ? routeLine(roadStops, { avoidTolls: true }).catch(() => null) : Promise.resolve(null),
      gemsEnabled
        ? findDayGems({ road, stops: roadStops, nights: nightIndexes(tripData.stops || [], tripData.overnights || [], days), perDay: Math.max(1, gemsPerDay), at: gemSource, photo: (c) => commonsPhotoNear(c.lat, c.lng, c.name, c.address) })
            // No gems on a mountain road that is closed on the trip's dates (QA 9 Dec, S11).
            .then((g) => dropClosedRoadGems(g, startDate, endDate))
            .catch(() => [])
        : Promise.resolve([]),
      weatherP,
    ]);
    // Tolls only where the road without them is another road (31 Dec); without that road the average per km stays.
    if (free) savedPlanner.legs = withTolls(road, free);
    if (free?.legs.length) savedPlanner.alt = { route: free.encoded, legs: free.legs, tollFree: true };
    console.log(`[generate] ${days} days: plan ${tPlan - t0} ms, road and gems ${Date.now() - tPlan} ms`);

    const internal = isInternalRequest(req);
    const saved = await prisma.trip.create({
      data: {
        userId: notKept ? null : (req.userId ?? null),
        startLocation,
        destination,
        startDate,
        endDate,
        days,
        budget,
        travelStyle: travelStyle || 'balanced',
        priorities: JSON.stringify(priorities || []),
        totalCost: tripData.totalCost ?? 0,
        totalDistance,
        stops: JSON.stringify(tripData.stops || []),
        highlights: JSON.stringify(tripData.highlights || []),
        tips: JSON.stringify(tripData.tips || []),
        weather: JSON.stringify(weather),
        hiddenGems: JSON.stringify(hiddenGems),
        planner: JSON.stringify({ ...savedPlanner, editKeyHash: editKey.hash }),
        ...attributionFields(readAttribution(req)),
        // Our own scripts (video captures, checks) are kept but left out of the numbers (22 Dec).
        internal,
      },
    });
    // Gems this traveller saved from the community join the trip when the road passes within 15 km
    // (after the trip is stored, so a failed save never loses them).
    if (req.userId && gemsEnabled) {
      const withSaved = await placeSavedGems(prisma, req.userId, road.points, hiddenGems as never[], saved.id).catch(() => null);
      if (withSaved && withSaved.length > hiddenGems.length) {
        hiddenGems.splice(0, hiddenGems.length, ...(withSaved as typeof hiddenGems));
        await prisma.trip.update({ where: { id: saved.id }, data: { hiddenGems: JSON.stringify(hiddenGems) } });
      }
    }

    // The days are written now, after the answer: the page shows each one as it arrives.
    void track(fillDays(saved.id).catch((err) => console.error('[generate] fillDays', logLine(err))));

    const trip = {
      tripId: saved.id,
      destination,
      startDate,
      endDate,
      days,
      stops: tripData.stops,
      itinerary: [],
      totalCost: tripCostOf(JSON.stringify(savedPlanner), days, tripData.totalCost ?? 0),
      totalDistance,
      highlights: tripData.highlights,
      tips: tripData.tips,
      weather,
      viewerPlus: isPremium,
      ...gemsView<(typeof hiddenGems)[number]>(hiddenGems, isPremium),
      planner: savedPlanner,
      costs: costsOfPlanner(savedPlanner),
      roadClosures: closedRoadsOnTrip({ startDate, endDate, texts: [...planTexts(tripData), ...open.closed], points: road.points }),
      gemsFilling: gemsEnabled,
      // Handed out once: the browser keeps it to change this trip later without an account.
      editKey: editKey.key,
      // Free plan, second trip: shown but not kept in the account (a Trip pass keeps it).
      ...(notKept ? { notKept: true } : {}),
    };

    res.json(trip);
    void recordPlannerOutcome(prisma, { ok: true, ...outcome });
    // Meta Conversions API (22 Dec): a planned trip is a Lead, with the browser pixel's event id, only with a marketing yes.
    const metaCtx = readMetaContext(req);
    // Never a Lead to Meta for our own trips: they would teach the ads the wrong people (22 Dec).
    if (!internal && metaCtx.consent && capiConfig()) {
      const email = req.userId ? (await prisma.user.findUnique({ where: { id: req.userId }, select: { email: true } }).catch(() => null))?.email : null;
      capiInBackground({ name: 'Lead', eventId: metaEventId.lead(saved.id), ctx: metaCtx, email, userId: req.userId ?? null });
    }
  } catch (err) {
    if (!res.headersSent) void recordPlannerOutcome(prisma, { ok: false, reason: classifyPlannerError(err), ...outcome });
    next(err);
  }
});

/** What the browser gets for a saved trip (the edit key's hash never leaves the server). */
/** Writes every day of a trip that has no text yet (4 at a time) and marks the plan as finished. */
/** Day-writing still running, so a shutdown can wait for it. */
export const writingTrips = new Set<Promise<unknown>>();
const track = (p: Promise<unknown>) => {
  writingTrips.add(p);
  void p.finally(() => writingTrips.delete(p));
  return p;
};

/** Experiences in each town where the traveller sleeps, checked on Google, added to the trip's gems. */
export async function addExperiences(tripId: string): Promise<void> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  const trip = await prisma.trip.findUnique({ where: { id: tripId } });
  if (!trip || !key) return;
  const planner = JSON.parse(trip.planner || '{}');
  if (planner.gemsEnabled === false) return;
  // Once per trip (a retry of failed days does not look them up again).
  if ((JSON.parse(trip.hiddenGems || '[]') as { audience?: unknown }[]).some((g) => Array.isArray(g.audience))) return;
  const stops = JSON.parse(trip.stops || '[]') as { location: string; latitude: number; longitude: number }[];
  const nights = nightIndexes(stops, planner.overnights ?? [], trip.days);
  // Each town once (at most 5), with the days that end there.
  const towns = [...new Set(nights)].slice(0, 5).map((idx) => ({ idx, days: nights.map((n, i) => (n === idx ? i + 1 : 0)).filter(Boolean) }));
  const found = await Promise.all(
    towns.map(async ({ idx, days }) => {
      const stop = stops[idx];
      if (!stop) return [];
      const point = { lat: Number(stop.latitude), lng: Number(stop.longitude) };
      const ideas = (await generateExperiences(stop.location, trip.travelStyle, isLang(planner.language) ? planner.language : 'en').catch(() => [])).slice(0, 4);
      const out: ExperienceGem[] = [];
      for (const e of ideas) {
        const matches = await searchText(`${e.name}, ${stop.location}`, key, { max: 3 }).catch(() => []);
        const gem = verifiedExperience(e, matches, point, days[out.length % days.length]);
        if (!gem) continue;
        if (!gem.photoUrl) {
          const photo = await commonsPhotoNear(gem.latitude, gem.longitude, gem.name, gem.address);
          if (!photo) continue; // a gem always has a photo
          Object.assign(gem, photo);
        }
        out.push(gem);
        if (out.length >= 3) break;
      }
      return out;
    }),
  );
  const fresh = await prisma.trip.findUnique({ where: { id: tripId } });
  const gems = JSON.parse(fresh?.hiddenGems || '[]') as { placeId?: string }[];
  const have = new Set(gems.map((g) => g.placeId));
  const extra = dropClosedRoadGems(found.flat(), trip.startDate, trip.endDate).filter((g) => !have.has(g.placeId) && have.add(g.placeId));
  if (extra.length) await prisma.trip.update({ where: { id: tripId }, data: { hiddenGems: JSON.stringify([...gems, ...extra]) } });
}

export async function fillDays(tripId: string): Promise<void> {
  const trip = await prisma.trip.findUnique({ where: { id: tripId }, include: { itineraryDays: { select: { day: true, activities: { select: { slot: true, activity: true, location: true } } } } } });
  if (!trip) return;
  const planner = JSON.parse(trip.planner || '{}');
  const stops = JSON.parse(trip.stops || '[]') as { location: string; latitude?: number; longitude?: number }[];
  const overnights: string[] = planner.overnights ?? [];
  const todo = missingDays(trip.days, trip.itineraryDays.map((d) => d.day));
  const failed: number[] = [];
  // Days that end in the same town are written after each other and know the earlier ones (25 Dec: Portree and Brașov had
  // the same day twice); the rest side by side.
  const queue = stayChains(todo, overnights);
  const written: PlannedDay[] = trip.itineraryDays.map((d) => {
    const at = (slot: string) => { const a = d.activities?.find((x) => x.slot === slot); return a ? { time: '', description: '', estimatedCost: 0, notes: '', activity: a.activity, location: a.location } : undefined; };
    return { day: d.day, overnight: overnights[d.day - 1] ?? '', morning: at('morning') ?? { time: '', description: '', estimatedCost: 0, notes: '', activity: '', location: '' }, afternoon: at('afternoon') };
  });
  const byCar = (planner.transportType ?? 'own_car') !== 'public';
  // The road's own countries; the start and end of the trip are on it.
  const countries = byCar && typeof planner.route === 'string' && planner.route ? routeCountries(decodePolyline(planner.route), planner.legs ?? []) : new Set<string>();
  const work = async () => {
    for (let chain = queue.shift(); chain !== undefined; chain = queue.shift()) for (const d of chain) {
      const from = d === 1 ? stops[0]?.location ?? trip.destination : overnights[d - 2] ?? trip.destination;
      const to = overnights[d - 1] ?? trip.destination;
      try {
        const road = byCar ? dayRoad(planner, stops, trip.days, d) : null;
        const ask = {
          day: d, from, to, destination: trip.destination, travelStyle: trip.travelStyle,
          priorities: JSON.parse(trip.priorities || '[]'), transportType: planner.transportType ?? 'own_car',
          planner: { ...planner, startDate: trip.startDate, endDate: trip.endDate },
          // A trip stays in the language it was planned in.
          lang: isLang(planner.language) ? planner.language : 'en' as const,
          road: road && { km: road.km, hours: road.hours, roads: road.roads, countries: [...countries] },
          already: written.flatMap(gist),
          localRules: rulesLine([...(road?.line ?? []), ...stops.filter((s) => (s.location === from || s.location === to) && s.latitude && s.longitude).map((s) => ({ lat: Number(s.latitude), lng: Number(s.longitude) }))]),
        };
        const check = (x: PlannedDay) => dayProblems(x, { road, earlier: written, base: to, countries });
        // An answer that is not valid JSON costs one more try, not the whole day; any other error (no credit, outage) does not.
        let day = await generateTripDay(ask).catch((err) => { if (err instanceof SyntaxError) return generateTripDay(ask); throw err; });
        const fix = check(day);
        if (fix.length) {
          // Once more with the reasons; the version with fewer mistakes stays.
          const again = await generateTripDay({ ...ask, fix }).catch(() => null);
          if (again && check(again).length < fix.length) day = again;
        }
        if (road) day = dropAbroad(dropWrongDistances(day, [road.km]), countries, to);
        day = dropForbidden(day);
        written.push(day);
        await prisma.tripDay.create({
          data: {
            tripId,
            day: d,
            activities: {
              create: (['morning', 'afternoon', 'evening'] as const)
                .filter((slot) => day[slot])
                .map((slot) => ({
                  slot,
                  time: day[slot]!.time ?? '',
                  activity: day[slot]!.activity ?? '',
                  location: day[slot]!.location ?? '',
                  description: day[slot]!.description ?? '',
                  estimatedCost: day[slot]!.estimatedCost ?? 0,
                  notes: day[slot]!.notes ?? '',
                })),
            },
          },
        });
      } catch (err) {
        console.error(`[fillDays] trip ${tripId} day ${d}`, logLine(err));
        alertError(`Day could not be written (trip ${tripId}, day ${d}): ${logLine(err)}`);
        failed.push(d);
      }
    }
  };
  // Experiences are looked up while the days are written; the page shows them when planning ends.
  await Promise.all([...Array.from({ length: Math.min(4, queue.length) }, work), addExperiences(tripId).catch((err) => console.error(`[experiences] trip ${tripId}`, logLine(err)))]);
  const fresh = await prisma.trip.findUnique({ where: { id: tripId } });
  const p = JSON.parse(fresh?.planner || '{}');
  // The experiences are in too (awaited above): the page may stop asking for new gems.
  await prisma.trip.update({ where: { id: tripId }, data: { planner: JSON.stringify({ ...p, planning: false, failedDays: failed, gemsDone: true }) } });
}

/** A trip as this viewer may see it; without a user as anyone with the link does (also written into the page, seo/site.ts). */
export async function readTrip(tripId: string, userId?: string) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: { itineraryDays: { include: { activities: true }, orderBy: { day: 'asc' } } },
  });
  if (!trip) return null;
  const viewer = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  const viewerIsPremium = hasPlus(viewer) || tripUnlocked(JSON.parse(trip.planner || '{}'));
  const itinerary = trip.itineraryDays.map((d) => {
    const day: Record<string, unknown> = { day: d.day };
    for (const activity of d.activities) {
      day[activity.slot] = {
        time: activity.time,
        activity: activity.activity,
        location: activity.location,
        description: activity.description,
        estimatedCost: activity.estimatedCost,
        notes: activity.notes,
      };
    }
    return day;
  });
  const { editKeyHash: _hidden, ...stored } = JSON.parse(trip.planner || '{}');
  const planner = stored.planning === undefined ? stored : {
    ...stored,
    ...planningState({ planning: stored.planning, createdAt: trip.createdAt, now: new Date(), days: trip.days, have: itinerary.map((d) => Number(d.day)), failed: stored.failedDays }),
  };
  return {
    tripId: trip.id,
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    days: trip.days,
    // Trips stored before 22 Dec may carry the model's planning notes in a stop's reason or description.
    stops: (JSON.parse(trip.stops) as Parameters<typeof cleanStop>[0][]).map(cleanStop),
    itinerary,
    totalCost: tripCostOf(trip.planner, trip.days, trip.totalCost),
    totalDistance: trip.totalDistance,
    highlights: JSON.parse(trip.highlights),
    tips: JSON.parse(trip.tips),
    weather: weatherForTrip(JSON.parse(trip.weather || '[]'), trip.startDate, trip.createdAt),
    // Gems saved before 9 Dec hotlink Wikimedia: through our proxy, or Google's photo when the file shows another place.
    // Gems added later (saved, edited, filled in) or stored before a pass joined the list: a closed pass is left out here too (22 Dec).
    ...gemsView(dropClosedRoadGems((trip.hiddenGems ? JSON.parse(trip.hiddenGems) : []).map(fixGemPhoto), trip.startDate, trip.endDate), viewerIsPremium),
    planner,
    costs: costsOfPlanner(planner),
    // A seasonal road the plan names or drives over, closed on the trip's dates (QA 9 Dec, S11).
    roadClosures: closedRoadsOnTrip({
      startDate: trip.startDate,
      endDate: trip.endDate,
      texts: [...planTexts({ stops: JSON.parse(trip.stops), overnights: stored.overnights, itinerary, highlights: JSON.parse(trip.highlights), tips: JSON.parse(trip.tips) }), ...(Array.isArray(stored.closedStops) ? stored.closedStops.map(String) : [])],
      points: typeof stored.route === 'string' && stored.route ? decodePolyline(stored.route) : [],
    }),
    // Gems still being added in the background: the page asks again every 10 s (live check 22 Dec).
    gemsFilling: gemsFilling({ planning: planner.planning === true, gemsEnabled: stored.gemsEnabled, gemsDone: stored.gemsDone, createdAt: trip.createdAt, now: new Date() }),
    yours: Boolean(trip.userId && userId && trip.userId === userId),
    /** Whoever opens this trip sees everything Plus gives (Plus, a Trip pass, or the preview). */
    viewerPlus: viewerIsPremium,
  };
}

router.get('/:tripId', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const trip = await readTrip(req.params.tripId, req.userId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    res.json(trip);
  } catch (err) {
    next(err);
  }
});

// "Copy this trip": a shared trip becomes the viewer's own, with its own edit key (10 Dec).
router.post('/:tripId/copy', optionalAuth, limit('copy', 30, 60 * 60_000), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.json(await copyTrip(prisma, { tripId: req.params.tripId, userId: req.userId, internal: isInternalRequest(req) }));
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 404 || status === 409) return res.status(status).json({ error: (err as Error).message });
    next(err);
  }
});

// A trip planned before signing in joins the account: the browser that planned it proves it with the edit key.
router.post('/:tripId/claim', requireAuth, limit('claim', 60, 60 * 60_000), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const key = typeof req.headers['x-edit-key'] === 'string' ? req.headers['x-edit-key'] : undefined;
    const out = await claimTrip(prisma, { tripId: req.params.tripId, userId: req.userId!, key, attribution: readAttribution(req) });
    res.status(out.status).json(out.body);
  } catch (err) {
    next(err);
  }
});

// "Email me this trip": the link goes to the address given; the address is not stored.
const mailPerIp = rateLimiter(5, 60 * 60_000);
const mailPerTrip = rateLimiter(10, 24 * 60 * 60_000);
const mailPerAddress = rateLimiter(3, 24 * 60 * 60_000);
// For the whole site (29 Dec): purchase and password mails share the same mail account and must keep working.
const mailPerDay = rateLimiter(Number(process.env.TRIP_MAILS_PER_DAY_MAX) || 60, 24 * 60 * 60_000);
router.post('/:tripId/email', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const internal = isInternalRequest(req);
    const attribution = readAttribution(req);
    const out = await emailTrip(
      prisma,
      {
        tripId: req.params.tripId, to: req.body?.email, lang: langOf(req.headers['x-lang']), ip: visitorKey(req.ip), site: process.env.FRONTEND_URL || 'https://roamgem.com',
        // Two follow-ups only with the visitor's explicit yes (24 Dec), never for our own traffic.
        consent: req.body?.followUps, internal, source: attribution?.first.source ?? null, followUpsOn: mailStatus().followUps,
      },
      (m) => (mailingOff() ? Promise.resolve(false) : sendEmail(m)),
      { ip: (k) => mailPerIp(`ip:${k}`), trip: (k) => mailPerTrip(`trip:${k}`), to: (k) => mailPerAddress(`to:${k}`), day: () => mailPerDay('all') },
    );
    if (out.status === 200) await recordFunnel(prisma, funnelEvent('trip_emailed', 'trip_pass', { signedIn: !!req.userId, internal, attribution }));
    res.status(out.status).json(out.body);
  } catch (err) {
    next(err);
  }
});

// Change a planned trip: the signed-in owner, or whoever holds the edit key handed out when it was made.
// Days that could not be written (or a plan cut short by a restart): write the missing ones again.
const writingDays = new Set<string>();
router.post('/:tripId/days/retry', optionalAuth, limit('retry', 20, 60 * 60_000), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const trip = await prisma.trip.findUnique({ where: { id: req.params.tripId } });
    if (!trip) return res.status(404).json({ error: 'Trip not found.' });
    const planner = JSON.parse(trip.planner || '{}');
    const owner = Boolean(trip.userId && req.userId && trip.userId === req.userId);
    const key = typeof req.headers['x-edit-key'] === 'string' ? req.headers['x-edit-key'] : undefined;
    if (!owner && !editKeyMatches(planner.editKeyHash, key)) return res.status(403).json({ error: 'Only whoever planned this trip can do this.' });
    // A plan still being written (less than 5 minutes old) is left alone.
    if (planner.planning === true && Date.now() - trip.createdAt.getTime() < 5 * 60_000) return res.status(409).json({ error: 'Still writing your days.' });
    // One run at a time per trip (29 Dec): two at once would write, and pay for, the same days twice.
    if (writingDays.has(trip.id)) return res.status(409).json({ error: 'Still writing your days.' });
    writingDays.add(trip.id);
    try {
      await prisma.trip.update({ where: { id: trip.id }, data: { planner: JSON.stringify({ ...planner, planning: true, failedDays: [] }) } });
    } catch (err) {
      writingDays.delete(trip.id);
      throw err;
    }
    void track(fillDays(trip.id).catch((err) => console.error('[retry] fillDays', logLine(err))).finally(() => writingDays.delete(trip.id)));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/:tripId/plan', optionalAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const key = typeof req.headers['x-edit-key'] === 'string' ? req.headers['x-edit-key'] : undefined;
    const viewer = req.userId ? await prisma.user.findUnique({ where: { id: req.userId } }) : null;
    await editTrip(prisma, { tripId: req.params.tripId, edit: req.body?.edit, userId: req.userId, key, premium: hasPlus(viewer) });
    res.json(await readTrip(req.params.tripId, req.userId));
  } catch (err) {
    next(err);
  }
});

// A real Google map image of the trip; ?from=&to= are the stop indexes of the day being viewed.
router.get('/:tripId/map', optionalAuth, limit('map', 200, 60 * 60_000), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const int = (v: unknown, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || d));
    const viewer = req.userId ? await prisma.user.findUnique({ where: { id: req.userId } }) : null;
    const r = await tripMapImage(prisma, fetchGoogleImage, {
      tripId: req.params.tripId,
      from: int(req.query.from, 0, 0, 60),
      to: int(req.query.to, 0, 0, 60),
      width: int(req.query.w, 640, 200, 640),
      height: int(req.query.h, 400, 200, 640),
      key: process.env.GOOGLE_MAPS_API_KEY ?? '',
      premium: hasPlus(viewer),
    });
    if (r.status !== 200) return res.status(r.status).json({ error: r.error });
    res.set('Content-Type', r.type!);
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(r.body);
  } catch (err) {
    next(err);
  }
});

// Both ask Google for places nearby: counted together (29 Dec).
const optionsLimit = limit('options', 60, 60 * 60_000);
router.get('/:tripId/hotel-options', optionsLimit, async (req, res: Response, next: NextFunction) => {
  try {
    const trip = await prisma.trip.findUnique({ where: { id: req.params.tripId } });
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    const coords = firstStopCoords(trip.stops);
    if (!coords) {
      return res.json([]);
    }

    const lodging = await findNearbyPlaces(coords.lat, coords.lng, 'lodging');
    const hotels = lodging.filter(isStay).map((place) => ({
      id: place.placeId,
      name: place.name,
      rating: place.rating,
      pricePerNight: estimateHotelPrice(place.priceLevel),
      imageUrl: place.photoRef ? `/api/photos/image/${encodeURIComponent(place.photoRef)}` : '',
      affiliateUrl: buildBookingUrl(`${place.name}, ${coords.location || trip.destination}`),
    }));

    res.json(hotels);
  } catch (err) {
    next(err);
  }
});

router.get('/:tripId/restaurant-options', optionsLimit, async (req, res: Response, next: NextFunction) => {
  try {
    const trip = await prisma.trip.findUnique({ where: { id: req.params.tripId } });
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    const coords = firstStopCoords(trip.stops);
    if (!coords) {
      return res.json([]);
    }

    const places = await findNearbyPlaces(coords.lat, coords.lng, 'restaurant');
    const restaurants = places.map((place) => ({
      id: place.placeId,
      name: place.name,
      cuisine: coords.location || trip.destination,
      priceLevel: place.priceLevel ?? RESTAURANT_PRICE_LEVEL_DEFAULT,
      rating: place.rating,
      imageUrl: place.photoRef ? `/api/photos/image/${encodeURIComponent(place.photoRef)}` : '',
    }));

    res.json(restaurants);
  } catch (err) {
    next(err);
  }
});

router.post('/:tripId/book', optionalAuth, limit('book', 30, 60 * 60_000), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { type, optionId } = req.body;
    const short = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 300;
    if (!short(type) || !short(optionId)) {
      return res.status(400).json({ error: 'type and optionId are required' });
    }

    const trip = await prisma.trip.findUnique({ where: { id: req.params.tripId } });
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    const booking = await prisma.booking.create({
      data: {
        tripId: trip.id,
        userId: req.userId ?? null,
        type,
        bookingId: optionId,
        status: 'confirmed',
      },
    });

    res.json(booking);
  } catch (err) {
    next(err);
  }
});

export default router;
