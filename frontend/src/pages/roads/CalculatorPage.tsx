import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { formatDate, formatMoney, formatNumber } from '@/i18n/format';
import { DriveCostsTable } from './DriveCostsTable';
import { VEHICLE_ORDER, planLink, type CostCalculator, type Vehicle } from './roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;
const field = 'h-[52px] w-full min-w-0 rounded-input border border-rule bg-paper px-12 text-[17px] text-ink';
const label = 'flex min-w-0 flex-col gap-[6px] text-[16px] text-muted';
const MAX_ROWS = 8;

interface Form { route: string; rows: { country: string; km: string }[]; vehicle: Vehicle; use: string; back: boolean }
const blank = { country: '', km: '' };

/** The form as the address asks for it: ?route=… (also the plain form's own km), or #route=… from a cost page. */
export function formFrom(search: string, hash: string): Form {
  const q = new URLSearchParams(hash.length > 1 ? hash.slice(1) : search);
  const kms = q.getAll('km');
  const rows = q.getAll('country').map((country, i) => ({ country, km: kms[i] ?? '' })).filter((r) => r.country && r.km).slice(0, MAX_ROWS);
  const vehicle = VEHICLE_ORDER.find((v) => v === q.get('vehicle')) ?? 'car';
  return { route: rows.length ? 'own' : q.get('route') ?? '', rows: rows.length ? rows : [blank, blank], vehicle, use: q.get('use') ?? '', back: q.get('back') === '1' };
}

export function queryOf(f: Form): string {
  const q = new URLSearchParams({ ...(f.route ? { route: f.route } : {}), vehicle: f.vehicle });
  if (f.route === 'own') for (const r of f.rows) if (r.country && r.km) { q.append('country', r.country); q.append('km', r.km); }
  if (f.use) q.set('use', f.use);
  if (f.back) q.set('back', '1');
  return q.toString();
}

/** /costs/calculator (31 Dec): one of our routes or your own km per country, with your vehicle and consumption. The server
 * counts with the engine of the cost pages; ssrBody.ts writes the same page as a plain form. */
