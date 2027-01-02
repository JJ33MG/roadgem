import { apiClient, getAuthToken } from '@/lib/apiClient';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import { tripsApi } from '@/lib/api';
import { AccommodationCard } from '@/components/display/AccommodationCard';
import { Modal } from '@/components/utility/Modal';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
// The globe engine is large: loaded only when a trip page opens.
import { DayCosts } from '@/components/trip/DayCosts';
import { GemProof } from '@/components/trip/GemProof';
import { PhotoCredit } from '@/components/trip/PhotoCredit';
import { StayPhotoPlaceholder, TripPhoto } from '@/components/trip/TripPhoto';
import { LockedGems } from '@/components/trip/LockedGems';
import { CheaperRoute } from '@/components/trip/CheaperRoute';
import { dayCost, euros, tripTotal } from '@/lib/costs';
import { BlockIcon, DayBlock } from '@/components/trip/DayBlock';
const GlobeMap = lazy(() => import('@/components/map/GlobeMap').then((m) => ({ default: m.GlobeMap })));
import { Button, Panel } from '@/components/ui';
import { useAccommodations } from '@/hooks/useAccommodations';
import { useSubscription } from '@/hooks/useSubscription';
import { useAuth } from '@/context/AuthContext';
import { buildGoogleMapsRouteUrl } from '@/components/display/GlobeView';
import { type StayType } from '@/lib/tripPlan';
import { goLink } from '@/lib/track';
import { rentalPlan } from '@/lib/rental';
import { RentalBlock } from '@/components/trip/RentalBlock';
import { OnTheRoad } from '@/components/trip/OnTheRoad';
import { GemRating, GemVerdict } from '@/components/trip/GemRating';
import { useGemRatings } from '@/hooks/useGemRatings';
import { ExplorerGems } from '@/components/trip/ExplorerGems';
import { ShareTrip } from '@/components/trip/ShareTrip';
import { editKeyFor, retryDays, saveEditKey, sendEdit, type TripEdit } from '@/lib/tripEdits';
import type { AccommodationOption, AccommodationType, GeneratedTrip, HiddenGem } from '@/types';
import { MapBoundary } from '@/components/map/MapBoundary';
import { TripMapImage } from '@/components/map/TripMapImage';
import { useTranslation } from 'react-i18next';
import { countryName, formatDate, formatMoney, formatNumber } from '@/i18n/format';
import { outsideRoamingCodes } from '@/lib/roaming';
import { pixelEvent } from '@/lib/pixel';
import { PRICE_EUR, usePurchaseEvent } from '@/hooks/usePurchaseEvent';
import { ConsentStep } from '@/components/checkout/ConsentStep';
import { PassBar } from '@/components/trip/PassBar';
import { KidsBook } from '@/components/trip/KidsBook';
import { FunnelSeen } from '@/components/trip/FunnelSeen';
import { trackEngagement, trackFunnel } from '@/lib/funnel';
import { rememberTrip } from '@/lib/lastTrip';
import { KeepTrip } from '@/components/trip/KeepTrip';
import { AdTripBanner } from '@/components/trip/AdTripBanner';
import { OfferPopup } from '@/components/trip/OfferPopup';
import { AdHero, DAYS_ID } from '@/components/trip/AdHero';
import { MapWhenNear } from '@/components/map/MapWhenNear';
import { useWide } from '@/hooks/useWide';
import { dropEmbeddedTrip, embeddedTrip } from '@/lib/embeddedTrip';
import { adSceneOf, fromAdOf } from '@/lib/adTrip';

const town = (location?: string) => (location ?? '').split(',')[0].trim();
const roundTrip = (a?: string, b?: string) => town(a) === town(b);
/** Gem kinds and who they suit, by translation key (gemKind.*, audience.*). */
const GEM_KIND: Record<string, string> = Object.fromEntries(['experience', 'food', 'nightlife', 'wellness', 'culture', 'nature', 'hike', 'viewpoint', 'historic', 'family'].map((k) => [k, `gemKind.${k}`]));
const AUDIENCE: Record<string, string> = Object.fromEntries(['family', 'couples', 'friends'].map((k) => [k, `audience.${k}`]));
const STAY_TAG: Record<string, string> = Object.fromEntries(['hotel', 'campsite', 'airbnb', 'hostel'].map((k) => [k, `trip.stayTag.${k}`]));
/** 2.6 hours as "2 h 36", under an hour as "45 min". */
/** A month's name (1–12) in the traveller's language. */
const monthName = (m: number) => formatDate(`2026-${String(m).padStart(2, '0')}-15`, undefined, { month: 'long' });
const hoursLabel = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}`);

/** Booking links per stay type: Booking.com lists hotels and campsites, Vrbo the holiday homes. */
export function stayUrl(type: StayType, place: string, checkin?: string, checkout?: string, adults = 2): string {
  if (type === 'holiday_home') {
    // Vrbo: holiday homes with an affiliate program (Airbnb closed its own).
    const p = new URLSearchParams({ destination: place, adults: String(adults), ...(checkin ? { startDate: checkin } : {}), ...(checkout ? { endDate: checkout } : {}) });
    return `https://www.vrbo.com/search?${p}`;
  }
  const p = new URLSearchParams({ ss: place, group_adults: String(adults), no_rooms: String(Math.ceil(adults / 2)), group_children: '0', ...(checkin ? { checkin } : {}), ...(checkout ? { checkout } : {}) });
  if (type === 'campsite') p.set('nflt', 'ht_id=214');
  return `https://www.booking.com/searchresults.html?${p}`;
}

/** Whether this browser can draw the interactive map (WebGL); else the server's Google map image. Asked once. */
let webgl: boolean | undefined;
/** One of tonight's best stays. Its photo slot always holds something: the photo, or a quiet placeholder when it has
 * none or it fails to load (live check 22 Dec: a broken image, and an empty slot). */
function StayRow({ stay: o, go }: { stay: AccommodationOption; go: (href: string) => string }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const photo = o.imageUrl && !failed ? o.imageUrl : undefined;
  return (
    <li className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-12 gap-y-8 rounded-[18px] border border-rule bg-paper p-12 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-x-16 sm:p-16">
      {photo ? (
        <img
          src={`${import.meta.env.VITE_BACKEND_URL ?? ''}${photo}`}
          alt={o.name}
          loading="lazy"
          className="h-[64px] w-[72px] rounded-[12px] object-cover sm:h-[72px] sm:w-[88px]"
          onError={() => setFailed(true)}
        />
      ) : (
        <StayPhotoPlaceholder className="h-[64px] w-[72px] sm:h-[72px] sm:w-[88px]" />
      )}
      {/* Name and price, rating and link: side by side when there is room, the price under the name on a phone
          (22 Dec: at 390px the price ran over the name). */}
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-12 gap-y-2">
          <span className="min-w-0 text-[18px] text-ink" style={{ fontWeight: 500 }}><span className="stay-tag">{t(STAY_TAG[o.type] ?? 'trip.stayTag.other')}</span>{o.name}</span>
          <span className="num whitespace-nowrap text-[18px] text-ink" style={{ fontWeight: 500 }}>{o.pricePerNight != null ? t('trip.aNight', { price: formatMoney(Math.round(o.pricePerNight), undefined, { whole: true }) }) : <span className="text-[16px] text-muted" style={{ fontWeight: 400 }}>{t('trip.priceOnSite')}</span>}</span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-12 gap-y-2">
          <span className="text-[16px] text-muted">{o.rating ? t('trip.ratedGoogle', { rating: o.rating.toFixed(1) }) : t(`stay.${o.type === 'airbnb' ? 'holiday_home' : o.type === 'campsite' ? 'campsite' : 'hotel'}`)}</span>
          <a href={go(o.affiliateUrl)} target="_blank" rel="noopener noreferrer sponsored" aria-label={t('trip.checkPricesFor', { name: o.name })} className="text-[17px] text-ink">
            {t('trip.checkPrices')}
          </a>
        </div>
      </div>
      {photo && <PhotoCredit src={photo} className="col-span-full" />}
    </li>
  );
}

