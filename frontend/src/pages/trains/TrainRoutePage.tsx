import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { planLink } from '@/pages/roads/roadTypes';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;
const eur = (n: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

interface Cited { refs: number[] }
export interface TrainRoute {
  slug: string; from: string; to: string; title: string; h1: string; intro: string[];
  options: (Cited & { title: string; time: string; changes: string; nights: string; summary: string })[];
  stops: (Cited & { town: string; why: string; gems: { name: string; why: string; trip: string; tripTitle: string }[] })[];
  tickets: (Cited & { label: string; value: string })[];
  pass: Cited & { rows: { label: string; adult: number; youth: number; senior: number }[]; note: string; noteRefs: number[] };
  passVerdict: string;
  plan: { from: string; to: string };
  costSlug?: string;
  text: Record<string, string>;
  sources: { n: number; label: string; url: string }[];
}

const Refs = ({ ns }: { ns: number[] }) => <>{ns.map((n) => <sup key={n}><a href={`#src-${n}`} className="text-muted no-underline">[{n}]</a></sup>)}</>;

/** "Would you plan this trip by train?": one tap sends the answer through the feedback endpoint (no new mail flow). */
function Interest({ route }: { route: TrainRoute }) {
  const { pathname } = useLocation();
  const x = route.text;
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  async function send() {
    setState('sending');
    try {
      await apiClient.post('/feedback', { type: 'idea', message: `Train trips: I would use this (${route.from} to ${route.to} by train)`, page: pathname, email: email.trim() });
      setState('sent');
    } catch {
      setState('error');
    }
  }
  if (state === 'sent') return <p className="mt-16 text-[18px] text-ink" role="status">{x.ctaThanks}</p>;
  return (
    <form className="mt-16 grid max-w-[560px] gap-12" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label className="grid gap-6 text-[16px] text-muted" style={{ fontWeight: 500 }}>
        {x.ctaEmail}
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="h-[48px] rounded-input border border-rule bg-paper px-12 text-[17px] text-ink" />
      </label>
      {state === 'error' && <p className="text-error" role="alert">{x.ctaFailed}</p>}
      <button type="submit" className="btn-primary min-h-[48px]" disabled={state === 'sending'}>{x.ctaButton}</button>
    </form>
  );
}

/** A train trip test page (/trains/<route>, 22 Dec): English only, every number with its source and date. The server
 * writes the same words (seo/ssrBody.ts) from the same table (seo/trainPages.ts). */
export function TrainRoutePage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [route, setRoute] = useState<TrainRoute | null | 'missing'>(null);
  usePageTitle(route && route !== 'missing' ? route.title : 'Train trips');

  useEffect(() => {
    apiClient.get<TrainRoute>(`/train-routes/${slug}`).then((r) => setRoute(r.data?.options ? r.data : 'missing')).catch(() => setRoute('missing'));
  }, [slug]);

  if (route === null) return <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;
  if (route === 'missing') return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">This train trip does not exist. <Link to="/trains">All train trips</Link></p>;
  const x = route.text;
  const plan = planLink(route.plan);

  return (
    <div lang="en" className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <p className="text-[16px] text-muted"><Link to="/trains">{x.all}</Link></p>
      <h1 className="mt-12 font-display text-[34px] leading-[1.08] text-ink md:text-[50px]" style={head}>{route.h1}</h1>
      <div className="mt-16 grid max-w-[68ch] gap-12 text-[19px]">{route.intro.map((p) => <p key={p}>{p}</p>)}</div>

      <section aria-labelledby="tr-options" className="mt-40">
        <h2 id="tr-options" className="font-display text-[30px] text-ink" style={head}>{x.options}</h2>
        <div className="mt-16 grid gap-16 md:grid-cols-2">
          {route.options.map((o) => (
            <article key={o.title} className="rounded-card border border-rule bg-paper p-24">
              <h3 className="text-[21px] text-ink" style={{ fontWeight: 500 }}>{o.title}<Refs ns={o.refs} /></h3>
              <dl className="mt-12 grid gap-8 sm:grid-cols-3 sm:gap-12">
                {([[x.time, o.time], [x.changes, o.changes], [x.nights, o.nights]] as const).map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-12 border-b border-rule pb-8 sm:block sm:border-0 sm:pb-0"><dt className="shrink-0 text-[15px] text-muted">{k}</dt><dd className="text-right text-[18px] text-ink sm:text-left">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-12 text-[17px]">{o.summary}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="tr-stops" className="mt-40">
        <h2 id="tr-stops" className="font-display text-[30px] text-ink" style={head}>{x.stops}</h2>
        <ul className="mt-12 grid gap-16 p-0" style={{ listStyle: 'none' }}>
          {route.stops.map((s) => (
            <li key={s.town} className="border-t border-rule pt-12">
              <p className="text-[19px] text-ink" style={{ fontWeight: 500 }}>{s.town}<Refs ns={s.refs} /></p>
              <p className="mt-4 text-[17px]">{s.why}</p>
              {s.gems.length > 0 && (
                <>
                  <p className="mt-8 text-[15px] text-muted">{x.gems}</p>
                  <ul className="mt-4 grid gap-4 pl-24 text-[17px]">
                    {s.gems.map((g) => <li key={g.name}><strong style={{ fontWeight: 500 }}>{g.name}</strong>: {g.why} <Link to={`/road-trips/${g.trip}`} className="text-[15px]">{g.tripTitle}</Link></li>)}
                  </ul>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="tr-prices" className="mt-40">
        <h2 id="tr-prices" className="font-display text-[30px] text-ink" style={head}>{x.prices}</h2>
        <ul className="mt-12 grid gap-8 pl-24 text-[17px]">
          {route.tickets.map((t) => <li key={t.label}><strong style={{ fontWeight: 500 }}>{t.label}</strong>: {t.value}<Refs ns={t.refs} /></li>)}
        </ul>
        <div className="mt-16 overflow-x-auto">
          <table className="w-full max-w-[640px] text-[17px]">
            <caption className="pb-8 text-left text-ink" style={{ fontWeight: 500 }}>{x.passTitle}<Refs ns={route.pass.refs} /></caption>
            <thead>
              <tr>
                <th scope="col" className="py-8 pr-16 text-left" style={{ fontWeight: 400 }}><span className="sr-only">Pass</span></th>
                {[x.adult, x.youth, x.senior].map((h) => <th key={h} scope="col" className="py-8 text-right" style={{ fontWeight: 400 }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {route.pass.rows.map((r) => (
                <tr key={r.label} className="border-t border-rule">
                  <th scope="row" className="py-8 pr-16 text-left" style={{ fontWeight: 400 }}>{r.label}</th>
                  {[r.adult, r.youth, r.senior].map((n, i) => <td key={i} className="num py-8 text-right text-ink">{eur(n)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-8 max-w-[66ch] text-[15px] text-muted">{route.pass.note}<Refs ns={route.pass.noteRefs} /></p>
        <p className="mt-16 max-w-[68ch] text-[19px]">{route.passVerdict}</p>
      </section>

      <section aria-labelledby="tr-cta" className="mt-40 rounded-card border border-ink bg-paper p-24">
        <h2 id="tr-cta" className="font-display text-[26px] text-ink md:text-[30px]" style={head}>{x.ctaTitle}</h2>
        <p className="mt-12 max-w-[66ch] text-[17px]">{x.ctaBody}</p>
        <Interest route={route} />
        <div className="mt-24 flex flex-wrap items-center gap-16">
          <Link to={plan} className="btn-header min-h-[48px] no-underline">{x.plan}</Link>
          {route.costSlug && <Link to={`/costs/${route.costSlug}`} className="text-[17px]">{x.costs}</Link>}
        </div>
      </section>

      <section aria-labelledby="tr-sources" className="mt-40">
        <h2 id="tr-sources" className="font-display text-[24px] text-ink" style={head}>{x.sources}</h2>
        <ol className="mt-12 grid gap-6 pl-24 text-[15px] text-muted" style={{ listStyle: 'decimal' }}>
          {route.sources.map((s) => <li key={s.n} id={`src-${s.n}`}><a href={s.url} rel="nofollow noopener" target="_blank">{s.label}</a></li>)}
        </ol>
        <p className="mt-16 max-w-[66ch] text-[15px] text-muted">{x.checked}</p>
      </section>
    </div>
  );
}
