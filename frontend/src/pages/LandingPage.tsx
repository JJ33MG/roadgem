import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { PRICE_EUR } from '@/hooks/usePurchaseEvent';
import { apiClient } from '@/lib/apiClient';
import { formatMoney, formatNumber, midSentence } from '@/i18n/format';
import { HeroPlanner } from '@/components/home/HeroPlanner';
import { DEMO, TRIP_PHOTOS } from '@/components/home/demoTrip';
import { STEPS, createClock, meterAt, type TripSource } from '@/components/home/story';
import type { FocusBox } from '@/components/home/StoryMap';
import '@/components/home/home.css';
import type { RoadTripCard } from './roads/roadTypes';

// The map and its geography load after the first paint (about 35 kB), on every device.
const StoryMap = lazy(() => import('@/components/home/StoryMap'));

const VEHICLE_CARDS = ['campervan', 'caravan', 'ev', 'car'] as const;
const HEADER = 73; // the sticky header's height: the map is framed below it

// Photo widths per place on the page (12 Dec: 480, 800 and 1200 px files; the browser picks the smallest sharp one).
const SIZES = {
  day: '(min-width: 640px) 560px, calc(100vw - 82px)',
  third: '(min-width: 1240px) 374px, (min-width: 768px) calc((100vw - 120px) / 3), calc(100vw - 32px)',
};
const Photo = ({ name, alt, className, sizes }: { name: string; alt: string; className: string; sizes: string }) => (
  <img
    src={`/photos/${name}.webp`}
    srcSet={`/photos/${name}-480.webp 480w, /photos/${name}-800.webp 800w, /photos/${name}.webp 1200w`}
    sizes={sizes}
    alt={alt} width={1200} height={800} loading="lazy" decoding="async" className={`block w-full object-cover ${className}`}
  />
);

/** The scrolled story on wide screens with motion; phones and reduced motion get the same panels, still. */
function useScrollStory() {
  const query = '(min-width: 900px) and (prefers-reduced-motion: no-preference)';
  const [on, setOn] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const change = () => setOn(mq.matches);
    mq.addEventListener?.('change', change);
    return () => mq.removeEventListener?.('change', change);
  }, []);
  return on;
}

/** The map frames the road to the right of the panel column, below the header, above the trip computer. */
const scrollFocus = (w: number, h: number): FocusBox => {
  const edge = Math.max(16, (w - 1240) / 2 + 40);
  const left = edge + Math.min(500, w * 0.4) + 40;
  const top = HEADER + 20, bottom = h - 230;
  return { x: left + (w - left) / 2, y: (top + bottom) / 2, size: Math.max(200, Math.min(w - left - 40, bottom - top)) };
};
const stillFocus = (w: number, h: number): FocusBox => ({ x: w / 2, y: h / 2, size: Math.min(w, h) * 0.92 });

/** The trip computer: kilometres, hours at the wheel and euros, counted as the route draws. Decoration for eyes only:
 * every figure is in the panels as text. */
function TripMeter({ source }: { source: TripSource }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDListElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const [km, time, eur] = [...el.querySelectorAll('dd')];
    let prev = '';
    const paint = (T: number) => {
      const v = meterAt(T);
      const key = `${v.km}|${v.h}${v.m}|${v.eur}`;
      el.dataset.on = String(T > 0.2);
      if (key === prev) return;
      prev = key;
      km.textContent = `${formatNumber(v.km)} km`;
      time.textContent = t('home2.hm', { h: v.h, m: v.m });
      eur.textContent = formatMoney(v.eur, undefined, { whole: true });
    };
    paint(source.get());
    return source.on(paint);
  }, [source, t]);
  return (
    <div className="hm-instrument">
      <Legend />
      <dl ref={ref} className="hm-meter" data-on="false" aria-hidden="true">
        <dt>{t('home3.driven')}</dt><dt>{t('home3.wheel')}</dt><dt>{t('home3.spent')}</dt>
        <dd>0 km</dd><dd>{t('home2.hm', { h: 0, m: '00' })}</dd><dd className="spent">{formatMoney(0, undefined, { whole: true })}</dd>
      </dl>
    </div>
  );
}

