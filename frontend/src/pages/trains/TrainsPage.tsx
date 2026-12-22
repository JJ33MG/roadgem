import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

interface Overview { title: string; h1: string; intro: string; routes: { slug: string; from: string; to: string; description: string }[] }

/** The train trip test pages (/trains, 22 Dec, English only). */
export function TrainsPage() {
  const [data, setData] = useState<Overview | null | 'missing'>(null);
  usePageTitle(data && data !== 'missing' ? data.title : 'Train trips');
  useEffect(() => {
    apiClient.get<Overview>('/train-routes').then((r) => setData(r.data?.routes ? r.data : 'missing')).catch(() => setData('missing'));
  }, []);
  if (data === null) return <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;
  if (data === 'missing') return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">The train trips could not load. Try again in a moment.</p>;
  return (
    <div lang="en" className="mx-auto max-w-[1040px] px-16 py-40 md:py-[64px]">
      <h1 className="font-display text-[40px] leading-[1.05] text-ink md:text-[56px]" style={head}>{data.h1}</h1>
      <p className="mt-16 max-w-[68ch] text-[19px]">{data.intro}</p>
      <ul className="mt-32 grid gap-16 p-0 md:grid-cols-2" style={{ listStyle: 'none' }}>
        {data.routes.map((r) => (
          <li key={r.slug} className="rounded-card border border-rule bg-paper p-24">
            <h2 className="text-[21px] text-ink" style={{ fontWeight: 500 }}><Link to={`/trains/${r.slug}`} className="no-underline">{r.from} to {r.to} by train</Link></h2>
            <p className="mt-8 text-[17px]">{r.description}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