function hasWebgl(): boolean {
  if (webgl === undefined) {
    try {
      webgl = typeof window !== 'undefined' && 'WebGLRenderingContext' in window && !!(document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl'));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(',')[0].trim();

type Pt = { latitude: number; longitude: number };
/** Rough distance (km) from a point to the road between two stops. */
function kmToLeg(p: Pt, a: Pt, b: Pt): number {
  const kx = 111.32 * Math.cos((p.latitude * Math.PI) / 180);
  const ky = 110.57;
  const [ax, ay, bx, by, px, py] = [a.longitude * kx, a.latitude * ky, b.longitude * kx, b.latitude * ky, p.longitude * kx, p.latitude * ky];
  const dx = bx - ax, dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function gemsForLeg(gems: HiddenGem[], a?: { latitude: number; longitude: number }, b?: { latitude: number; longitude: number }) {
  if (!a || !b) return [];
  const m = 0.35;
  const [lo, hi] = [Math.min(a.latitude, b.latitude) - m, Math.max(a.latitude, b.latitude) + m];
  const [lw, le] = [Math.min(a.longitude, b.longitude) - m, Math.max(a.longitude, b.longitude) + m];
  return gems.filter((g) => g.latitude && g.longitude && g.latitude >= lo && g.latitude <= hi && g.longitude >= lw && g.longitude <= le);
}

/** Pitchup's country pages (pitchup.com/campsites/<slug>/). */
const PITCHUP: Record<string, string> = {
  ES: 'spain', FR: 'france', IT: 'italy', NL: 'netherlands', DE: 'germany', PT: 'portugal', HR: 'croatia', AT: 'austria',
  CH: 'switzerland', BE: 'belgium', GR: 'greece', IE: 'ireland', SI: 'slovenia', DK: 'denmark', NO: 'norway', SE: 'sweden',
};

const STAY_TO_ACCOMMODATION: Record<StayType, AccommodationType> = { campsite: 'campsite', hotel: 'hotel', holiday_home: 'airbnb' };
const head = { fontWeight: 400, letterSpacing: '-0.03em' } as const;

export function TripResultsPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const { tripId } = useParams<{ tripId: string }>();
  const fromState = (location.state as { trip?: GeneratedTrip } | null)?.trip ?? null;
  // The server wrote the trip into the page as an anonymous viewer sees it (26 Dec): shown at once.
  // Someone signed in, or who planned this trip, may see more than that: they wait for their own answer as before (an ad's
  // first screen stays, without the Trip pass bar).
  const [mine] = useState(() => !!tripId && (!!getAuthToken() || !!editKeyFor(tripId)));
  const [fromPage] = useState(() => (fromState || (mine && !adSceneOf(location.search, tripId)) ? null : embeddedTrip(tripId)));
  const [trip, setTrip] = useState<GeneratedTrip | null>(fromState ?? fromPage);
  const [loading, setLoading] = useState(!fromState && !fromPage);
  const [asking, setAsking] = useState(!!fromPage && mine);
  const [activeDay, setActiveDay] = useState(1);
  const passReturn = new URLSearchParams(location.search).get('pass') === 'ok';
  usePurchaseEvent(passReturn, PRICE_EUR.tripPass);
  // Back from paying for the activity book (15 Dec): the book opens by itself.
  const bookPaid = new URLSearchParams(location.search).get('book') === 'ok';
  // Opened from an ad (24 Dec): the trip of its video, with a banner on top.
  const fromAd = fromAdOf(location.search);
  // An ad we have the video's scene for (26 Dec): its photo, the trip's numbers and the days first.
  const adScene = adSceneOf(location.search, tripId);
  const wide = useWide();
  usePurchaseEvent(bookPaid, PRICE_EUR.kidsBook);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [staysOpen, setStaysOpen] = useState(false);
  const [kindFilter, setKindFilter] = useState<string[]>([]);
  const [whoFilter, setWhoFilter] = useState<string[]>([]);
  const [picked, setPicked] = useState<Record<number, AccommodationOption>>({});
  const { isPremium: hasPlus } = useSubscription();
  const { user, refreshUser } = useAuth();
  const giftPasses = user?.tripPassCredits ?? 0;
  const [passBusy, setPassBusy] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passAgree, setPassAgree] = useState(false);
  // The consent step (25 Dec): the buy button is always active, the withdrawal tick is asked after the click.
  const [passStep, setPassStep] = useState(false);
  // The discount popup (24 Dec) waits until this page's paywall was seen.
  const [paywallSeen, setPaywallSeen] = useState(false);
  // Plus, or a Trip pass bought for this trip: every gem, the cheapest route and the PDF.
  const isPremium = hasPlus || trip?.planner?.pass === true || trip?.viewerPlus === true;
  usePageTitle(trip?.stops?.length ? t('trip.routeTitle', { from: town(trip.stops[0].location), to: town(trip.stops[trip.stops.length - 1].location) || trip.destination }) : trip?.destination);
  const contentRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  // Whoever planned the trip in this browser holds its edit key; a signed-in owner may change it anywhere.
  const canEdit = !!tripId && (!!editKeyFor(tripId) || !!trip?.yours);
  // "Copy this trip" (10 Dec): someone who opened a shared trip makes it their own to change it.
  const navigate = useNavigate();
  const [copying, setCopying] = useState(false);
  /** The buyer's own copy of someone else's trip, made at the first try to pay (ownTripId). */
  const passCopy = useRef<{ of: string; id: string } | null>(null);
  async function copyThisTrip() {
    if (!tripId || !trip) return;
    setCopying(true);
    setEditError(null);
    try {
      const res = await apiClient.post<{ tripId: string; editKey: string; notKept?: true }>(`/trips/${tripId}/copy`);
      saveEditKey(res.data.tripId, res.data.editKey);
      // The copy is this same plan; a Trip pass stays with the original.
      const { pass: _pass, ...planner } = trip.planner ?? ({} as NonNullable<GeneratedTrip['planner']>);
      const copy = { ...trip, tripId: res.data.tripId, yours: !res.data.notKept && !!getAuthToken(), notKept: res.data.notKept, planner: planner as GeneratedTrip['planner'] };
      setTrip(copy);
      navigate(`/trips/${res.data.tripId}`, { state: { trip: copy } });
    } catch {
      setEditError(t('trip.copyFailed'));
    } finally {
      setCopying(false);
    }
  }
  async function change(edit: TripEdit) {
    if (!tripId) return;
    setSaving(true);
    setEditError(null);
    try {
      setTrip(await sendEdit(tripId, edit));
    } catch (err) {
      setEditError(err instanceof Error ? err.message : t('trip.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!trip && tripId) {
      tripsApi
        .getById(tripId)
        .then((res) => setTrip(res.data as unknown as GeneratedTrip))
        .catch(() => setTrip(null))
        .finally(() => setLoading(false));
    } else if (asking && tripId) {
      tripsApi
        .getById(tripId)
        .then((res) => setTrip(res.data as unknown as GeneratedTrip))
        .catch(() => undefined)
        .finally(() => setAsking(false));
    }
    dropEmbeddedTrip();
  }, [tripId]);

  // Back from paying for a Trip pass: Stripe tells us a moment after the payment page closes, so ask again
  // every 2 s, at most 10 times, until the pass is open (as the activity book does).
  const hasTrip = !!trip;
  const [passGaveUp, setPassGaveUp] = useState(false);
  const passWaiting = passReturn && hasTrip && !isPremium && !passGaveUp;
  useEffect(() => {
    if (!passWaiting || !tripId) return;
    let tries = 10;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      if (--tries > 0) timer = setTimeout(check, 2000);
      else setPassGaveUp(true);
    };
    const check = () => {
      tripsApi
        .getById(tripId)
        .then((res) => {
          if (stop) return;
          const next = res.data as unknown as GeneratedTrip;
          setTrip(next);
          if (next.planner?.pass !== true) again();
        })
        .catch(() => { if (!stop) again(); });
    };
    timer = setTimeout(check, 2000);
    return () => { stop = true; clearTimeout(timer); };
  }, [passWaiting, tripId]);

  // Day by day: the trip opens with its route first and the day texts arrive one by one.
  const planning = trip?.planner?.planning === true;
  useEffect(() => {
    if (!planning || !tripId) return;
    let stop = false;
    const tick = setInterval(() => {
      tripsApi
        .getById(tripId)
        .then((res) => { if (!stop) setTrip(res.data as unknown as GeneratedTrip); })
        .catch(() => undefined);
    }, 2500);
    return () => { stop = true; clearInterval(tick); };
  }, [planning, tripId]);
  // Gems are still being added in the background (town experiences): ask again every 10 s, for at most 3 minutes,
  // so the gem count and "more gems waiting" are right without a reload (live check 22 Dec: 9 on the page, 18 later).
  const gemsFilling = !planning && trip?.gemsFilling === true;
  useEffect(() => {
    if (!gemsFilling || !tripId) return;
    let stop = false;
    let left = 18;
    const tick = setInterval(() => {
      if (left-- <= 0) return clearInterval(tick);
      tripsApi
        .getById(tripId)
        .then((res) => { if (!stop) setTrip(res.data as unknown as GeneratedTrip); })
        .catch(() => undefined);
    }, 10_000);
    return () => { stop = true; clearInterval(tick); };
  }, [gemsFilling, tripId]);
  async function retry() {
    if (!tripId || !trip) return;
    setEditError(null);
    try {
      await retryDays(tripId);
      setTrip({ ...trip, planner: { ...trip.planner!, planning: true, failedDays: [] } });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : t('trip.restartFailed'));
    }
  }

  const stops = trip?.stops ?? [];
  // Where the traveller sleeps after each day: the plan's own overnight town when it names one,
  // else the next stop; days past the last stop stay at the destination.
  const overnights = trip?.planner?.overnights ?? [];
  const nightIndex = (d: number): number => {
    const named = fold(overnights[d - 1] ?? '');
    const hit = named ? stops.findIndex((st) => { const f = fold(st.location); return !!f && (f.startsWith(named) || named.startsWith(f)); }) : -1;
    return hit >= 0 ? hit : Math.min(d, stops.length - 1);
  };
  const toIdx = nightIndex(activeDay);
  const fromIdx = activeDay === 1 ? 0 : nightIndex(activeDay - 1);
  const onRoad = toIdx !== fromIdx;
  const legFrom = stops[fromIdx];
  const legTo = stops[toIdx];
  const start = trip?.startDate ? new Date(trip.startDate) : null;
  // Consecutive nights in the same town are one stay: booked from the first night to the last.
  const nights = Math.max(1, trip?.days || (trip?.itinerary ?? []).length || 1);
  let firstNight = activeDay;
  while (firstNight > 1 && nightIndex(firstNight - 1) === toIdx) firstNight--;
  let lastNight = activeDay;
  while (lastNight + 1 <= nights && nightIndex(lastNight + 1) === toIdx) lastNight++;
  const checkin = start ? format(addDays(start, firstNight - 1), 'yyyy-MM-dd') : undefined;
  const checkout = start ? format(addDays(start, lastNight), 'yyyy-MM-dd') : undefined;
  // The day heading shows the day's own date, not the first night of the stay.
  const dayDate = start ? format(addDays(start, activeDay - 1), 'yyyy-MM-dd') : undefined;
  const planner = trip?.planner;
  const gemsOn = planner?.gemsEnabled ?? true;
  const stayTypes = (planner?.stayTypes ?? ['campsite', 'hotel']) as StayType[];
  // Trips made before the group size was asked: two adults.
  const travellers = planner?.travellers ?? 2;

  const { accommodations, isLoading: staysLoading } = useAccommodations({
    lat: legTo?.latitude,
    lng: legTo?.longitude,
    location: legTo?.location ?? trip?.destination ?? '',
    types: stayTypes.map((s) => STAY_TO_ACCOMMODATION[s]),
    checkin,
    checkout,
    adults: travellers,
    // Loaded for each day: tonight's stays and their prices show without a click.
    enabled: true,
  });

  // Gem ratings (12 Dec): what travellers who went say, and "Been there? Rate it" where the server allows it.
  const gemPlaceIds = [...new Set((trip?.hiddenGems ?? []).map((g) => g.placeId).filter((p): p is string => !!p))];
  const { ratings: gemRatings, reload: reloadRatings, saved: ratingSaved } = useGemRatings(gemPlaceIds, trip?.tripId);

  // Engagement (25 Dec): the view, 10 and 30 seconds of staying and a scroll past half, once the trip is on the page.
  const shownTripId = !loading && trip ? trip.tripId : undefined;
  useEffect(() => (shownTripId ? trackEngagement(shownTripId) : undefined), [shownTripId]);
  // /pricing offers the pass of this trip and comes back to #trip-pass (31 Dec); the block is only there once the trip is.
  useEffect(() => {
    const all = trip?.stops ?? [];
    rememberTrip(shownTripId && !isPremium && all.length > 1 ? { id: shownTripId, from: town(all[0].location), to: roundTrip(all[0].location, all[all.length - 1].location) ? town(trip?.destination) : town(all[all.length - 1].location) } : null);
  }, [shownTripId, isPremium, trip?.stops, trip?.destination]);
  const toPass = !!shownTripId && location.hash === '#trip-pass';
  useEffect(() => {
    if (toPass) document.getElementById('trip-pass')?.scrollIntoView?.({ block: 'start' });
  }, [toPass]);

  if (loading) {
    if (adScene) return <div className="trip-page is-ad" role="status" aria-label={t('trip.loading')}><AdHero slug={adScene} trip={null} /></div>;
    return (
      <div className="flex min-h-[60vh] items-center justify-center" role="status" aria-label={t('trip.loading')}>
        <LoadingSpinner size={32} />
      </div>
    );
  }
  if (!trip) {
    return (
      <section className="mx-auto max-w-[640px] px-16 py-80 text-center">
        <h1 className="font-display text-[40px] text-ink" style={head}>{t('trip.notFound')}</h1>
        <p className="mt-12">{t('trip.notFoundBody')}</p>
        <Link to="/plan" className="btn-primary mt-24 no-underline">{t('nav.plan')}</Link>
      </section>
    );
  }

  const days = (trip.itinerary ?? []).slice(0, trip.days ?? undefined);
  const failedDays = planner?.failedDays ?? [];
  const day = days.find((d) => d.day === activeDay) ?? (planning || failedDays.includes(activeDay) ? undefined : days[0]);
  const dayNumbers = Array.from({ length: trip.days || days.length || 1 }, (_, i) => i + 1);
  const from = town(stops[0]?.location) || t('trip.start');
  const to = town(stops[stops.length - 1]?.location) || trip.destination;
  // The free plan shows three gems per trip (the server already holds the rest back).
  const hiddenIds = planner?.hiddenGems ?? [];
  // Gems per day (since 26 Nov) come already chosen by the server for the plan; older trips: three for free.
  const perDay = (trip.hiddenGems ?? []).some((g) => typeof g.day === 'number');
  const allGems = (isPremium || perDay ? (trip.hiddenGems ?? []) : (trip.hiddenGems ?? []).slice(0, 3)).filter((g) => !g.placeId || !hiddenIds.includes(g.placeId));
  const lockedGems = isPremium ? 0 : (trip.lockedGems ?? Math.max(0, (trip.hiddenGems ?? []).length - 3));
  // Each gem belongs to the one day whose road passes closest to it.
  const dayCount = trip.days || (trip.itinerary ?? []).length || 1;
  const legOf = (d: number) => [stops[d === 1 ? 0 : nightIndex(d - 1)], stops[nightIndex(d)]] as const;
  const dayOfGem = (g: Pt) => {
    let best = 0;
    let bestKm = Infinity;
    for (let d = 1; d <= dayCount; d++) {
      const [a, b] = legOf(d);
      if (!a || !b || a === b) continue;
      const km = kmToLeg(g, a, b);
      if (km < bestKm) [best, bestKm] = [d, km];
    }
    return best;
  };
  const legGems = gemsOn && onRoad ? gemsForLeg(allGems, legFrom, legTo).filter((g) => dayOfGem(g) === activeDay) : [];
  // Only gems on this day's road; older trips whose gems have no coordinates show the first few.
  const placed = allGems.some((g) => g.latitude && g.longitude);
  const showGems = !gemsOn ? [] : perDay ? allGems.filter((g) => g.day === activeDay) : placed ? legGems : allGems.slice(0, planner?.gemsPerDay ?? 3);
  // Plus: filter the day's gems by kind and by who they suit (OR inside a group, AND between groups).
  const kindOptions = [...new Set(allGems.map((g) => g.category).filter((c) => GEM_KIND[c]))];
  const whoOptions = [...new Set(allGems.flatMap((g) => g.audience ?? []).filter((a) => AUDIENCE[a]))];
  const shownGems = showGems.filter((g) => (!kindFilter.length || kindFilter.includes(g.category)) && (!whoFilter.length || (g.audience ?? []).some((a) => whoFilter.includes(a))));
  const sleepTown = town(legTo?.location) || trip.destination;
  // Tonight's country: where the road of the leg into tonight's stop ends.
  const legIn = toIdx > 0 ? planner?.legs?.[toIdx - 1] : undefined;
  const nightCountry = legIn?.countries[legIn.countries.length - 1]?.code;
  const pitchupSlug = nightCountry ? PITCHUP[nightCountry] : undefined;
  // The rental block (10 Dec): pick up at the start on the leaving day, drop off at the end after the trip's days.
  const rental = rentalPlan({ from, to, startDate: trip.startDate, days: dayCount, travellers, vehicle: planner?.vehicle, rental: planner?.rental });
  // The three best-rated real places to sleep tonight (searches like "Airbnb stays in" stay in the full list).
  const tonight = accommodations.filter((o) => o.type !== 'airbnb').sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 3);
  // Only a forecast for this day's own date (bug 21 Dec: a June trip showed December snow); a day still in the
  // future without one says the forecast comes closer to the date.
  const weather = trip.weather?.find((w) => w.day === activeDay && (!w.date || !dayDate || w.date === dayDate));
  const weatherLater = !weather && !!dayDate && dayDate > format(new Date(), 'yyyy-MM-dd');
  // This day's road: the legs from last night's stop to tonight's.
  const dayLegs = planner?.legs?.slice(fromIdx, Math.max(fromIdx, toIdx)) ?? [];
  const dayKm = dayLegs.reduce((n, l) => n + l.km, 0);
  const dayHours = dayLegs.reduce((n, l) => n + l.hours, 0);
  const costToday = trip.costs ? dayCost(trip.costs, fromIdx, toIdx, activeDay < dayCount).total : null;
  const dayStops = [legFrom, ...showGems, legTo]
    .filter((p): p is NonNullable<typeof p> => !!p && !!p.latitude && !!p.longitude)
    .map((p) => ({ lat: p.latitude, lng: p.longitude, label: 'location' in p ? (p as { location: string }).location : (p as { name: string }).name }));
  const dayMapsUrl = buildGoogleMapsRouteUrl(dayStops);
  const sketchStops = stops.filter((s) => s.latitude && s.longitude).map((s) => ({ lat: s.latitude, lng: s.longitude, label: s.location }));
  const mapsUrl = buildGoogleMapsRouteUrl(sketchStops);
  const globe = (
    <MapBoundary>
    <MapWhenNear>
    <Suspense fallback={<div className="rt-map" aria-hidden="true" />}>
    <GlobeMap
      stops={stops}
      gems={gemsOn ? allGems : []}
      route={planner?.route}
      dayGems={showGems.map((g) => g.name)}
    />
    </Suspense>
    </MapWhenNear>
    </MapBoundary>
  );
  // The interactive map, big beside the plan (10 Dec); the server's Google map of the day's drive where WebGL is missing.
  const mapVersion = String(JSON.stringify([trip.days, planner?.overnights, hiddenIds]).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0);
  const tripMap = hasWebgl() || !trip.tripId ? globe : (
    <TripMapImage tripId={trip.tripId} from={fromIdx} to={toIdx} version={mapVersion} href={mapsUrl} fallback={globe} />
  );

  // The head of the trip: vehicle, days and dates; the whole trip's cost, its kilometres and its checked gems.
  const vehicleKey = planner?.rental ? `vehicle.rental_${planner.rental}` : planner?.vehicle ? `vehicle.${planner.vehicle}` : null;
  const dateRange = trip.startDate ? [trip.startDate, trip.endDate].filter((d): d is string => !!d).map((d) => formatDate(d, undefined, { day: 'numeric', month: 'long' })).join(' – ') : '';
  const eyebrow = [vehicleKey ? t(vehicleKey, { defaultValue: '' }) : '', t('trip.days', { count: trip.days }), dateRange].filter(Boolean).join(' · ');
  const totalGems = (trip.hiddenGems ?? []).length + (trip.lockedGems ?? 0);
  const lastDay = activeDay >= dayCount;
  // The day in order: where it starts, the gems on the road, where the night is (or where the trip ends).
  const steps: { key: string; when: string; what: string; text?: string; gem?: boolean }[] = [
    ...(onRoad ? [{ key: 'start', when: t('trip.start'), what: town(legFrom?.location) }] : []),
    ...showGems.map((g) => ({
      key: `gem-${g.placeId ?? g.name}`,
      when: t('trip.gem'),
      what: g.name,
      text: [GEM_KIND[g.category] ? t(GEM_KIND[g.category]) : '', g.rating ? t('trip.ratedGoogle', { rating: g.rating.toFixed(1) }) : ''].filter(Boolean).join(' · '),
      gem: true,
    })),
    {
      key: 'night',
      when: lastDay ? t('trip.end') : t('trip.tonight'),
      what: sleepTown,
      text: picked[activeDay] ? t('trip.yourChoice', { name: picked[activeDay].name }) : lastDay ? t('trip.tripEnds') : undefined,
    },
  ];

  // The stays the traveller picked, by night: their price replaces the usual night in the totals.
  const pickedNights = Object.fromEntries(Object.entries(picked).map(([d, o]) => [d, o.pricePerNight]));
  const go = (href: string) => goLink(href, trip!.tripId);
  const roamingOut = outsideRoamingCodes(planner?.legs).map((c) => countryName(c));

  /**
   * The trip a Trip pass is bought for. A pass opens one trip, and only whoever may change that trip can switch it to the
   * toll-free route; "Copy this trip" leaves a pass behind (31 Dec). So a buyer on someone else's trip (an ad's, a shared
   * one) first gets their own copy, and the pass is for that. A copy made before is used again on a second try.
   */
  async function ownTripId(): Promise<string> {
    const id = trip!.tripId;
    if (canEdit) return id;
    if (passCopy.current?.of !== id) {
      const res = await apiClient.post<{ tripId: string; editKey: string }>(`/trips/${id}/copy`);
      saveEditKey(res.data.tripId, res.data.editKey);
      passCopy.current = { of: id, id: res.data.tripId };
    }
    return passCopy.current.id;
  }

  async function buyPass() {
    // EU consumer law: never a checkout without the buyer's express tick. Without it, the step asks for it.
    if (!passAgree) {
      setPassStep(true);
      return;
    }
    setPassBusy(true);
    setPassError(null);
    try {
      pixelEvent('InitiateCheckout');
      const res = await apiClient.post<{ url: string }>('/stripe/trip-pass', { tripId: await ownTripId(), consent: passAgree });
      window.location.href = res.data.url;
    } catch {
      setPassError(t('trip.passSoon'));
      setPassBusy(false);
    }
  }

  /** Spends one gift Trip pass on this trip (from a redeemed gift voucher). */
  async function spendGiftPass() {
    setPassBusy(true);
    setPassError(null);
    try {
      await apiClient.post('/gifts/use-pass', { tripId: trip!.tripId });
      setTrip({ ...trip!, planner: { ...trip!.planner!, pass: true } });
      await refreshUser();
    } catch {
      setPassError(t('gift.failed'));
    } finally {
      setPassBusy(false);
    }
  }

  async function exportPdf() {
    if (!contentRef.current) return;
    setExporting(true);
    try {
      const { generateTripPDF } = await import('@/utils/generatePDF');
      await generateTripPDF(contentRef.current, trip!.destination, trip!.startDate);
    } finally {
      setExporting(false);
    }
  }

  // What the traveller can do with the trip: under its numbers, or after the days on a trip opened from an ad.
  const tripActions = (
    <>
    <div className="mt-16 flex flex-wrap items-center gap-8">
      <Button
        onClick={() => {
          navigator.clipboard?.writeText(window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? t('trip.linkCopied') : t('trip.copyLink')}
      </Button>
      {!canEdit && !planning && (
        <Button variant="primary" onClick={() => void copyThisTrip()} disabled={copying}>{copying ? t('trip.copying') : t('trip.copyTrip')}</Button>
      )}
      {trip.tripId && (
        <ShareTrip
          tripId={trip.tripId}
          from={from}
          to={to}
          km={trip.totalDistance ?? 0}
          countries={[...new Set((planner?.legs ?? []).flatMap((l) => l.countries.map((c) => c.code)))]}
          totalGems={totalGems}
          signedIn={!!getAuthToken()}
        />
      )}
      {trip.tripId && <KidsBook tripId={trip.tripId} paidReturn={bookPaid} />}
      {isPremium ? (
        <Button onClick={exportPdf} disabled={exporting}>{exporting ? t('trip.makingPdf') : t('trip.downloadPdf')}</Button>
      ) : (
        // The Trip pass on this page opens the PDF too: it is the nearest place to buy it (launch review, 16 Dec).
        <a href="#trip-pass" className="btn-header no-underline">{t('trip.pdfWithPass')}</a>
      )}
      <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-header no-underline">{t('trip.openRoute')}</a>
    </div>
    {trip.tripId && !planning && <KeepTrip tripId={trip.tripId} signedIn={!!user || !!getAuthToken()} />}
    </>
  );
  const hero = adScene && !planning ? adScene : null;
  // On a phone an ad's visitor gets the days first: the map then sits under the day card.
  const mapInPlan = !!hero && !wide;
  const mapBlock = (
    <>
      <div className="trip-map-frame">{tripMap}</div>
      {trip.costs?.cheaper && (
        <CheaperRoute cheaper={trip.costs.cheaper} isPremium={isPremium} canEdit={canEdit} busy={saving} onSwitch={() => void change({ type: 'route' })} />
      )}
    </>
  );

  return (
    <div ref={contentRef} className={`trip-page${hero ? ' is-ad' : ''}`}>
      {hero && <AdHero slug={hero} trip={trip} />}
      {fromAd && !hero && !planning && <AdTripBanner trip={trip} showEmail={!!trip.tripId} />}
      <div className="trip-layout">
        {/* The map: big and sticky beside the plan on a wide screen, first and shorter on a phone (10 Dec). */}
        {!mapInPlan && <div className="trip-map-col">{mapBlock}</div>}

        <div className="trip-plan-col">
          <div className="trip-plan">
            {trip.notKept && !isPremium && (
              <Panel className="mb-24 p-16 text-[17px]" role="status">
                <p className="text-ink" style={{ fontWeight: 500 }}>{t('trip.notKeptTitle')}</p>
                <p className="mt-4">{t('trip.notKeptBody')}</p>
                <p className="mt-8">
                  <a href="#trip-pass">{t('trip.notKeptPass', { price: formatMoney(4.99) })}</a>
                  {' · '}
                  <Link to="/pricing">{t('paywall.seePlans')}</Link>
                </p>
              </Panel>
            )}
            {trip.roadClosures?.map((r) => (
              <Panel key={r.id} className="mb-24 p-16 text-[17px]" role="note" aria-label={t('trip.roadClosedTitle')}>
                <p className="text-ink" style={{ fontWeight: 500 }}>{t('trip.roadClosedTitle')}</p>
                <p className="mt-4">{t('trip.roadClosed', { road: r.name, from: monthName(r.open[0]), to: monthName(r.open[1]) })}</p>
              </Panel>
            ))}

            {/* From an ad the first screen already says this, and the buttons come after the days. */}
            {!hero && (
              <header>
                {eyebrow && <p className="trip-eyebrow">{eyebrow}</p>}
                <h1 className="trip-title mt-8 text-ink">{t('trip.routeTitle', { from, to })}</h1>
                <dl className="trip-stats">
                  {trip.costs && (
                    <div className="trip-stat is-total">
                      <dt>{t('trip.wholeTrip')}</dt>
                      <dd>{euros(tripTotal(trip.costs, dayCount, pickedNights))}</dd>
                      <dd className="trip-stat-note">{t('costs.estimate')}</dd>
                    </div>
                  )}
                  {trip.totalDistance > 0 && (
                    <div className="trip-stat">
                      <dt>{t('trip.drive')}</dt>
                      <dd>{formatNumber(Math.round(trip.totalDistance))} km</dd>
                    </div>
                  )}
                  {gemsOn && totalGems > 0 && (
                    <div className="trip-stat">
                      <dt>{t('trip.checkedGems')}</dt>
                      <dd>{formatNumber(totalGems)}</dd>
                    </div>
                  )}
                </dl>
                <ul className="mt-12 flex flex-wrap gap-x-20 gap-y-4 p-0 text-[16px]" style={{ listStyle: 'none' }}>
                  {/* What the plan drives a day on average, not the setting (QA 9 Dec). */}
                  {planner && <li>{t('trip.kmADay', { km: trip.totalDistance > 0 ? Math.round(trip.totalDistance / Math.max(1, trip.days) / 10) * 10 : planner.kmPerDay })}</li>}
                  {rental?.rented && <li><a href="#rental" className="text-ink underline">{t('rental.label')}</a></li>}
                  {trip.costs && trip.costs.overnight > 0 && dayCount > 1 && <li className="text-muted">{t('trip.nightsAt', { price: euros(trip.costs.overnight), stay: t(`trip.nightKind.${stayTypes[0] === 'holiday_home' ? 'holiday_home' : stayTypes[0] === 'campsite' ? 'campsite' : 'hotel'}`) })}</li>}
                </ul>
                {tripActions}
              </header>
            )}

            <nav id={DAYS_ID} aria-label={t('trip.daysNav')} className="trip-tabs">
              {dayNumbers.map((n) => {
                const ready = days.some((d) => d.day === n);
                return (
                  <button
                    key={n}
                    type="button"
                    aria-current={n === activeDay ? 'step' : undefined}
                    onClick={() => setActiveDay(n)}
                    className={`trip-tab ${ready ? '' : 'is-pending'}`}
                  >
                    {t('trip.day', { n })}
                  </button>
                );
              })}
            </nav>

            <section aria-labelledby="day-head">
              {/* The day card: the day in order (start, gems, night), what it costs, and the two things to do next. */}
              <div className="trip-card">
                <p className="text-[16px] text-muted" style={{ fontWeight: 500 }}>
                  {t('trip.day', { n: activeDay })}
                  {dayDate ? `, ${formatDate(dayDate, undefined, { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}
                </p>
                <h2 id="day-head" className="trip-day-title mt-4 text-ink">
                  {onRoad ? t('trip.routeTitle', { from: town(legFrom?.location), to: sleepTown }) : t('trip.dayIn', { town: sleepTown })}
                </h2>
                <div className="day-glance" role="region" aria-label={t('trip.glance', { n: activeDay })}>
                  <div><span className="day-glance-k">{t('trip.drive')}</span><span className="day-glance-v">{!onRoad ? t('trip.noLongDrive') : dayKm > 0 ? `${formatNumber(Math.round(dayKm))} km` : '–'}</span></div>
                  <div><span className="day-glance-k">{t('trip.time')}</span><span className="day-glance-v">{onRoad && dayHours > 0 ? hoursLabel(dayHours) : '–'}</span></div>
                  <div><span className="day-glance-k">{t('trip.weather')}</span><span className="day-glance-v">{weather ? `${Math.round(weather.temp)}°, ${t(`weather.${weather.condition}`, { defaultValue: weather.condition })}` : weatherLater ? t('trip.weatherLater') : '–'}</span></div>
                  <div className="is-cost"><span className="day-glance-k">{t('trip.costToday')}</span><span className="day-glance-v">{costToday !== null ? euros(costToday) : '–'}</span></div>
                </div>
                <nav className="day-jump" aria-label={t('trip.jumpTo')}>
                  {onRoad && <a href="#day-drive" className="kind-drive"><BlockIcon kind="drive" size={16} />{t('trip.drive')}</a>}
                  {trip.costs && <a href="#day-cost" className="kind-cost"><BlockIcon kind="cost" size={16} />{t('trip.costs')}</a>}
                  {showGems.length > 0 && <a href="#day-gems" className="kind-gems"><BlockIcon kind="gems" size={16} />{t('trip.gemsCount', { count: showGems.length })}</a>}
                  <a href="#day-plan" className="kind-plan"><BlockIcon kind="plan" size={16} />{t('trip.theDay')}</a>
                  <a href="#day-sleep" className="kind-sleep"><BlockIcon kind="sleep" size={16} />{t('trip.sleep')}</a>
                </nav>

                <DayBlock
                  flat
                  kind="drive"
                  id="day-drive"
                  title={onRoad ? t('trip.theDrive') : t('trip.dayOrder')}
                  meta={onRoad && dayKm > 0 ? `${formatNumber(Math.round(dayKm))} km · ${hoursLabel(dayHours)}` : undefined}
                >
                  <ol className="tl" aria-label={t('trip.dayOrder')}>
                    {steps.map((s) => (
                      <li key={s.key}>
                        <span className="tl-when">{s.when}</span>
                        <span className={`tl-dot ${s.gem ? 'is-gem' : ''}`} aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="tl-what">{s.what}</span>
                          {s.text && <span className="tl-text">{s.text}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                </DayBlock>

                {trip.costs && (
                  <DayCosts
                    flat
                    day={activeDay}
                    costs={trip.costs}
                    fromLeg={fromIdx}
                    toLeg={toIdx}
                    withNight={activeDay < dayCount}
                    vehicle={planner?.vehicle}
                    stay={picked[activeDay] ? (picked[activeDay].type === 'airbnb' ? 'holiday_home' : picked[activeDay].type === 'campsite' ? 'campsite' : 'hotel') : stayTypes[0]}
                    night={picked[activeDay]?.pricePerNight}
                  />
                )}

                <div className="trip-actions">
                  {(onRoad || showGems.length > 0) && (
                    <a href={dayMapsUrl} target="_blank" rel="noopener noreferrer" className="btn-day">
                      {t('trip.startDay')}<span className="sr-only">{`: ${t('trip.navigate')}`}</span>
                    </a>
                  )}
                  {onRoad && legTo?.latitude && legTo?.longitude && (
                    <a href={`https://waze.com/ul?ll=${legTo.latitude},${legTo.longitude}&navigate=yes`} target="_blank" rel="noopener noreferrer" className="btn-day-alt">Waze</a>
                  )}
                  {!lastDay && <a href="#day-sleep" className="btn-day-alt">{t('trip.chooseSleep')}</a>}
                </div>
              </div>

              {mapInPlan && <div className="trip-map-inline">{mapBlock}</div>}

              {(showGems.length > 0 || (canEdit && hiddenIds.length > 0)) && (
                <DayBlock kind="gems" id="day-gems" title={t('trip.gemsOnTheWay')} meta={t('trip.checkedOnGoogle')}>
                  {showGems.length > 0 && (
                    <div>
                      {(kindOptions.length > 1 || whoOptions.length > 0) && (
                        <div className="mb-16 grid gap-8" aria-label={t('trip.filterGems')}>
                          <div className="flex flex-wrap gap-6">
                            {[...kindOptions.map((k) => ['kind', k, GEM_KIND[k]] as const), ...whoOptions.map((a) => ['who', a, AUDIENCE[a]] as const)].map(([group, value, label]) => {
                              const on = (group === 'kind' ? kindFilter : whoFilter).includes(value);
                              return (
                                <button
                                  key={`${group}-${value}`}
                                  type="button"
                                  aria-pressed={on}
                                  disabled={!isPremium}
                                  onClick={() => (group === 'kind' ? setKindFilter : setWhoFilter)((f) => (on ? f.filter((x) => x !== value) : [...f, value]))}
                                  className={`gem-filter ${on ? 'is-on' : ''}`}
                                >
                                  {t(label)}
                                </button>
                              );
                            })}
                          </div>
                          {!isPremium && <a href="#trip-pass" className="text-[15px] text-ink">{t('trip.filterWithPass')}</a>}
                        </div>
                      )}
                      {shownGems.length === 0 && (
                        <p className="text-[16px] text-muted">
                          {t('trip.noGemsLike')}{' '}
                          <button type="button" className="text-ink underline" onClick={() => { setKindFilter([]); setWhoFilter([]); }}>{t('trip.clearFilters')}</button>
                        </p>
                      )}
                      <ul className="grid gap-12 p-0 sm:grid-cols-2" style={{ listStyle: 'none' }}>
                        {shownGems.map((g) => (
                          <li key={g.placeId ?? g.name} className="grid content-start gap-4 rounded-[18px] border border-rule bg-paper p-16">
                            {/* A photo that fails to load goes away with its credit, never a broken image (22 Dec). */}
                            <TripPhoto src={g.photoUrl} alt={g.name} width={640} height={400} className="mb-8 aspect-[16/10] w-full rounded-[12px] object-cover" credit={g.photoUrl ? <PhotoCredit src={g.photoUrl} by={g.photoAttribution} source={g.photoCredit} /> : null} />
                            <span className="flex flex-wrap gap-6">
                              {GEM_KIND[g.category] && <span className="gem-chip">{t(GEM_KIND[g.category])}</span>}
                              {(g.audience ?? []).map((a) => <span key={a} className="gem-chip gem-chip-who">{AUDIENCE[a] ? t(AUDIENCE[a]) : a}</span>)}
                            </span>
                            <span className="font-home text-[22px] text-ink" style={{ fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 }}>{g.name}</span>
                            <GemProof placeId={g.placeId} rating={g.rating} reviews={g.reviews} />
                            {g.placeId && <GemVerdict ratings={gemRatings[g.placeId]} />}
                            {/* Real gems carry their rating as the description: the proof line already says it. */}
                            {!(g.rating && g.description?.startsWith('Rated ')) && <span>{g.description}</span>}
                            {g.address && <span className="text-[16px] text-muted">{g.address}</span>}
                            <a className="text-[17px] text-ink" href={g.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${g.latitude},${g.longitude}`} target="_blank" rel="noopener noreferrer">
                              {t('trip.openInMaps')}
                            </a>
                            {g.placeId && (
                              <Link
                                className="text-[17px] text-ink"
                                to={`/community/post?${new URLSearchParams({ placeId: g.placeId, name: g.name, lat: String(g.latitude), lng: String(g.longitude), address: g.address ?? '' })}`}
                              >
                                {t('trip.postPhoto')}
                              </Link>
                            )}
                            {trip.tripId && g.placeId && (
                              <GemRating tripId={trip.tripId} gem={{ placeId: g.placeId, name: g.name }} ratings={gemRatings[g.placeId]} onSaved={ratingSaved} />
                            )}
                            {canEdit && g.placeId && (
                              <button type="button" disabled={saving} aria-label={t('trip.hideGem', { name: g.name })} onClick={() => void change({ type: 'hideGem', placeId: g.placeId! })} className="min-h-[48px] justify-self-start text-[17px] text-muted underline">
                                {t('trip.hide')}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {trip.tripId && showGems.length > 0 && <OnTheRoad tripId={trip.tripId} gems={showGems} signedIn={!!getAuthToken()} onCollected={reloadRatings} />}

                  {canEdit && hiddenIds.length > 0 && (
                    <button type="button" disabled={saving} onClick={() => hiddenIds.reduce((p, id) => p.then(() => change({ type: 'showGem', placeId: id })), Promise.resolve())} className="mt-12 min-h-[48px] text-[17px] text-ink underline">
                      {t('trip.showHidden', { count: hiddenIds.length })}
                    </button>
                  )}
                </DayBlock>
              )}

              {/* The Trip pass right where the locked gems are (10 Dec): how many wait on this route, and the pass.
                  A trip planned without gems gets it too, for the cheapest route and the PDF (launch review, 16 Dec). */}
              {!isPremium && (
                <section id="trip-pass" className="trip-pass theme-night" aria-labelledby="trip-pass-head">
                  <h3 id="trip-pass-head" className="trip-pass-title">{!gemsOn ? t('trip.passPlainTitle') : lockedGems > 0 ? t('trip.gemsWaiting', { count: lockedGems }) : t('trip.everyGemPlus')}</h3>
                  <p className="mt-4 text-home-soft">{t(gemsOn ? 'trip.passBody' : 'trip.passPlainBody')}</p>
                  {gemsOn && lockedGems > 0 && <LockedGems gems={trip.lockedTeasers ?? []} kinds={GEM_KIND} />}
                  {passWaiting && <p className="mt-8 text-[16px] text-home-soft" role="status">{t('trip.passPaid')}</p>}
                  <div className="mt-16 grid gap-8 sm:max-w-[440px]">
                    {giftPasses > 0 && trip.tripId && (
                      <Button variant="primary" disabled={passBusy} onClick={() => void spendGiftPass()}>{t('gift.usePass')}</Button>
                    )}
                    {giftPasses > 0 && <p className="text-[15px] text-home-soft">{t('gift.passesLeft', { count: giftPasses })}</p>}
                    {/* Always active (25 Dec): the click opens the consent step; nothing is sent before the tick there. */}
                    <Button variant={giftPasses > 0 ? 'secondary' : 'primary'} disabled={passBusy} onClick={() => { setPassError(null); setPassStep(true); }} aria-label={t('trip.passLabel', { price: formatMoney(4.99) })}>
                      {passBusy ? t('trip.openingCheckout') : t('trip.passFor', { price: formatMoney(4.99) })}
                    </Button>
                    {/* Said at the button itself (2 Jan): 7 opened the offer in a week, nobody went on to pay. */}
                    <p className="text-[15px] text-home-soft">{t('trip.passOnce')}</p>
                    <Link to="/pricing" className="btn-header no-underline">{t('trip.seePlus')}</Link>
                  </div>
                  {passError && !passStep && <p className="mt-8 text-[16px] text-home-soft" role="status">{passError}</p>}
                  {!asking && <FunnelSeen targetId="trip-pass" product="trip_pass" k={trip.tripId} onSeen={() => setPaywallSeen(true)} />}
                </section>
              )}

              <DayBlock kind="plan" id="day-plan" title={t('trip.theDay')}>
                {!day && planning && (
                  <p className="text-[17px] text-muted" role="status">{t('trip.writingDay', { n: activeDay })}</p>
                )}
                {!day && !planning && failedDays.includes(activeDay) && (
                  <div role="alert">
                    <p className="text-[17px]">{t('trip.dayFailed', { n: activeDay })}</p>
                    {canEdit && (
                      <button type="button" onClick={() => void retry()} className="btn-primary mt-12">{t('trip.tryAgain')}</button>
                    )}
                  </div>
                )}
                {day && (
                  <div>
                    <ol className="p-0" style={{ listStyle: 'none' }}>
                      {(['morning', 'afternoon', 'evening'] as const).filter((s) => day[s]).map((s) => (
                        <li key={s} className="grid grid-cols-[80px_minmax(0,1fr)] gap-12 border-t border-rule py-16 first:border-t-0 first:pt-0 sm:grid-cols-[96px_minmax(0,1fr)] sm:gap-16">
                          <span className="text-[16px] text-muted">{day[s].time || t(`trip.slot.${s}`)}</span>
                          <span>
                            <span className="block text-ink" style={{ fontWeight: 500 }}>{day[s].activity}</span>
                            <span className="block">{day[s].description}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <a href={go(`https://www.getyourguide.com/s/?q=${encodeURIComponent(sleepTown)}`)} target="_blank" rel="noopener noreferrer sponsored" className="inline-block text-[17px] text-ink">
                  {t('trip.thingsToDo', { town: sleepTown })}
                </a>
                <a href={go(`https://www.tiqets.com/en/search?q=${encodeURIComponent(sleepTown)}`)} target="_blank" rel="noopener noreferrer sponsored" className="block text-[17px] text-ink">
                  {t('trip.tickets', { town: sleepTown })}
                </a>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`hiking trails near ${sleepTown}`)}`} target="_blank" rel="noopener noreferrer" className="block text-[17px] text-ink">
                  {t('trip.walks', { town: sleepTown })}
                </a>
              </DayBlock>

              <DayBlock kind="sleep" id="day-sleep" title={t('trip.sleepIn', { town: sleepTown })}>
                {picked[activeDay] && <p className="mt-6">{t('trip.yourChoice', { name: picked[activeDay].name })}</p>}
                {tonight.length > 0 && (
                  <ul aria-label={t('trip.staysTonight')} className="mt-16 grid gap-12 p-0" style={{ listStyle: 'none' }}>
                    {tonight.map((o) => (
                      <StayRow key={o.id} stay={o} go={go} />
                    ))}
                  </ul>
                )}
                {tonight.length > 0 && <p className="mt-8 text-[15px] text-muted">{t('trip.pricesNote')}</p>}
                <div className="mt-16 flex flex-wrap gap-12">
                  {stayTypes.map((s) => (
                    <a key={s} href={go(stayUrl(s, sleepTown, checkin, checkout, travellers))} target="_blank" rel="noopener noreferrer sponsored" className="btn-header no-underline">
                      {t(`stay.${s}`)}
                    </a>
                  ))}
                  <Button variant="primary" onClick={() => setStaysOpen(true)}>{tonight.length ? t('trip.moreStays') : t('trip.staysNearby')}</Button>
                </div>
                {stayTypes.includes('campsite') && pitchupSlug && (
                  <a href={go(`https://www.pitchup.com/campsites/${pitchupSlug}/`)} target="_blank" rel="noopener noreferrer sponsored" className="mt-12 inline-block text-[17px] text-ink">
                    {t('trip.pitchup', { country: countryName(nightCountry!) })}
                  </a>
                )}
                {canEdit && (
                  <div className="mt-20 grid gap-12 border-t border-rule pt-16 sm:grid-cols-2">
                    <label className="flex flex-col gap-[6px] text-[16px] text-muted" style={{ fontWeight: 500 }}>
                      {t('trip.moveStop')}
                      <select
                        disabled={saving}
                        value={toIdx}
                        onChange={(e) => void change({ type: 'night', day: activeDay, stopIndex: Number(e.target.value) })}
                        className="h-[52px] rounded-input border border-rule bg-paper px-12 text-[18px] text-ink"
                      >
                        {stops.map((st, i) => (i === 0 ? null : <option key={`${st.location}-${i}`} value={i}>{town(st.location)}</option>))}
                      </select>
                    </label>
                    <Button type="button" disabled={saving || dayCount >= 30} className="self-end" onClick={() => void change({ type: 'restDay', afterDay: activeDay })}>
                      {t('trip.addRestDay')}
                    </Button>
                  </div>
                )}
                {editError && <p className="mt-12 text-error" role="alert">{editError}</p>}
                {saving && <p className="mt-12 text-[16px] text-muted" role="status">{t('trip.saving')}</p>}
              </DayBlock>
            </section>

            {hero && <div className="mt-24">{tripActions}</div>}

            {/* Partners after the day plan, never above the traveller's gems: the rental (big when planned with one), data, insurance. */}
            {rental && <RentalBlock plan={rental} go={go} />}
            <div className="mt-24 grid gap-16">
              {roamingOut.length > 0 && (
                <Panel>
                  <h3 className="font-display text-[24px] text-ink" style={head}>{t('trip.mobileData')}</h3>
                  <p className="mt-6">{t('trip.roaming', { countries: roamingOut.join(', ') })}</p>
                  <a href={go('https://www.airalo.com/')} target="_blank" rel="noopener noreferrer sponsored" className="btn-header mt-16 w-full no-underline">{t('trip.esim')}</a>
                </Panel>
              )}
              <Panel>
                <h3 className="font-display text-[24px] text-ink" style={head}>{t('trip.insurance')}</h3>
                <p className="mt-6">{t('trip.insuranceText')}</p>
                <a href={go('https://safetywing.com/nomad-insurance')} target="_blank" rel="noopener noreferrer sponsored" className="btn-header mt-16 w-full no-underline">{t('trip.insuranceButton')}</a>
              </Panel>
              {trip.tripId && <ExplorerGems tripId={trip.tripId} />}
            </div>
            {/* Honest about how the plan is made, and about partner links (30 Nov). */}
            <p className="mt-24 max-w-[65ch] border-t border-rule pt-16 text-[15px] text-muted">{t(gemsOn ? 'trip.aiNote' : 'trip.aiNotePlain')} {t('trip.partnerNote')}</p>
          </div>
        </div>
      </div>

      <Modal isOpen={staysOpen} title={t('trip.staysIn', { town: sleepTown })} onClose={() => setStaysOpen(false)}>
        {staysLoading ? (
          <div className="flex justify-center py-40"><LoadingSpinner size={28} /></div>
        ) : accommodations.length === 0 ? (
          <p className="py-24 text-center">{t('trip.noStays')}</p>
        ) : (
          <div className="mt-12 grid max-h-[60vh] gap-12 overflow-y-auto sm:grid-cols-2">
            {accommodations.map((a) => (
              <AccommodationCard
                key={a.id}
                accommodation={a}
                selected={picked[activeDay]?.id === a.id}
                onSelect={(acc) => {
                  setPicked((p) => ({ ...p, [activeDay]: acc }));
                  setStaysOpen(false);
                }}
              />
            ))}
          </div>
        )}
      </Modal>

      {/* The discount popup (24 Dec): 2 minutes on this page after its paywall was seen, half the visitors, once. */}
      <OfferPopup plus={isPremium} paywallSeen={paywallSeen && !passStep} lockedGems={lockedGems} gemsOn={gemsOn} />

      {/* The Trip pass consent step (25 Dec): the same sentence and unticked box, after the click on the buy button.
          offer_open is counted on the tick, as before. While it is open the discount popup waits. */}
      {!isPremium && (
        <ConsentStep
          open={passStep}
          id="consent-pass"
          summary={t('trip.passFor', { price: formatMoney(4.99) })}
          note={t('trip.passOnce')}
          checked={passAgree}
          onChange={(v) => { setPassAgree(v); if (v) trackFunnel('offer_open', 'trip_pass', trip.tripId); }}
          busy={passBusy}
          busyLabel={t('trip.openingCheckout')}
          error={passError}
          onContinue={() => void buyPass()}
          onClose={() => setPassStep(false)}
        />
      )}

      {/* The sticky Trip pass bar (25 Dec): only for a viewer with gems still locked on this trip (never Plus, a pass
          or a payment on its way); a tap scrolls to #trip-pass and counts as offer_open, like the consent tick. */}
      {!isPremium && !asking && gemsOn && !passWaiting && !passStep && (
        <PassBar targetId="trip-pass" lockedGems={lockedGems} price={formatMoney(4.99)} onTap={() => trackFunnel('offer_open', 'trip_pass', trip.tripId)} />
      )}
    </div>
  );
}
