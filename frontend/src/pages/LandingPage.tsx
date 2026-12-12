import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { PRICE_EUR } from '@/hooks/usePurchaseEvent';
import { apiClient } from '@/lib/apiClient';
import { formatMoney, formatNumber } from '@/i18n/format';
import { HeroPlanner } from '@/components/home/HeroPlanner';
import { RouteMap } from '@/components/home/RouteMap';
import { DEMO, TRIP_PHOTOS } from '@/components/home/demoTrip';
import type { RoadTripCard } from './roads/roadTypes';

// The same edges as the header.
const wrap = 'mx-auto w-full max-w-[1240px] px-16 md:px-40';
const h2 = 'm-0 max-w-none font-home text-[clamp(34px,4.4vw,56px)] font-bold leading-[1.02] tracking-[-0.03em]';
const VEHICLE_CARDS = ['campervan', 'caravan', 'ev', 'car'] as const;

// Every photo sits in a card a third of the page wide from 768 px (max 1240 px, 40 px edges, 20 px gaps) and full
// width below; the browser picks the smallest width that is still sharp (12 Dec: 480 and 800 px beside the 1200 px).
const PHOTO_SIZES = '(min-width: 1240px) 374px, (min-width: 768px) calc((100vw - 120px) / 3), calc(100vw - 32px)';
const Photo = ({ name, alt, className }: { name: string; alt: string; className: string }) => (
  <img
    src={`/photos/${name}.webp`}
    srcSet={`/photos/${name}-480.webp 480w, /photos/${name}-800.webp 800w, /photos/${name}.webp 1200w`}
    sizes={PHOTO_SIZES}
    alt={alt} width={1200} height={800} loading="lazy" decoding="async" className={`w-full object-cover ${className}`}
  />
);

