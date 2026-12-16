import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { formatDate, formatMoney } from '@/i18n/format';
import { DriveCostsTable } from './DriveCostsTable';
import { VEHICLE_ORDER, planLink, type CostCountry } from './roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

/** /costs/country/<country> (10 Dec): the vignette, tolls, rules and fuel prices of one country, only what the
 * price tables hold, with their date; what 100 km there costs per vehicle comes from the cost engine. */
export function CostCountryPage() {
  const { t, i18n } = useTranslation();
  const { country = '' } = useParams<{ country: string }>();
  const [c, setC] = useState<CostCountry | null | 'missing'>(null);
  const ok = c && c !== 'missing' ? c : null;
  const fallbackH1 = ok ? t('cp.country.h1', { country: ok.name }) : '';
  usePageTitle(ok ? ok.text?.title ?? fallbackH1 : t('cp.title'));

  useEffect(() => {
    apiClient.get<CostCountry>(`/road-costs/country/${country}`).then((r) => setC(r.data?.per100 ? r.data : 'missing')).catch(() => setC('missing'));
  }, [country, i18n.language]);

  if (c === null) return <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;
  if (c === 'missing') return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">{t('cp.notFound')} <Link to="/costs">{t('cp.all')}</Link></p>;

  const rules = [...(c.tollsNotIncluded || c.warning ? [c.code] : [])];
  const price = (label: string, value: number) => (
    <tr className="border-t border-rule">
      <th scope="row" className="py-8 pr-16 text-left" style={{ fontWeight: 400 }}>{label}</th>
      <td className="num py-8 text-right text-ink">{formatMoney(value)}</td>
    </tr>
  );
  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <p className="text-[16px] text-muted"><Link to="/costs">{t('cp.all')}</Link></p>
      <h1 className="mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]" style={head}>{c.text?.h1 ?? fallbackH1}</h1>
      {c.text && <div className="mt-16 grid max-w-[68ch] gap-12 text-[19px]">{c.text.intro.map((p) => <p key={p}>{p}</p>)}</div>}

      <div className="mt-32 grid gap-16 md:grid-cols-2">
        {c.vignette && (
          <section aria-labelledby="cc-vignette" className="rounded-card border border-rule bg-paper p-24">
            <h2 id="cc-vignette" className="text-[21px] text-ink" style={{ fontWeight: 500 }}>{t('cp.country.vignette')}</h2>
            <table className="mt-8 w-full text-[17px]"><tbody>{price(c.vignette.label, c.vignette.price)}</tbody></table>
          </section>
        )}
        {c.tollPerKm > 0 && (
          <section aria-labelledby="cc-tolls" className="rounded-card border border-rule bg-paper p-24">
            <h2 id="cc-tolls" className="text-[21px] text-ink" style={{ fontWeight: 500 }}>{t('cp.country.tolls')}</h2>
            <table className="mt-8 w-full text-[17px]">
              <tbody>
                {price(`${t('vehicle.car')} · ${t('cp.country.per100km')}`, c.per100.car.tolls)}
                {price(`${t('vehicle.campervan')} / ${t('vehicle.caravan')} · ${t('cp.country.per100km')}`, c.per100.campervan.tolls)}
              </tbody>
            </table>
          </section>
        )}
        {c.fuel && (
          <section aria-labelledby="cc-fuel" className="rounded-card border border-rule bg-paper p-24">
            <h2 id="cc-fuel" className="text-[21px] text-ink" style={{ fontWeight: 500 }}>{t('cp.country.fuel')}</h2>
            <table className="mt-8 w-full text-[17px]">
              <tbody>
                {price(t('cp.country.petrol'), c.fuel.petrol)}
                {price(t('cp.country.diesel'), c.fuel.diesel)}
                {price(t('cp.country.kwh'), c.fuel.kwh)}
              </tbody>
            </table>
          </section>
        )}
      </div>

      {rules.length > 0 && (
        <section aria-labelledby="cc-before" className="mt-40">
          <h2 id="cc-before" className="font-display text-[30px] text-ink" style={head}>{t('rt.before')}</h2>
          <ul className="mt-12 grid gap-8 pl-24">{rules.map((code) => <li key={code}>{t(`costWarning.${code}`)}</li>)}</ul>
        </section>
      )}

      <section aria-labelledby="cc-100" className="mt-40">
        <h2 id="cc-100" className="font-display text-[30px] text-ink" style={head}>{t('cp.country.per100', { inCountry: c.inName ?? c.name })}</h2>
        <p className="mt-8 max-w-[66ch] text-[17px] text-muted">{t('cp.country.per100Note')}</p>
        <div className="mt-16 grid gap-16 md:grid-cols-2">
          {VEHICLE_ORDER.map((v) => (
            <section key={v} aria-labelledby={`cc-${v}`} className="rounded-card border border-rule bg-paper p-24">
              <h3 id={`cc-${v}`} className="text-[19px] text-ink" style={{ fontWeight: 500 }}>{t(`vehicle.${v}`)}</h3>
              <div className="mt-8"><DriveCostsTable c={c.per100[v]} /></div>
            </section>
          ))}
        </div>
      </section>

      {c.routes.length > 0 && (
        <section aria-labelledby="cc-routes" className="mt-40">
          <h2 id="cc-routes" className="font-display text-[30px] text-ink" style={head}>{t('cp.country.routes')}</h2>
          <ul className="mt-12 grid gap-x-24 p-0 md:grid-cols-2" style={{ listStyle: 'none' }}>
            {c.routes.map((r) => (
              <li key={r.slug} className="border-t border-rule py-12">
                <Link to={`/costs/${r.slug}`} className="text-[17px]">{t('cp.route', { from: r.fromName ?? r.from, to: r.toName ?? r.to })}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link to={planLink({ from: '', to: c.name })} className="btn-primary mt-32 min-h-[48px] no-underline">{t('cp.planGemsAny')}</Link>
      <p className="mt-32 max-w-[66ch] text-[15px] text-muted">{t('cp.country.estimate', { date: formatDate(c.updated) })}</p>
    </div>
  );
}
