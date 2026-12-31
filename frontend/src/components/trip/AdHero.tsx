import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AD_PLACES, PLAN_KEYS, ownVersionLink } from '@/lib/adTrip';
import { euros, tripTotal } from '@/lib/costs';
import { ignoreOwnScroll, trackFunnel } from '@/lib/funnel';
import { formatNumber } from '@/i18n/format';
import type { GeneratedTrip } from '@/types';

const town = (s?: string) => (s ?? '').split(',')[0].trim();

/** The day plan on a trip page opened from an ad: where the main button goes. */
export const DAYS_ID = 'trip-days';
/** A title longer than this takes two lines on a phone: the photo then gives up one line (styles .ad-hero.is-long). */
const LONG_TITLE = 31;
/** Shots whose subject sits in the lower half. */
const LOW = new Set(['story-braies', 'story-grindelwald']);

function Photo({ slug }: { slug: string }) {
  const src = (name: string) => `/ads/${slug}-${name}`;
  const phone = (ext: string) => `${src(`780.${ext}`)} 780w, ${src(`1170.${ext}`)} 1170w`;
  return (
    <picture>
      <source media="(min-width: 700px)" type="image/avif" srcSet={src('wide.avif')} />
      <source media="(min-width: 700px)" type="image/webp" srcSet={src('wide.webp')} />
      <source type="image/avif" srcSet={phone('avif')} sizes="100vw" />
      <source type="image/webp" srcSet={phone('webp')} sizes="100vw" />
      {/* sync: the server already painted this photo; the app's copy must not blink. React 18 wants the attribute in lower case. */}
      <img src={src('780.jpg')} alt={AD_PLACES[slug]} width={780} height={830} decoding="sync" {...{ fetchpriority: 'high' }} />
    </picture>
  );
}

/**
 * The first screen of a trip opened from its ad (26 Dec; of 265 paid visitors 22 stayed 10 seconds: they came from a
 * beautiful video and saw a text card and an empty map after 5 seconds). The place of the video, the route, the trip's
 * own numbers and one button to the days. The server writes this same markup into the page (backend/src/seo/adLanding.ts),
 * so it shows before any JavaScript: change both together, a test compares them.
 */
export function AdHero({ slug, trip }: { slug: string; trip: GeneratedTrip | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const key = trip?.tripId;

  // A tap before the app had started (the button is then a plain link) counts too.
  useEffect(() => {
    const w = window as { __adTap?: number };
    if (!key || !w.__adTap) return;
    delete w.__adTap;
    ignoreOwnScroll();
    trackFunnel('ad_days_tap', 'trip_pass', key);
  }, [key]);

  const from = town(trip?.stops?.[0]?.location);
  const to = town(trip?.stops && trip.stops.length > 1 ? trip.stops[trip.stops.length - 1]?.location : undefined) || town(trip?.destination);
  const title = trip ? t('adTrip.heroTitle', { from, to, days: trip.days }) : '';
  const gems = trip && (trip.planner?.gemsEnabled ?? true) ? (trip.hiddenGems ?? []).length + (trip.lockedGems ?? 0) : 0;

  function toDays(e: React.MouseEvent) {
    const days = document.getElementById(DAYS_ID);
    if (!days) return;
    // No history entry: the back button still leaves the page. Our own scroll is never "scrolled half".
    e.preventDefault();
    ignoreOwnScroll();
    const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    days.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    trackFunnel('ad_days_tap', 'trip_pass', key);
  }

  // 28 Dec: planning is the main thing again. While the ads opened the planner ~1% of the clicks became a trip; with
  // "See the 3 days" as the main button 0 of the ~750 after it did, and nobody tapped it. One tap plans at once.
  function plan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = new URLSearchParams();
    new FormData(e.currentTarget).forEach((v, k) => q.set(k, String(v).trim().slice(0, k === 'via' ? 700 : 120)));
    trackFunnel('ad_plan_tap', 'trip_pass', key);
    navigate(`/plan?${q}`, { state: { autoStart: true } });
  }
  const route = new URLSearchParams(trip ? ownVersionLink(trip).split('?')[1] : '');

  return (
    <section className={`ad-hero${title.length > LONG_TITLE ? ' is-long' : ''}${LOW.has(slug) ? ' is-low' : ''}`} aria-labelledby="ad-hero-title">
      <div className="ad-hero-photo">
        <Photo slug={slug} />
        <p className="ad-hero-tag">
          <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
          <span>{`${t('adTrip.label')}: ${AD_PLACES[slug]}`}</span>
        </p>
      </div>
      <div className="ad-hero-text">
        <h1 id="ad-hero-title" className="ad-hero-title">{title}</h1>
        {trip && (
          <>
            <ul className="ad-hero-stats">
              {trip.costs && <li><strong>{euros(tripTotal(trip.costs, trip.days))}</strong><span>{t('adTrip.cost')}</span></li>}
              {trip.totalDistance > 0 && <li><strong>{`${formatNumber(Math.round(trip.totalDistance))} km`}</strong><span>{t('adTrip.km')}</span></li>}
              {gems > 0 && <li><strong>{formatNumber(gems)}</strong><span>{t('adTrip.gems')}</span></li>}
            </ul>
            <form id="ad-plan" className="ad-hero-form" action="/plan" method="get" onSubmit={plan}>
              <label className="ad-hero-from">
                <span>{t('adTrip.start')}</span>
                <input name="from" defaultValue={route.get('from') ?? ''} maxLength={120} required autoComplete="off" enterKeyHint="go" />
              </label>
              {PLAN_KEYS.filter((k) => route.has(k)).map((k) => <input key={k} type="hidden" name={k} value={route.get(k)!} />)}
              <button type="submit" className="ad-hero-cta">{t('adTrip.planTo', { to })}</button>
            </form>
            <p className="ad-hero-links">
              <a href={`#${DAYS_ID}`} onClick={toDays}>{t('adTrip.seeDays', { days: trip.days })}</a>
              <a href="#keep-trip">{t('adTrip.email')}</a>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
