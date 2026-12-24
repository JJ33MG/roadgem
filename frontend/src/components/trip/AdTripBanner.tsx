import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ownVersionLink } from '@/lib/adTrip';

const town = (s?: string) => (s ?? '').split(',')[0].trim();

type TripLike = Parameters<typeof ownVersionLink>[0];

/**
 * The ad landed here (24 Dec, ?from_ad=<slug>): a small banner on top of the ready trip, "This is the trip from the
 * video", with the planner prefilled for the same route as the main action and a link to the email box below.
 * Mobile first: one short line of text, the button full width on a phone.
 */
export function AdTripBanner({ trip, showEmail }: { trip: TripLike; showEmail: boolean }) {
  const { t } = useTranslation();
  const stops = trip.stops ?? [];
  const from = town(stops[0]?.location);
  const to = town(stops.length > 1 ? stops[stops.length - 1]?.location : undefined) || town(trip.destination);
  return (
    <div className="ad-trip-wrap">
    <section className="ad-trip-banner" aria-labelledby="ad-trip-title">
      <div className="ad-trip-text">
        <p className="ad-trip-label">
          <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
          {t('adTrip.label')}
        </p>
        <h2 id="ad-trip-title" className="ad-trip-title">{t('adTrip.title')}</h2>
        {from && to && trip.days ? <p className="ad-trip-body">{t('adTrip.body', { from, to, days: trip.days })}</p> : null}
      </div>
      <div className="ad-trip-actions">
        <Link to={ownVersionLink(trip)} className="btn-primary ad-trip-cta no-underline">{t('adTrip.cta')}</Link>
        {showEmail && <a href="#keep-trip" className="ad-trip-email">{t('adTrip.email')}</a>}
      </div>
    </section>
    </div>
  );
}
