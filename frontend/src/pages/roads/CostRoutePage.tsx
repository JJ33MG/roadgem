import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { formatDate, formatMoney, formatNumber } from '@/i18n/format';
import { DriveCostsTable } from './DriveCostsTable';
import { VEHICLE_ORDER, planLink, type CostRoute } from './roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

/** What one popular drive costs, for each kind of vehicle. */
export function CostRoutePage() {
  const { t } = useTranslation();
  const { slug = '' } = useParams<{ slug: string }>();
  const [route, setRoute] = useState<CostRoute | null | 'missing'>(null);
  usePageTitle(route && route !== 'missing' ? t('cp.route', { from: route.from, to: route.to }) : t('cp.title'));

  useEffect(() => {
    apiClient.get<CostRoute>(`/road-costs/${slug}`).then((r) => setRoute(r.data?.byVehicle ? r.data : 'missing')).catch(() => setRoute('missing'));
  }, [slug]);

  if (route === null) return <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;
  if (route === 'missing') return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">{t('cp.notFound')} <Link to="/costs">{t('cp.all')}</Link></p>;

  const warnings = route.byVehicle.car.warnings;
  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <p className="text-[16px] text-muted"><Link to="/costs">{t('cp.all')}</Link></p>
      <h1 className="mt-12 font-display text-[36px] leading-[1.05] text-ink md:text-[52px]" style={head}>{t('cp.h1', { from: route.from, to: route.to })}</h1>
      <p className="mt-12 text-[19px]">{t('cp.oneWay', { km: formatNumber(route.km), hours: formatNumber(route.hours) })} · {t('cp.byCar', { price: formatMoney(route.byVehicle.car.total, undefined, { whole: true }) })}</p>
      <Link to={planLink({ from: route.from, to: route.to })} className="btn-primary mt-24 min-h-[48px] no-underline">{t('cp.plan')}</Link>

      <div className="mt-40 grid gap-16 md:grid-cols-2">
        {VEHICLE_ORDER.map((v) => (
          <section key={v} aria-labelledby={`cp-${v}`} className="rounded-card border border-rule bg-paper p-24">
            <h2 id={`cp-${v}`} className="text-[21px] text-ink" style={{ fontWeight: 500 }}>{t(`vehicle.${v}`)}</h2>
            <div className="mt-8"><DriveCostsTable c={route.byVehicle[v]} /></div>
          </section>
        ))}
      </div>
      {warnings.length > 0 && (
        <section aria-labelledby="cp-before" className="mt-40">
          <h2 id="cp-before" className="font-display text-[30px] text-ink" style={head}>{t('rt.before')}</h2>
          <ul className="mt-12 grid gap-8 pl-24">{warnings.map((w, i) => { const c = route.byVehicle.car.warningCountries?.[i]; return <li key={w}>{c ? t(`costWarning.${c}`, { defaultValue: w }) : w}</li>; })}</ul>
        </section>
      )}
      <p className="mt-32 max-w-[66ch] text-[15px] text-muted">{t('rt.estimate', { date: formatDate(route.updated) })} {route.note ?? ''}</p>
    </div>
  );
}
