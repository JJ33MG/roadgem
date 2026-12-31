import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { formatDate, formatMoney, formatNumber } from '@/i18n/format';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import type { CostRouteCard, CountryLink, RoadTripCard } from './roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

/** /road-trips: the ready-made trips. /costs: the cost pages. One component, two lists. */
export function RoadTripsPage({ list }: { list: 'trips' | 'costs' }) {
  const { t, i18n } = useTranslation();
  usePageTitle(list === 'trips' ? t('rt.title') : t('cp.title'));
  const [trips, setTrips] = useState<RoadTripCard[] | null>(null);
  const [updated, setUpdated] = useState('');
  const [routes, setRoutes] = useState<CostRouteCard[] | null>(null);
  const [countries, setCountries] = useState<CountryLink[]>([]);

  useEffect(() => {
    if (list === 'trips') apiClient.get<{ trips: RoadTripCard[]; updated?: string }>('/road-trips').then((r) => { setTrips(Array.isArray(r.data?.trips) ? r.data.trips : []); setUpdated(r.data?.updated ?? ''); }).catch(() => setTrips([]));
    else apiClient.get<{ routes: CostRouteCard[]; countries?: CountryLink[] }>('/road-costs').then((r) => {
      setRoutes(Array.isArray(r.data?.routes) ? r.data.routes : []);
      setCountries(Array.isArray(r.data?.countries) ? r.data.countries : []);
    }).catch(() => setRoutes([]));
  }, [list, i18n.language]); // the trips come in the traveller's language (x-lang)

  const loading = list === 'trips' ? trips === null : routes === null;
  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <h1 className="font-display text-[40px] leading-[1.05] text-ink md:text-[56px]" style={head}>{list === 'trips' ? t('rt.title') : t('cp.title')}</h1>
      <p className="mt-12 max-w-[56ch] text-[19px]">{list === 'trips' ? t('rt.lead') : t('cp.lead')}</p>
      {list === 'costs' && <Link to="/costs/calculator" className="btn-primary mt-24 min-h-[48px] no-underline">{t('cp.calc.open')}</Link>}
      {loading ? (
        <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>
      ) : list === 'trips' ? (
        <>
        <ul className="mt-32 grid gap-16 p-0 md:grid-cols-3" style={{ listStyle: 'none' }}>
          {trips!.map((x) => (
            <li key={x.slug} className="rounded-card border border-rule bg-paper p-24">
              <h2 className="text-[21px] leading-[1.2] text-ink" style={{ fontWeight: 500 }}><Link to={`/road-trips/${x.slug}`}>{x.title}</Link></h2>
              <p className="mt-8">{x.tagline}</p>
              <p className="mt-12 text-[16px] text-muted">{t('rt.days', { count: x.days })} · {t(`vehicle.${x.vehicle}`)} · {formatNumber(x.km)} km</p>
              <p className="mt-4 text-[16px] text-muted">{t('rt.wholeFrom', { price: formatMoney(x.wholeTrip, undefined, { whole: true }) })}</p>
            </li>
          ))}
        </ul>
        {/* What is and is not in the prices above (26 Dec): only what backend/src/costs really counts. */}
        {updated && (
          <section aria-labelledby="rt-includes" className="mt-56 max-w-[66ch]">
            <h2 id="rt-includes" className="font-display text-[26px] text-ink" style={head}>{t('rt.includes')}</h2>
            <ul className="mt-12 grid gap-8 pl-24">
              {['inFuel', 'inTolls', 'inVignettes', 'inNights'].map((k) => <li key={k}>{t(`rt.${k}`)}</li>)}
            </ul>
            <p className="mt-16">{t('rt.notIn')}</p>
            <p className="mt-12 text-[15px] text-muted">{t('rt.includesNote', { date: formatDate(updated) })} <Link to="/costs" className="underline underline-offset-4">{t('cp.title')}</Link></p>
          </section>
        )}
        </>
      ) : (
        <>
          {/* Grouped by the city the drive starts from (10 Dec: routes from twelve cities). */}
          {[...new Set(routes!.map((r) => r.from))].map((from) => {
            const group = routes!.filter((r) => r.from === from);
            return (
              <section key={from} aria-labelledby={`cp-from-${from}`} className="mt-32">
                <h2 id={`cp-from-${from}`} className="font-display text-[26px] text-ink" style={head}>{t('cp.from', { from: group[0].fromName ?? from })}</h2>
                <ul className="mt-8 grid gap-x-24 p-0 md:grid-cols-2" style={{ listStyle: 'none' }}>
                  {group.map((r) => (
                    <li key={r.slug} className="flex items-baseline justify-between gap-16 border-t border-rule py-12">
                      <Link to={`/costs/${r.slug}`} className="text-[19px] text-ink">{t('cp.route', { from: r.fromName ?? r.from, to: r.toName ?? r.to })}</Link>
                      <span className="num shrink-0 text-[16px] text-muted">{formatNumber(r.km)} km · {t('cp.byCar', { price: formatMoney(r.car, undefined, { whole: true }) })}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {countries.length > 0 && (
            <section aria-labelledby="cp-countries" className="mt-56">
              <h2 id="cp-countries" className="font-display text-[26px] text-ink" style={head}>{t('cp.countriesTitle')}</h2>
              <ul className="mt-12 flex flex-wrap gap-x-24 gap-y-8 p-0" style={{ listStyle: 'none' }}>
                {countries.map((c) => <li key={c.slug}><Link to={`/costs/country/${c.slug}`} className="text-[17px]">{c.name}</Link></li>)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
