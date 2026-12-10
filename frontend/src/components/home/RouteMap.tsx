import { useTranslation } from 'react-i18next';
import { formatMoney, formatNumber } from '@/i18n/format';
import { DEMO } from './demoTrip';

const ROUTE = 'M150 70 C170 150 120 210 190 270 C250 320 230 380 300 430 C340 460 330 500 370 540';

/** The example trip as a drawn map: the route draws itself once, the gems along it pulse. */
export function RouteMap() {
  const { t } = useTranslation();
  const stats = [
    { k: t('home2.statDrive'), v: `${formatNumber(DEMO.km)} km` },
    { k: t('home2.statAllIn'), v: formatMoney(DEMO.total, undefined, { whole: true }) },
    { k: t('home2.statGems'), v: t('home2.statGemsValue', { n: DEMO.gems }) },
  ];
  return (
    <div className="relative mx-auto aspect-[5/6] max-h-[680px] w-full overflow-hidden rounded-[32px] border border-home-line bg-home-panel">
      <svg viewBox="0 0 500 600" preserveAspectRatio="xMidYMid slice" role="img" aria-label={t('home2.mapAlt')} className="absolute inset-0 h-full w-full">
        <g stroke="var(--home-grid)" strokeWidth="1" fill="none">
          {[90, 170, 260, 350, 440, 530].map((y, i) => (
            <path key={y} d={`M-20 ${y} C${i % 2 ? 140 : 120} ${y - 50} ${i % 2 ? 300 : 280} ${y + 40} 520 ${y - 20}`} />
          ))}
        </g>
        {/* Drawn a little smaller than the frame, so the last stop stays clear of the figures below. */}
        <g transform="translate(24 40) scale(0.78)">
        <path d={ROUTE} fill="none" stroke="var(--home-gold)" strokeWidth="14" strokeLinecap="round" opacity=".18" />
        <path d={ROUTE} fill="none" stroke="var(--home-gold)" strokeWidth="4" strokeLinecap="round" className="home-route" />
        <g fill="var(--home-ground)" stroke="var(--home-cream)" strokeWidth="3">
          <circle cx="150" cy="70" r="8" /><circle cx="190" cy="270" r="8" /><circle cx="370" cy="540" r="8" />
        </g>
        <g fill="var(--home-gold)">
          <circle className="home-gem" cx="232" cy="255" r="6" /><circle className="home-gem" cx="318" cy="418" r="6" /><circle className="home-gem" cx="396" cy="512" r="6" />
        </g>
        <g fontSize="18" fontWeight="600" fill="var(--home-cream)" style={{ fontFamily: 'var(--font-body)' }}>
          <text x="172" y="100">Utrecht</text><text x="88" y="262">Reims</text><text x="352" y="548" textAnchor="end">Annecy</text>
        </g>
        </g>
      </svg>
      <dl className="absolute inset-x-12 bottom-12 m-0 grid grid-cols-3 gap-8 sm:inset-x-16 sm:bottom-16">
        {stats.map((s) => (
          <div key={s.k} className="min-w-0 rounded-[16px] border border-home-line bg-[rgb(4_32_28/0.88)] p-8 sm:p-12">
            <dt className="text-[13px] text-home-mint">{s.k}</dt>
            <dd className="num m-0 font-home text-[15px] font-bold leading-[1.2] text-home-cream sm:text-[22px]">{s.v}</dd>
          </div>
        ))}
      </dl>
      <p className="absolute right-12 top-12 max-w-[180px] rounded-[14px] bg-home-gold px-12 py-8 text-[13px] sm:max-w-[210px] sm:text-[14px] leading-[1.35] text-home-ground sm:right-16 sm:top-16" style={{ fontWeight: 600 }}>
        {t('home2.tollChip', { amount: formatMoney(DEMO.tollFreeSaves, undefined, { whole: true }), time: t('home2.hm', { h: 2, m: '10' }) })}
      </p>
    </div>
  );
}