export function CalculatorPage() {
  const { t, i18n } = useTranslation();
  const { search, hash } = useLocation();
  const [form, setForm] = useState(() => formFrom(search, hash));
  const [data, setData] = useState<CostCalculator | null>(null);
  const [failed, setFailed] = useState(false);
  usePageTitle(data?.text.title ?? null);
  const query = queryOf(form);
  const set = (x: Partial<Form>) => setForm((f) => ({ ...f, ...x }));

  useEffect(() => {
    let live = true;
    // A short wait, so typing a number asks once.
    const timer = setTimeout(() => {
      apiClient.get<CostCalculator>(`/road-costs/calculator?${query}`)
        .then((r) => { if (live) { setFailed(!r.data?.input); if (r.data?.input) setData(r.data); } })
        .catch(() => { if (live) setFailed(true); });
    }, data ? 250 : 0);
    return () => { live = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `data` only decides the wait
  }, [query, i18n.language]);

  if (!data) return failed ? <p role="alert" className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">{t('cp.calc.failed')}</p>
    : <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;

  const { input, result } = data;
  const own = form.route === 'own';
  const route = data.routes.find((r) => r.slug === input.route);
  const name = (r: { from: string; to: string }) => t('cp.route', { from: r.from, to: r.to });
  const setRow = (i: number, x: Partial<typeof blank>) => set({ rows: form.rows.map((r, j) => (j === i ? { ...r, ...x } : r)) });
  const price = (n: number | null) => (n === null ? t('cp.calc.average') : formatMoney(n));

  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <p className="text-[16px] text-muted"><Link to="/costs">{t('cp.all')}</Link></p>
      <h1 className="mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]" style={head}>{data.text.h1}</h1>
      <div className="mt-16 grid max-w-[68ch] gap-12 text-[19px]">{data.text.intro.map((p) => <p key={p}>{p}</p>)}</div>

      <div className="mt-32 grid items-start gap-24 md:grid-cols-2">
        <form className="grid gap-16 rounded-card border border-rule bg-paper p-16 md:p-24" onSubmit={(e) => e.preventDefault()}>
          <label className={label}>
            {t('cp.calc.route')}
            <select className={field} value={own ? 'own' : input.route && !form.route ? input.route : form.route} onChange={(e) => set({ route: e.target.value })}>
              <option value="own">{t('cp.calc.own')}</option>
              {data.routes.map((r) => <option key={r.slug} value={r.slug}>{name(r)}</option>)}
            </select>
          </label>
          {own && (
            <div className="grid gap-8">
              {form.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_110px] gap-8">
                  <select aria-label={`${t('cp.calc.country')} ${i + 1}`} className={field} value={r.country} onChange={(e) => setRow(i, { country: e.target.value })}>
                    <option value="">{t('cp.calc.country')}</option>
                    {data.countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                  </select>
                  <input aria-label={`km ${i + 1}`} placeholder="km" className={field} type="number" inputMode="numeric" min={1} max={5000} value={r.km} onChange={(e) => setRow(i, { km: e.target.value })} />
                </div>
              ))}
              {form.rows.length < MAX_ROWS && (
                <button type="button" className="min-h-[44px] justify-self-start text-[16px] text-ink underline underline-offset-4" onClick={() => set({ rows: [...form.rows, blank] })}>{t('cp.calc.add')}</button>
              )}
            </div>
          )}
          <label className={label}>
            {t('cp.vehicle')}
            {/* Litres and kWh are no exchange: another vehicle starts from its own average again. */}
            <select className={field} value={form.vehicle} onChange={(e) => set({ vehicle: e.target.value as Vehicle, use: '' })}>
              {VEHICLE_ORDER.map((v) => <option key={v} value={v}>{t(`vehicle.${v}`)}</option>)}
            </select>
          </label>
          <label className={label}>
            {t(form.vehicle === 'ev' ? 'cp.calc.useEv' : 'cp.calc.useFuel')}
            <input className={field} type="number" inputMode="decimal" min={1} max={60} step={0.1} placeholder={formatNumber(data.use[form.vehicle])} value={form.use} onChange={(e) => set({ use: e.target.value })} />
          </label>
          <label className="flex min-h-[44px] items-center gap-12 text-[17px] text-ink">
            <input type="checkbox" className="h-[22px] w-[22px] shrink-0" checked={form.back} onChange={(e) => set({ back: e.target.checked })} />
            {t('cp.calc.back')}
          </label>
        </form>

        <section aria-labelledby="calc-result" className="rounded-card border border-ink bg-paper p-16 md:p-24">
          <h2 id="calc-result" className="font-display text-[26px] text-ink" style={head}>{t('cp.calc.result')}</h2>
          <div aria-live="polite">
            {failed && <p className="mt-8 text-[16px] text-ink">{t('cp.calc.failed')}</p>}
            {result ? (
              <>
                <p className="mt-8 text-[17px]">{route ? `${name(route)}, ` : ''}{t(input.back ? 'cp.calc.bothWays' : 'cp.calc.oneWay', { km: formatNumber(result.km) })} · {t(`vehicle.${input.vehicle}`)}</p>
                <div className="mt-12"><DriveCostsTable c={result.costs} /></div>
                {data.extraTolls.length > 0 && <ul className="mt-12 grid gap-8 pl-24 text-[16px]">{data.extraTolls.map((k) => <li key={k}>{t(`cp.extraToll.${k}`)}</li>)}</ul>}
              </>
            ) : <p className="mt-12 text-[17px]">{t('cp.calc.empty')}</p>}
          </div>
          <Link to={data.plan ? planLink(data.plan) : '/plan'} className="btn-primary mt-24 min-h-[48px] w-full no-underline">{t('cp.calc.plan')}</Link>
          <p className="mt-12 text-[15px] text-muted">{t('home2.formNote')}</p>
          {route && <p className="mt-12 text-[16px]"><Link to={`/costs/${route.slug}`}>{t('cp.calc.routePage')}</Link></p>}
          <p className="mt-12 text-[15px] text-muted">{t('cp.country.estimate', { date: formatDate(data.updated) })}</p>
        </section>
      </div>

      {result && result.costs.warnings.length > 0 && (
        <section aria-labelledby="calc-before" className="mt-40">
          <h2 id="calc-before" className="font-display text-[30px] text-ink" style={head}>{t('rt.before')}</h2>
          <ul className="mt-12 grid gap-8 pl-24">{result.costs.warnings.map((w, i) => <li key={w}>{t(`costWarning.${result.costs.warningCountries?.[i]}`, { defaultValue: w })}</li>)}</ul>
        </section>
      )}

      <section aria-labelledby="calc-how" className="mt-40">
        <h2 id="calc-how" className="font-display text-[30px] text-ink" style={head}>{t('cp.calc.how')}</h2>
        <ul className="mt-12 grid max-w-[68ch] gap-12 pl-24 text-[17px]">
          <li>{t('cp.calc.howFuel', { use: formatNumber(data.example.use), price: formatMoney(data.example.price), total: formatMoney(data.example.total) })}</li>
          <li>{t('cp.calc.howTolls', { factor: formatNumber(data.tollFactor) })}</li>
          <li>{t('cp.calc.howVignettes')}</li>
          <li>{t('cp.calc.howNot')}</li>
          <li>{t('cp.calc.howAverage', { countries: data.countries.filter((c) => c.petrol === null).map((c) => c.name).join(', ') })}</li>
        </ul>
      </section>

      <section aria-labelledby="calc-prices" className="mt-40">
        <h2 id="calc-prices" className="font-display text-[30px] text-ink" style={head}>{t('cp.calc.prices', { count: data.countries.length })}</h2>
        <div className="mt-12 overflow-x-auto">
          <table className="w-full text-[14px] md:text-[16px]">
            <thead>
              <tr className="align-bottom">
                <th scope="col" className="py-8 text-left" style={{ fontWeight: 500 }}>{t('cp.calc.country')}</th>
                {['petrol', 'diesel', 'toll', 'vignette'].map((k) => <th key={k} scope="col" className="py-8 pl-8 text-right" style={{ fontWeight: 500 }}>{t(`cp.calc.col.${k}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.countries.map((c) => (
                <tr key={c.code} className="border-t border-rule">
                  <th scope="row" className="py-8 text-left" style={{ fontWeight: 400 }}>{c.slug ? <Link to={`/costs/country/${c.slug}`}>{c.name}</Link> : c.name}</th>
                  {[price(c.petrol), price(c.diesel), c.tollKnown ? (c.toll100 ? formatMoney(c.toll100) : '–') : t('cp.calc.notIn'), c.vignetteKnown ? (c.vignette ? formatMoney(c.vignette) : '–') : t('cp.calc.notIn')]
                    .map((x, i) => <td key={i} className="num py-8 pl-8 text-right text-ink">{x}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
