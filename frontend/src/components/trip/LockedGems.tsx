import { useTranslation } from 'react-i18next';
import type { GeneratedTrip } from '@/types';

/**
 * The gems behind the Trip pass, one tile each (31 Dec: "9 more gems are waiting" sold only a number): what kind of place,
 * on which day and how Google visitors rate it. The server sends nothing else about a locked gem, so the blurred picture
 * is a drawn one, the same for every gem, never the place itself. One row that scrolls sideways: the block keeps about its
 * height, so paywall_seen (half of the block in view) means what it meant.
 */
export function LockedGems({ gems, kinds }: { gems: NonNullable<GeneratedTrip['lockedTeasers']>; kinds: Record<string, string> }) {
  const { t } = useTranslation();
  if (!gems.length) return null;
  return (
    <ul className="locked-gems" aria-label={t('trip.lockedList')} tabIndex={0}>
      {gems.map((g, i) => (
        <li key={i}>
          <span className="locked-gem-photo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          </span>
          <strong>{kinds[g.category] ? t(kinds[g.category]) : t('trip.lockedGem')}</strong>
          {typeof g.day === 'number' && <span>{t('trip.day', { n: g.day })}</span>}
          {typeof g.rating === 'number' && <span>{t('trip.ratedGoogle', { rating: g.rating.toFixed(1) })}</span>}
        </li>
      ))}
    </ul>
  );
}