const GemMark = () => (
  <svg width="16" height="18" viewBox="-9 -10 18 20" aria-hidden="true"><path d="M0 -9 L8 0 L0 9 L-8 0 Z" fill="var(--hm-gem)" /></svg>
);

function Legend() {
  const { t } = useTranslation();
  return (
    <ul className="hm-legend m-0 list-none">
      <li><svg width="28" height="10" aria-hidden="true"><path d="M2 5 H26" stroke="var(--hm-route)" strokeWidth="5" strokeLinecap="round" /></svg>{t('home3.legendRoute')}</li>
      <li><svg width="28" height="18" viewBox="-14 -10 28 20" aria-hidden="true"><path d="M0 -8 L7 0 L0 8 L-7 0 Z" fill="var(--hm-gem)" /></svg>{t('home3.legendGem')}</li>
      <li><svg width="28" height="16" viewBox="-14 -8 28 16" aria-hidden="true"><rect x="-6" y="-6" width="12" height="12" rx="2" fill="var(--color-ink)" /></svg>{t('home3.legendNight')}</li>
    </ul>
  );
}

/** The homepage: the planner, one real plan driven across the map, the bill, the checks, the prices. */
export function LandingPage() {
  usePageTitle();
  const { t, i18n } = useTranslation();
  const [trips, setTrips] = useState<RoadTripCard[]>([]);
  const scroll = useScrollStory();
  const clock = useMemo(() => (scroll ? createClock() : null), [scroll]);
  const steps = useRef<(HTMLElement | null)[]>([]);
  const whole = (eur: number) => formatMoney(eur, undefined, { whole: true });
  const hm = (h: number, m: string) => t('home2.hm', { h, m });
  const gemNames = [t('home2.gem1Name'), t('home2.gem2Name'), t('home2.gem3Name')] as const;

  useEffect(() => {
    let live = true;
    apiClient
      .get<{ trips: RoadTripCard[] }>('/road-trips')
      .then((r) => live && setTrips(Array.isArray(r.data?.trips) ? r.data.trips.slice(0, 3) : []))
      .catch(() => live && setTrips([]));
    return () => {
      live = false;
    };
  }, [i18n.language]); // the trips come in the traveller's language

  // Story time from the panels: each one adds 1 while it passes the line at 80% of the screen height.
  useEffect(() => {
    if (!clock) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const line = window.innerHeight * 0.8;
      let T = 0;
      for (const el of steps.current) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        T += Math.min(1, Math.max(0, (line - r.top) / (r.height || 1)));
      }
      clock.set(Math.min(STEPS, T));
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      cancelAnimationFrame(raf);
      clock.stop();
    };
  }, [clock]);

  const stepRef = (i: number) => (el: HTMLElement | null) => { steps.current[i] = el; };
  const map = (source: TripSource | null) => (
    <Suspense fallback={null}>
      <StoryMap source={source} focus={source ? scrollFocus : stillFocus} gemNames={gemNames} label={t('home2.mapAlt')} />
    </Suspense>
  );

  return (
    <div className={`hm ${scroll ? 'hm-scroll' : 'hm-still'}`}>
      <div className="hm-story">
        {clock && (
          <div className="hm-stage">
            <div className="hm-stage-map">{map(clock)}</div>
            <TripMeter source={clock} />
          </div>
        )}

        <div className={`hm-track ${scroll ? '' : 'hm-wrap'}`}>
          {/* Hero: the promise and the planner */}
          <section className="hm-hero" aria-labelledby="home-title">
            <div className={scroll ? 'hm-sheet hm-hero-in' : ''}>
              <p className="mb-16 text-[17px] font-medium text-accent">{t('home2.eyebrow')}</p>
              <h1 id="home-title">{t('home2.title')} {t('home2.titleAccent')}</h1>
              <p className="hm-lead mt-20">{t('home2.lead')}</p>
              <HeroPlanner />
              <p className="mt-12 text-[16px] text-muted">{t('home2.formNote')}</p>
            </div>
            {scroll && <p className="hm-hint">{t('home3.scrollHint')}</p>}
          </section>

          {/* One real plan, driven day by day across the map */}
          <section aria-labelledby="home-days">
            <a href="#home-checks" className="hm-skip hm-link">{t('home3.skipStory')}</a>
            <div className={scroll ? 'hm-intro' : 'mt-8'}>
              <div className={scroll ? 'hm-sheet p-[26px]' : ''}>
                <h2 id="home-days">{t('home2.daysTitle')}</h2>
                <p className="mt-16 max-w-[34em]">{t('home2.daysLead')}</p>
              </div>
            </div>
            {!scroll && (
              <>
                <div className="hm-figure">{map(null)}</div>
                <div className="mt-12"><Legend /></div>
              </>
            )}
            <ol className="m-0 list-none p-0">
              {DEMO.days.map((d, i) => (
                <li key={d.photo} ref={stepRef(i)} className="hm-step">
                  <article className="hm-sheet hm-day">
                    <p className="hm-day-n">{t('home2.dayN', { n: i + 1 })}</p>
                    <h3 className="mt-4">{'from' in d ? t('home2.routeTo', { from: d.from, to: d.to }) : t('home2.dayIn', { place: d.to })}</h3>
                    <p className="hm-facts hm-num">
                      {d.km ? <span>{formatNumber(d.km)} km</span> : <span>{t('home2.noDriving')}</span>}
                      {d.km > 0 && <span>{hm(d.h, d.m)}</span>}
                      <span>{d.km ? t('home2.costToday', { price: whole(d.eur) }) : t('home2.costNone', { price: whole(0) })}</span>
                    </p>
                    <Photo name={d.photo} alt={t(`home2.day${i + 1}Alt`)} className="hm-photo" sizes={SIZES.day} />
                    <p className="hm-gemline">
                      <GemMark />
                      <span><span className="font-semibold text-ink">{t('home2.gemOnTheWay')}</span> {t(`home2.day${i + 1}Gem`)}</span>
                    </p>
                    <p className="mt-8 text-muted">{t(`home2.day${i + 1}Night`)}</p>
                  </article>
                </li>
              ))}
            </ol>
          </section>

          {/* The bill */}
          <section ref={stepRef(3)} className="hm-bill" aria-labelledby="home-costs">
            <div className="hm-sheet">
              <h2 id="home-costs">{t('home2.costsTitle')}</h2>
              <p className="mt-12">{t('home2.costsLead')}</p>
              <div className="hm-total">
                <span className="text-[17px] text-ink">{t('home2.costsTrip')}</span>
                <span className="hm-num">{whole(DEMO.total)}</span>
              </div>
              <div className="hm-bar" aria-hidden="true">
                {DEMO.costs.map((c) => <div key={c.key} style={{ flex: c.eur, background: BILL_COLOUR[c.key] }} />)}
              </div>
              <dl className="hm-costs">
                {DEMO.costs.map((c) => (
                  <div key={c.key}>
                    <dt><span className="hm-swatch" style={{ background: BILL_COLOUR[c.key] }} aria-hidden="true" />{t(`home2.cost_${c.key}`)}</dt>
                    <dd>{whole(c.eur)}</dd>
                  </div>
                ))}
              </dl>
              <p className="hm-tollfree">
                {t('home2.tollFreeA')} <strong className="text-ink">{t('home2.tollFreeB', { amount: whole(DEMO.tollFreeSaves) })}</strong>{t('home2.tollFreeC', { time: hm(DEMO.tollFreeHours, '00') })}
              </p>
              <Link to="/costs" className="hm-link mt-16 inline-block">{t('home2.costsLink')}</Link>
            </div>
          </section>
        </div>
      </div>

      {/* Checked gems */}
      <section id="home-checks" className="hm-band hm-section" aria-labelledby="home-checks-title">
        <div className="hm-wrap">
          <h2 id="home-checks-title" className="max-w-[16em]">{t('home2.checksTitle')} {t('home2.checksTitleAccent')}</h2>
          <ul className="hm-checks">
            {[1, 2, 3].map((n) => (
              <li key={n}>
                <span className="hm-box" aria-hidden="true">
                  <svg width="18" height="14" viewBox="0 0 18 14"><path d="M1.5 7.5 L6.5 12 L16.5 1.5" fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <h3>{t(`home2.check${n}Title`)}</h3>
                <p>{t(`home2.check${n}Body`)}</p>
              </li>
            ))}
          </ul>
          <ul className="hm-gems">
            {DEMO.gemCards.map((g, i) => (
              <li key={g.photo}>
                <Photo name={g.photo} alt={t(`home2.gem${i + 1}Alt`)} className="" sizes={SIZES.third} />
                <h3>{t(`home2.gem${i + 1}Name`)}</h3>
                <p className="hm-meta">{t(`home2.gem${i + 1}Meta`)}</p>
                <p className="hm-rating num">{t('home2.onGoogle', { rating: formatNumber(g.rating) })}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Vehicles */}
      <section className="hm-section" aria-labelledby="home-vehicles">
        <div className="hm-wrap">
          <h2 id="home-vehicles">{t('home2.vehiclesTitle')}</h2>
          <ul className="hm-vehicles">
            {VEHICLE_CARDS.map((v) => (
              <li key={v}>
                <h3>{t(`vehicle.${v}`)}</h3>
                <p>{t(`home2.vehicle_${v}`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Ready-made road trips */}
      <section className="hm-band hm-section" aria-labelledby="home-trips">
        <div className="hm-wrap">
          <div className="mb-32 flex flex-wrap items-end justify-between gap-16">
            <h2 id="home-trips">{t('home2.tripsTitle')}</h2>
            <Link to="/road-trips" className="hm-link">{t('home2.tripsAll')}</Link>
          </div>
          {trips.length > 0 && (
            <ul className="hm-trips">
              {trips.map((x) => (
                <li key={x.slug}>
                  <Link to={`/road-trips/${x.slug}`}>
                    {TRIP_PHOTOS[x.slug] ? (
                      <Photo name={TRIP_PHOTOS[x.slug]} alt="" className="" sizes={SIZES.third} />
                    ) : (
                      <div className="hm-noimg" aria-hidden="true" />
                    )}
                    <h3>{x.title}</h3>
                    <p className="hm-meta num">
                      {t('rt.days', { count: x.days })} · {formatNumber(x.km)} km · {midSentence(t(`vehicle.${x.vehicle}`))}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Prices, as the board at a toll gate */}
      <section className="hm-section" aria-labelledby="home-pricing">
        <div className="hm-wrap">
          <div className="flex flex-wrap items-end justify-between gap-16">
            <h2 id="home-pricing">{t('home2.pricingTitle')}</h2>
            <Link to="/pricing" className="hm-link">{t('home2.pricingLink')}</Link>
          </div>
          <div className="hm-tariff">
            <ul>
              <li>
                <h3>{t('pricing.free')}</h3>
                <p>{t('home2.priceFree')}</p>
                <p className="hm-num">{whole(0)}</p>
              </li>
              <li>
                <h3>Trip pass</h3>
                <p>{t('home2.pricePass')}</p>
                <p className="hm-num">{formatMoney(PRICE_EUR.tripPass)}</p>
              </li>
              <li>
                <h3>Plus</h3>
                <p>{t('home2.pricePlus')}</p>
                <p className="hm-num"><span>{whole(PRICE_EUR.plusMonthly)}</span><span className="per">{t('pricing.aMonth')}</span></p>
              </li>
            </ul>
          </div>
        </div>
        <div className="hm-end hm-wrap">
          <h2>{t('home2.ctaTitle')}</h2>
          <a href="#plan" className="hm-btn mt-32">{t('home2.cta')}</a>
        </div>
      </section>
    </div>
  );
}

const BILL_COLOUR: Record<string, string> = { diesel: 'var(--hm-route)', tolls: 'var(--hm-sign)', nights: 'var(--color-ink)' };
