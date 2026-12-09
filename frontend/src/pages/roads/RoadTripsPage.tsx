import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { formatMoney, formatNumber } from '@/i18n/format';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import type { CostRouteCard, RoadTripCard } from './roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

/** /road-trips: the ready-made trips. /costs: the cost pages. One component, two lists. */
export function RoadTripsPage({ list }: { list: 'trips' | 'costs' }) {
  const { t, i18n } = useTranslation();
  usePageTitle(list === 'trips' ? t('rt.title') : t('cp.title'));
  const [trips, setTrips] = useState<RoadTripCard[] | null>(null);
  const [routes, setRoutes] = useState<CostRouteCard[] | null>(null);

  useEffect(() => {
    if (list === 'trips') apiClient.get<{ trips: RoadTripCard[] }>('/road-trips').then((r) => setTrips(Array.isArray(r.data?.trips) ? r.data.trips : [])).catch(() => setTrips([]));
    else apiClient.get<{ routes: CostRouteCard[] }>('/road-costs').then((r) => setRoutes(Array.isArray(r.data?.routes) ? r.data.routes : [])).catch(() => setRoutes([]));
  }, [list, i18n.language]); // the trips come in the traveller's language (x-lang)

  const loading = list === 'trips' ? trips === null : routes === null;
  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <h1 className="font-display text-[40px] leading-[1.05] text-ink md:text-[56px]" style={head}>{list === 'trips' ? t('rt.title') : t('cp.title')}</h1>
      <p className="mt-12 max-w-[56ch] text-[19px]">{list === 'trips' ? t('rt.lead') : t('cp.lead')}</p>
      {loading ? (
        <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>
      ) : list === 'trips' ? (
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
      ) : (
        <ul className="mt-32 grid gap-8 p-0 md:grid-cols-2" style={{ listStyle: 'none' }}>
          {routes!.map((r) => (
            <li key={r.slug} className="flex items-baseline justify-between gap-16 border-t border-rule py-12">
              <Link to={`/costs/${r.slug}`} className="text-[19px] text-ink">{t('cp.route', { from: r.from, to: r.to })}</Link>
              <span className="num text-[16px] text-muted">{formatNumber(r.km)} km · {t('cp.byCar', { price: formatMoney(r.car, undefined, { whole: true }) })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
