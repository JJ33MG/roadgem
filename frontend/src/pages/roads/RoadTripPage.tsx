import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { Panel } from '@/components/ui';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { countryName, formatDate, formatMoney, formatNumber } from '@/i18n/format';
import { DriveCostsTable } from './DriveCostsTable';
import { planLink, type RoadTrip } from './roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

/** One ready-made road trip: stops with their gems, the driving costs, tips, and a button to plan it. */
export function RoadTripPage() {
  const { t, i18n } = useTranslation();
  const { slug = '' } = useParams<{ slug: string }>();
  const [trip, setTrip] = useState<RoadTrip | null | 'missing'>(null);
  usePageTitle(trip && trip !== 'missing' ? trip.title : t('rt.title'));

  useEffect(() => {
    apiClient.get<RoadTrip>(`/road-trips/${slug}`).then((r) => setTrip(Array.isArray(r.data?.stops) ? r.data : 'missing')).catch(() => setTrip('missing'));
  }, [slug, i18n.language]); // the server writes the trip in the traveller's language (x-lang)

  if (trip === null) return <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;
  if (trip === 'missing') return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">{t('rt.notFound')} <Link to="/road-trips">{t('rt.all')}</Link></p>;

  const first = trip.stops[0];
  const last = trip.stops[trip.stops.length - 1];
  // The planner gets the English place names, whatever language the page is in.
  const plan = planLink({ from: `${first.place ?? first.name}, ${countryName(first.country, 'en')}`, to: `${last.place ?? last.name}, ${countryName(last.country, 'en')}`, days: trip.days, vehicle: trip.vehicle });
  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <p className="text-[16px] text-muted"><Link to="/road-trips">{t('rt.all')}</Link></p>
      <h1 className="mt-12 font-display text-[36px] leading-[1.05] text-ink md:text-[52px]" style={head}>{trip.title}</h1>
      <p className="mt-12 max-w-[60ch] text-[20px] text-ink">{trip.tagline}</p>
      <p className="mt-16 max-w-[66ch]">{trip.intro}</p>
      <dl className="mt-24 flex flex-wrap gap-x-32 gap-y-8 text-[17px]">
        <div><dt className="text-muted">{t('rt.season')}</dt><dd style={{ marginLeft: 0 }} className="text-ink">{trip.season}</dd></div>
        <div><dt className="text-muted">{t('rt.vehicle')}</dt><dd style={{ marginLeft: 0 }} className="text-ink">{t(`vehicle.${trip.vehicle}`)}</dd></div>
        <div><dt className="text-muted">{t('rt.days', { count: trip.days })}</dt><dd style={{ marginLeft: 0 }} className="text-ink">{t('rt.kmHours', { km: formatNumber(trip.costs.km), hours: formatNumber(trip.costs.hours) })}</dd></div>
      </dl>
      <Link to={plan} className="btn-primary mt-24 min-h-[48px] no-underline">{t('rt.plan')}</Link>

      <div className="mt-40 grid gap-24 md:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="rt-stops">
          <h2 id="rt-stops" className="font-display text-[30px] text-ink" style={head}>{t('rt.stops')}</h2>
          <ol className="mt-16 grid gap-16 p-0" style={{ listStyle: 'none' }}>
            {trip.stops.map((s, i) => (
              <li key={s.name} className="border-t border-rule pt-16">
                <h3 className="text-[21px] text-ink" style={{ fontWeight: 500 }}>{i + 1}. {s.name} <span className="text-[16px] text-muted">· {countryName(s.country)}{s.nights ? ` · ${t('rt.nights', { count: s.nights })}` : ''}</span></h3>
                <ul className="mt-8 grid gap-8 pl-24">
                  {s.gems.map((g) => <li key={g.name}><strong className="text-ink" style={{ fontWeight: 500 }}>{g.name}</strong>: {g.why}</li>)}
                </ul>
              </li>
            ))}
          </ol>
          {(trip.costLinks?.toStart.length ?? 0) > 0 && (
            <section aria-labelledby="rt-drive" className="mt-40">
              <h2 id="rt-drive" className="font-display text-[24px] text-ink" style={head}>{t('rt.driveTo', { town: trip.costLinks!.town })}</h2>
              <ul className="mt-12 flex flex-wrap gap-x-24 gap-y-12 p-0" style={{ listStyle: 'none' }}>
                {trip.costLinks!.toStart.map((r) => <li key={r.slug}><Link to={`/costs/${r.slug}`} className="text-[17px] underline underline-offset-4">{t('cp.route', { from: r.from, to: r.to })}</Link></li>)}
              </ul>
            </section>
          )}
          {(trip.costLinks?.countries.length ?? 0) > 0 && (
            <section aria-labelledby="rt-countries" className="mt-40">
              <h2 id="rt-countries" className="font-display text-[24px] text-ink" style={head}>{t('cp.countries')}</h2>
              <ul className="mt-12 flex flex-wrap gap-x-24 gap-y-12 p-0" style={{ listStyle: 'none' }}>
                {trip.costLinks!.countries.map((c) => <li key={c.slug}><Link to={`/costs/country/${c.slug}`} className="text-[17px] underline underline-offset-4">{c.name}</Link></li>)}
              </ul>
            </section>
          )}
        </section>
        <aside className="grid content-start gap-16">
          <Panel>
            <h2 className="font-display text-[24px] text-ink" style={head}>{t('rt.costs')}</h2>
            <div className="mt-8"><DriveCostsTable c={trip.costs} /></div>
            <table className="mt-12 w-full text-[17px]">
              <tbody>
                <tr className="border-t border-rule">
                  <th scope="row" className="py-8 pr-16 text-left" style={{ fontWeight: 400 }}>{t('rt.nightsCost', { count: trip.stays.nights, kind: t(`rt.stayKind.${trip.stays.kind}`), price: formatMoney(trip.stays.perNight, undefined, { whole: true }) })}</th>
                  <td className="num py-8 text-right text-ink">{formatMoney(trip.stays.total)}</td>
                </tr>
                <tr className="border-t border-rule">
                  <th scope="row" className="py-8 pr-16 text-left" style={{ fontWeight: 500 }}>{t('rt.wholeTrip')}</th>
                  <td className="num py-8 text-right text-ink" style={{ fontWeight: 500 }}>{formatMoney(trip.wholeTrip)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-12 text-[15px] text-muted">{t('rt.estimate', { date: formatDate(trip.costs.updated) })}</p>
            {trip.notCovered && <p className="mt-8 text-[15px] text-muted"><strong style={{ fontWeight: 500 }}>{t('rt.notCovered')}:</strong> {trip.notCovered}</p>}
          </Panel>
          {trip.costs.warnings.length > 0 && (
            <Panel>
              <h2 className="font-display text-[24px] text-ink" style={head}>{t('rt.before')}</h2>
              <ul className="mt-8 grid gap-8 pl-24">{trip.costs.warnings.map((w, i) => { const c = trip.costs.warningCountries?.[i]; return <li key={w}>{c ? t(`costWarning.${c}`, { defaultValue: w }) : w}</li>; })}</ul>
            </Panel>
          )}
          <Panel>
            <h2 className="font-display text-[24px] text-ink" style={head}>{t('rt.tips')}</h2>
            <ul className="mt-8 grid gap-8 pl-24">{trip.tips.map((x) => <li key={x}>{x}</li>)}</ul>
          </Panel>
          <Link to={plan} className="btn-primary min-h-[48px] no-underline">{t('rt.plan')}</Link>
        </aside>
      </div>
    </div>
  );
}
