import { Link } from 'react-router-dom';
import type { TripCosts } from '@/types';
import { euros } from '@/lib/costs';
import { useTranslation } from 'react-i18next';

type Props = {
  cheaper: NonNullable<TripCosts['cheaper']>;
  isPremium: boolean;
  /** Whether this viewer may change the trip (planned it here, or owns it). */
  canEdit: boolean;
  busy?: boolean;
  onSwitch: () => void;
};

function duration(hours: number): string {
  // An estimate: whole ten minutes.
  const total = Math.max(10, Math.round((Math.abs(hours) * 60) / 10) * 10);
  const [h, m] = [Math.floor(total / 60), total % 60];
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** The toll-free road against the fastest: what it saves and what it costs in time. Plus switches. */
export function CheaperRoute({ cheaper, isPremium, canEdit, busy, onSwitch }: Props) {
  const { t } = useTranslation();
  const extra = cheaper.extraKm > 0 ? t('cheaper.longerKm', { time: duration(cheaper.extraHours), km: cheaper.extraKm }) : t('cheaper.longer', { time: duration(cheaper.extraHours) });
  // A gold chip under the map (10 Dec): what the toll-free road saves, and the one action.
  return (
    <div role="region" aria-label={t('cheaper.region')} className="toll-chip">
      <div className="min-w-0 flex-[1_1_220px]">
        <h2>{cheaper.using ? t('cheaper.using', { amount: euros(cheaper.saves) }) : t('cheaper.skip', { amount: euros(cheaper.saves) })}</h2>
        <p>{cheaper.using ? t('cheaper.followsRoute') : extra}</p>
        {!isPremium && <p className="mt-[2px]">{t('cheaper.plusNote')}</p>}
      </div>
      {isPremium ? (
        canEdit && (
          <button type="button" disabled={busy} onClick={onSwitch}>
            {cheaper.using ? t('cheaper.back') : t('cheaper.use')}
          </button>
        )
      ) : (
        <Link to="/pricing" className="whitespace-nowrap">{t('trip.seePlus')}</Link>
      )}
    </div>
  );
}
