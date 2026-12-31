import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { formatDate, formatMoney, formatNumber } from '@/i18n/format';
import { DriveCostsTable } from './DriveCostsTable';
import { VEHICLE_ORDER, planLink, type CostRoute, type Vehicle } from './roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;
const SLUGS: Record<Vehicle, string> = { car: 'car', ev: 'electric-car', campervan: 'campervan', caravan: 'caravan' };

/** What one popular drive costs: the overview of every vehicle (/costs/<route>), or one vehicle
 * (/costs/<route>/<vehicle>, 10 Dec). The server writes the page's own question and intro in all six languages (French,
 * Spanish and Italian since 12 Dec); without one it shows the app's general texts. */
export function CostRoutePage() {
  const { t, i18n } = useTranslation();
  const { slug = '', vehicle: vehicleSlug } = useParams<{ slug: string; vehicle?: string }>();
  const [route, setRoute] = useState<CostRoute | null | 'missing'>(null);
  const ok = route && route !== 'missing' ? route : null;
  const from = ok?.fromName ?? ok?.from ?? '';
  const to = ok?.toName ?? ok?.to ?? '';
  const vehicle = ok?.vehicle ?? null;
  const fallbackH1 = vehicle ? t('cp.h1Vehicle', { from, to, vehicle: t(`vehicle.${vehicle}`) }) : t('cp.h1', { from, to });
  usePageTitle(ok ? ok.text?.title ?? fallbackH1 : null);

  useEffect(() => {
    const q = vehicleSlug ? `?vehicle=${encodeURIComponent(vehicleSlug)}` : '';
    apiClient.get<CostRoute>(`/road-costs/${slug}${q}`).then((r) => setRoute(r.data?.byVehicle ? r.data : 'missing')).catch(() => setRoute('missing'));
  }, [slug, vehicleSlug, i18n.language]); // the texts come in the traveller's language (x-lang)

  if (route === null) return <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;
  if (route === 'missing') return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">{t('cp.notFound')} <Link to="/costs">{t('cp.all')}</Link></p>;

  const warnings = route.byVehicle.car.warnings;
  const slugs = route.vehicleSlugs ?? SLUGS;
  const order = vehicle ? [vehicle, ...VEHICLE_ORDER.filter((v) => v !== vehicle)] : VEHICLE_ORDER;
  const plan = planLink({ from: route.plan?.from ?? route.from, to: route.plan?.to ?? route.to, ...(vehicle ? { vehicle } : {}) });
  const tab = (to: string, label: string, current: boolean) => (
    <Link to={to} aria-current={current ? 'page' : undefined}
      className={`inline-flex min-h-[44px] items-center rounded-full border px-16 text-[16px] no-underline ${current ? 'border-ink bg-ink text-paper' : 'border-rule text-ink'}`}>
      {label}
    </Link>
  );

  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <p className="text-[16px] text-muted"><Link to="/costs">{t('cp.all')}</Link></p>
      <h1 className="mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]" style={head}>{route.text?.h1 ?? fallbackH1}</h1>
      {route.text ? (
        <div className="mt-16 grid max-w-[68ch] gap-12 text-[19px]">{route.text.intro.map((p) => <p key={p}>{p}</p>)}</div>
      ) : (
        <p className="mt-12 text-[19px]">{t('cp.oneWay', { km: formatNumber(route.km), hours: formatNumber(route.hours) })} · {t('cp.byCar', { price: formatMoney(route.byVehicle.car.total, undefined, { whole: true }) })}</p>
      )}
      <Link to={plan} className="btn-primary mt-24 min-h-[48px] no-underline">{t('cp.planGems')}</Link>

      <nav aria-label={t('cp.vehicles')} className="mt-40">
        <ul className="flex flex-wrap gap-8 p-0" style={{ listStyle: 'none' }}>
          <li>{tab(`/costs/${route.slug}`, t('cp.allVehicles'), !vehicle)}</li>
          {VEHICLE_ORDER.map((v) => <li key={v}>{tab(`/costs/${route.slug}/${slugs[v]}`, t(`vehicle.${v}`), vehicle === v)}</li>)}
        </ul>
      </nav>

      <div className="mt-24 grid gap-16 md:grid-cols-2">
        {order.map((v) => (
          <section key={v} aria-labelledby={`cp-${v}`} className={`rounded-card border bg-paper p-24 ${v === vehicle ? 'border-ink md:col-span-2' : 'border-rule'}`}>
            <h2 id={`cp-${v}`} className="text-[21px] text-ink" style={{ fontWeight: 500 }}>{t(`vehicle.${v}`)}</h2>
            <div className="mt-8"><DriveCostsTable c={route.byVehicle[v]} /></div>
          </section>
        ))}
      </div>
      <p className="mt-16 flex flex-wrap gap-x-24 gap-y-8 text-[17px]">
        <Link to={plan}>{t('cp.planRoute')}</Link>
        <Link to={`/costs/calculator#route=${route.slug}${vehicle ? `&vehicle=${vehicle}` : ''}`}>{t('cp.calc.withYours')}</Link>
        {route.trip && <Link to={`/trips/${route.trip}`}>{t('cp.readyTrip')}</Link>}
      </p>
      {(route.facts ?? []).length > 0 && (
        <section aria-labelledby="cp-facts" className="mt-40">
          <h2 id="cp-facts" className="font-display text-[30px] text-ink" style={head}>{t('rt.tips')}</h2>
          <ul className="mt-12 grid max-w-[68ch] gap-12 pl-24 text-[17px]">{route.facts!.map((k) => <li key={k}>{t(`cp.fact.${k}`)}</li>)}</ul>
          {route.checked && <p className="mt-12 text-[15px] text-muted">{t('cp.checked', { date: formatDate(route.checked, undefined, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>}
        </section>
      )}
      {(route.extraTolls ?? []).length > 0 && (
        <ul className="mt-24 grid gap-8 pl-24 text-[17px]">{route.extraTolls!.map((k) => <li key={k}>{t(`cp.extraToll.${k}`)}</li>)}</ul>
      )}
      {warnings.length > 0 && (
        <section aria-labelledby="cp-before" className="mt-40">
          <h2 id="cp-before" className="font-display text-[30px] text-ink" style={head}>{t('rt.before')}</h2>
          <ul className="mt-12 grid gap-8 pl-24">{warnings.map((w, i) => { const c = route.byVehicle.car.warningCountries?.[i]; return <li key={w}>{c ? t(`costWarning.${c}`, { defaultValue: w }) : w}</li>; })}</ul>
        </section>
      )}
      {(route.countries ?? []).length > 0 && (
        <section aria-labelledby="cp-countries" className="mt-40">
          <h2 id="cp-countries" className="font-display text-[30px] text-ink" style={head}>{t('cp.countries')}</h2>
          <ul className="mt-12 flex flex-wrap gap-x-24 gap-y-8 p-0" style={{ listStyle: 'none' }}>
            {route.countries!.map((c) => <li key={c.slug}><Link to={`/costs/country/${c.slug}`} className="text-[17px]">{c.name}</Link></li>)}
          </ul>
        </section>
      )}
      <p className="mt-32 max-w-[66ch] text-[15px] text-muted">{t('rt.estimate', { date: formatDate(route.updated) })} {route.note ?? ''}</p>
    </div>
  );
}