/** The homepage: the planner in the hero, one real plan shown in full, the costs, the checks, the prices. */
export function LandingPage() {
  usePageTitle();
  const { t, i18n } = useTranslation();
  const [trips, setTrips] = useState<RoadTripCard[]>([]);
  const whole = (eur: number) => formatMoney(eur, undefined, { whole: true });
  const hm = (h: number, m: string) => t('home2.hm', { h, m });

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

  // The ground behind the page (overscroll, the phone's safe areas) is night too while the homepage is open.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.background;
    root.style.background = 'var(--home-ground)';
    return () => {
      root.style.background = before;
    };
  }, []);

  return (
    <div className="home bg-home-ground text-[17px] leading-[1.5] text-home-cream">
      {/* Hero: the promise, the planner, the example route */}
      <section className={`${wrap} grid items-center gap-40 pb-56 pt-32 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-[48px] lg:pb-72 lg:pt-40`}>
        <div className="min-w-0">
          <p className="mb-20 text-[14px] uppercase tracking-[0.14em] text-home-mint">{t('home2.eyebrow')}</p>
          <h1 className="m-0 max-w-none font-home text-[clamp(40px,5.2vw,72px)] font-bold leading-[0.98] tracking-[-0.035em] text-home-cream">
            {t('home2.title')} <span className="text-home-gold">{t('home2.titleAccent')}</span>
          </h1>
          <p className="mt-24 max-w-[34em] text-[19px] text-home-soft sm:text-[20px]">{t('home2.lead')}</p>
          <HeroPlanner />
          <p className="mt-12 text-[15px] text-home-muted">{t('home2.formNote')}</p>
        </div>
        <RouteMap />
      </section>

      {/* One real plan, day by day */}
      <section className="home-light bg-home-cream text-home-ground" aria-labelledby="home-days">
        <div className={`${wrap} py-72 lg:py-[88px]`}>
          <h2 id="home-days" className={`${h2} !max-w-[16em] text-home-ground`}>{t('home2.daysTitle')}</h2>
          <p className="mb-40 mt-16 max-w-[40em] text-[19px] text-home-ink-soft">{t('home2.daysLead')}</p>
          <ol className="m-0 grid list-none gap-20 p-0 md:grid-cols-3">
            {DEMO.days.map((d, i) => (
              <li key={d.photo} className="flex flex-col overflow-hidden rounded-[24px] border border-home-sand-2 bg-home-cream-2">
                <Photo name={d.photo} alt={t(`home2.day${i + 1}Alt`)} className="aspect-[16/10]" />
                <div className="flex flex-col gap-12 p-20 sm:p-24">
                  <p className="text-[13px] uppercase tracking-[0.12em] text-home-teal" style={{ fontWeight: 600 }}>{t('home2.dayN', { n: i + 1 })}</p>
                  <h3 className="m-0 max-w-none font-home text-[26px] font-bold leading-[1.1] tracking-[-0.02em] text-home-ground sm:text-[28px]">
                    {'from' in d ? t('home2.routeTo', { from: d.from, to: d.to }) : t('home2.dayIn', { place: d.to })}
                  </h3>
                  <p className="flex flex-wrap gap-8 text-[15px]">
                    <span className="num rounded-full bg-home-ground px-12 py-[6px] text-home-cream">
                      {d.km ? `${formatNumber(d.km)} km · ${hm(d.h, d.m)}` : t('home2.noDriving')}
                    </span>
                    <span className="num rounded-full bg-home-gold-soft px-12 py-[6px]" style={{ fontWeight: 600 }}>
                      {d.km ? t('home2.costToday', { price: whole(d.eur) }) : t('home2.costNone', { price: whole(0) })}
                    </span>
                  </p>
                  <p className="border-t border-home-sand-2 pt-12">
                    <span style={{ fontWeight: 600 }}>{t('home2.gemOnTheWay')}</span> {t(`home2.day${i + 1}Gem`)}
                  </p>
                  <p className="text-home-ink-soft">{t(`home2.day${i + 1}Night`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The costs */}
      <section className={`${wrap} grid items-center gap-40 py-72 lg:grid-cols-2 lg:gap-56 lg:py-[96px]`} aria-labelledby="home-costs">
        <div className="min-w-0">
          <h2 id="home-costs" className={`${h2} text-home-cream`}>{t('home2.costsTitle')}</h2>
          <p className="mt-20 max-w-[30em] text-[19px] text-home-soft">{t('home2.costsLead')}</p>
          <Link to="/costs" className="mt-20 inline-block text-home-mint" style={{ fontWeight: 600 }}>{t('home2.costsLink')}</Link>
        </div>
        <div className="min-w-0 rounded-[28px] border border-home-line bg-home-panel p-20 sm:p-[28px]">
          <p className="flex flex-wrap items-baseline justify-between gap-12">
            <span className="text-home-mint">{t('home2.costsTrip')}</span>
            <span className="num font-home text-[40px] font-bold leading-none text-home-gold">{whole(DEMO.total)}</span>
          </p>
          <div className="my-20 flex h-[18px] gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
            {DEMO.costs.map((c) => <div key={c.key} style={{ flex: c.eur, background: c.colour }} />)}
          </div>
          <dl className="m-0 grid gap-12 text-[18px]">
            {DEMO.costs.map((c) => (
              <div key={c.key} className="flex justify-between gap-12">
                <dt className="flex items-center gap-[10px]">
                  <span className="inline-block h-12 w-12 flex-none rounded-[3px]" style={{ background: c.colour }} aria-hidden="true" />
                  {t(`home2.cost_${c.key}`)}
                </dt>
                <dd className="num m-0">{whole(c.eur)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-20 rounded-[14px] bg-home-ground px-16 py-12 text-[16px] text-home-soft">
            {t('home2.tollFreeA')} <span className="text-home-gold" style={{ fontWeight: 600 }}>{t('home2.tollFreeB', { amount: whole(DEMO.tollFreeSaves) })}</span>{t('home2.tollFreeC', { time: hm(2, '10') })}
          </p>
        </div>
      </section>

      {/* Checked gems */}
      <section className="bg-home-panel" aria-labelledby="home-checks">
        <div className={`${wrap} py-72 lg:py-[96px]`}>
          <h2 id="home-checks" className={`${h2} text-home-cream`}>
            {t('home2.checksTitle')} <span className="text-home-gold">{t('home2.checksTitleAccent')}</span>
          </h2>
          <ol className="m-0 mt-40 grid list-none gap-20 p-0 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <li key={n} className="border-t-2 border-home-gold pt-16">
                <h3 className="m-0 max-w-none font-home text-[24px] font-bold leading-[1.15] tracking-[-0.01em] text-home-cream">{t(`home2.check${n}Title`)}</h3>
                <p className="mt-8 text-home-soft">{t(`home2.check${n}Body`)}</p>
              </li>
            ))}
          </ol>
          <ul className="m-0 mt-[48px] grid list-none gap-20 p-0 md:grid-cols-3">
            {DEMO.gemCards.map((g, i) => (
              <li key={g.photo} className="overflow-hidden rounded-[24px] border border-home-line bg-home-ground">
                <Photo name={g.photo} alt={t(`home2.gem${i + 1}Alt`)} className="aspect-[4/3]" />
                <div className="p-20">
                  <h3 className="m-0 max-w-none font-home text-[22px] font-bold leading-[1.15] tracking-[-0.01em] text-home-cream">{t(`home2.gem${i + 1}Name`)}</h3>
                  <p className="mt-8 text-[15px] text-home-mint">{t(`home2.gem${i + 1}Meta`)}</p>
                  <p className="num mt-12 inline-block rounded-full bg-home-gold px-12 py-4 text-[14px] text-home-ground" style={{ fontWeight: 600 }}>
                    {t('home2.onGoogle', { rating: formatNumber(g.rating) })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Vehicles */}
      <section className={`${wrap} py-72 lg:py-[96px]`} aria-labelledby="home-vehicles">
        <h2 id="home-vehicles" className={`${h2} mb-40 !max-w-[14em] text-home-cream`}>{t('home2.vehiclesTitle')}</h2>
        <ul className="m-0 grid list-none gap-16 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {VEHICLE_CARDS.map((v) => (
            <li key={v} className="rounded-[24px] bg-home-panel p-24">
              <h3 className="m-0 max-w-none font-home text-[26px] font-bold leading-[1.1] tracking-[-0.01em] text-home-gold">{t(`vehicle.${v}`)}</h3>
              <p className="mt-[10px] text-home-soft">{t(`home2.vehicle_${v}`)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Ready-made road trips */}
      <section className="home-light bg-home-cream text-home-ground" aria-labelledby="home-trips">
        <div className={`${wrap} py-72 lg:py-[88px]`}>
          <div className="mb-32 flex flex-wrap items-end justify-between gap-16">
            <h2 id="home-trips" className={`${h2} text-home-ground`}>{t('home2.tripsTitle')}</h2>
            <Link to="/road-trips" className="text-home-teal" style={{ fontWeight: 600 }}>{t('home2.tripsAll')}</Link>
          </div>
          {trips.length > 0 && (
            <ul className="m-0 grid list-none gap-20 p-0 md:grid-cols-3">
              {trips.map((x) => (
                <li key={x.slug} className="flex">
                  <Link to={`/road-trips/${x.slug}`} className="flex w-full flex-col overflow-hidden rounded-[24px] border border-home-sand-2 bg-home-cream-2 text-home-ground no-underline">
                    {TRIP_PHOTOS[x.slug] ? (
                      <Photo name={TRIP_PHOTOS[x.slug]} alt="" className="aspect-[4/3]" />
                    ) : (
                      <div className="aspect-[4/3] w-full bg-home-sand-2" aria-hidden="true" />
                    )}
                    <div className="flex-1 p-20">
                      <p className="num text-[14px] text-home-teal" style={{ fontWeight: 600 }}>
                        {t('rt.days', { count: x.days })} · {formatNumber(x.km)} km · {t(`vehicle.${x.vehicle}`).toLowerCase()}
                      </p>
                      <h3 className="m-0 mt-4 max-w-none font-home text-[24px] font-bold leading-[1.1] tracking-[-0.01em] text-home-ground" style={{ hyphens: 'manual' }}>{x.title}</h3>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Prices and the last call */}
      <section className={`${wrap} py-72 lg:py-[96px]`} aria-labelledby="home-pricing">
        <div className="mb-40 flex flex-wrap items-end justify-between gap-16">
          <h2 id="home-pricing" className={`${h2} text-home-cream`}>{t('home2.pricingTitle')}</h2>
          <Link to="/pricing" className="text-home-mint" style={{ fontWeight: 600 }}>{t('home2.pricingLink')}</Link>
        </div>
        <ul className="m-0 grid list-none gap-20 p-0 md:grid-cols-3">
          <li className="rounded-[24px] bg-home-panel p-24 sm:p-[28px]">
            <h3 className="m-0 max-w-none font-body text-[17px] font-normal tracking-normal text-home-mint">{t('pricing.free')}</h3>
            <p className="num font-home text-[44px] font-bold leading-[1.2] text-home-cream">{whole(0)}</p>
            <p className="mt-8 text-home-soft">{t('home2.priceFree')}</p>
          </li>
          <li className="rounded-[24px] bg-home-gold p-24 text-home-ground sm:p-[28px]">
            <h3 className="m-0 max-w-none font-body text-[17px] tracking-normal text-home-ground" style={{ fontWeight: 600 }}>Trip pass</h3>
            <p className="num font-home text-[44px] font-bold leading-[1.2]">{formatMoney(PRICE_EUR.tripPass)}</p>
            <p className="mt-8">{t('home2.pricePass')}</p>
          </li>
          <li className="rounded-[24px] bg-home-panel p-24 sm:p-[28px]">
            <h3 className="m-0 max-w-none font-body text-[17px] font-normal tracking-normal text-home-mint">Plus</h3>
            <p className="font-home text-[44px] font-bold leading-[1.2] text-home-cream">
              <span className="num">{whole(PRICE_EUR.plusMonthly)}</span> <span className="font-body text-[18px]" style={{ fontWeight: 500 }}>{t('pricing.aMonth')}</span>
            </p>
            <p className="mt-8 text-home-soft">{t('home2.pricePlus')}</p>
          </li>
        </ul>
        <div className="mt-72 text-center">
          <h2 className="m-0 mx-auto max-w-none font-home text-[clamp(38px,5.6vw,76px)] font-bold leading-none tracking-[-0.035em] text-home-cream">{t('home2.ctaTitle')}</h2>
          <a href="#plan" className="mt-[28px] inline-flex min-h-[56px] items-center rounded-full bg-home-gold px-32 text-[19px] text-home-ground no-underline" style={{ fontWeight: 600 }}>
            {t('home2.cta')}
          </a>
        </div>
      </section>
    </div>
  );
}
