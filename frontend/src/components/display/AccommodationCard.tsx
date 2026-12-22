import { Star, ExternalLink } from 'lucide-react';
import clsx from 'clsx';
import type { AccommodationOption } from '@/types';
import { useTranslation } from 'react-i18next';
import { formatMoney } from '@/i18n/format';
import { StayPhotoPlaceholder, TripPhoto } from '@/components/trip/TripPhoto';

export const ACCOMMODATION_TYPE_LABELS: Record<AccommodationOption['type'], string> = {
  hotel: 'Hotel',
  hostel: 'Hostel',
  campsite: 'Campsite',
  airbnb: 'Airbnb',
};

interface AccommodationCardProps {
  accommodation: AccommodationOption;
  selected?: boolean;
  onSelect?: (accommodation: AccommodationOption) => void;
}

export function AccommodationCard({ accommodation, selected, onSelect }: AccommodationCardProps) {
  const { t } = useTranslation();
  return (
    <div
      className={clsx(
        'overflow-hidden rounded-container border transition-colors',
        selected ? 'border-mercury-blue' : 'border-starlight/10'
      )}
    >
      {/* The photo, or the quiet placeholder when there is none or it fails to load (22 Dec: broken image / empty slot). */}
      <TripPhoto
        src={accommodation.imageUrl || undefined}
        alt={accommodation.name}
        className="h-[100px] w-full object-cover"
        placeholder={<StayPhotoPlaceholder className="h-[100px] w-full rounded-none border-0" />}
      />

      <div className="p-12">
        <div className="flex items-center justify-between gap-8">
          <p className="truncate text-body-sm font-w480 text-starlight">{accommodation.name}</p>
          <span className="badge badge-free flex-shrink-0">{t(`trip.stayTag.${accommodation.type}`, { defaultValue: ACCOMMODATION_TYPE_LABELS[accommodation.type] })}</span>
        </div>

        <div className="mt-4 flex items-center justify-between text-caption text-silver">
          {accommodation.rating > 0 ? (
            <span className="flex items-center gap-4">
              <Star size={14} className="fill-mercury-blue text-mercury-blue" />
              {accommodation.rating.toFixed(1)}
            </span>
          ) : (
            <span />
          )}
          <span className="text-body-sm font-w480 text-starlight">
            {accommodation.pricePerNight != null ? <>{formatMoney(Math.round(accommodation.pricePerNight), undefined, { whole: true })} <span className="text-silver">{t('stayCard.perNight')}</span></> : <span className="text-silver">{t('trip.priceOnSite')}</span>}
          </span>
        </div>

        <div className="mt-12 flex gap-8">
          {onSelect && (
            <button onClick={() => onSelect(accommodation)} className="btn-header flex-1 text-caption">
              {selected ? t('stayCard.selected') : t('stayCard.choose')}
            </button>
          )}
          <a
            href={accommodation.affiliateUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="btn-header flex items-center gap-4 text-caption"
          >
            {t('stayCard.book')} <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </div>
  );
}
