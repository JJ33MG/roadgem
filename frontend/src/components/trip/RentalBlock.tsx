import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { formatDate } from '@/i18n/format';
import { CAMPER_PARTNERS, DISCOVERCARS_URL, LOCALRENT_URL, camperSizes, carClasses, rentalcarsSearchUrl, type RentalPlan } from '@/lib/rental';

type Props = {
  plan: RentalPlan;
  /** Sends a partner link through RoamGem (/api/track/go), which adds the affiliate id and counts the click. */
  go: (href: string) => string;
};

const head = { fontWeight: 400, letterSpacing: '-0.03em' } as const;
const sponsored = { target: '_blank', rel: 'noopener noreferrer sponsored' } as const;

/**
 * The rental on the trip page (10 Dec). Planned with "Rental car" or "Rental campervan": the full block with
 * pickup, drop-off, dates and the classes or sizes to choose from. Planned with an own vehicle: a smaller
 * "Need a car? / No campervan of your own?" note with the same partner links. Never a price: the rental
 * site gives it for the dates.
 */
export function RentalBlock({ plan, go }: Props) {
  const { t } = useTranslation();
  const date = (iso: string) => formatDate(iso, undefined, { weekday: 'short', day: 'numeric', month: 'long' });
  const camper = plan.kind === 'campervan';
  const options = camper ? camperSizes(plan.travellers) : carClasses(plan.travellers);
  const headId = plan.rented ? 'rental-head' : 'rental-offer-head';

  const links = camper ? (
    <>
      {CAMPER_PARTNERS.map((p, i) => (
        <a key={p.id} href={go(p.url)} {...sponsored} className={`${i === 0 ? 'btn-primary' : 'btn-header'} w-full text-center no-underline sm:w-auto`}>
          {t('rental.on', { partner: p.name })}
        </a>
      ))}
    </>
  ) : (
    <>
      {/* DiscoverCars (RoamGem's own programme) first; Rentalcars.com opens with the places and dates filled in. */}
      <a href={go(DISCOVERCARS_URL)} {...sponsored} className="btn-primary w-full text-center no-underline sm:w-auto">{t('rental.compare')}</a>
      <a href={go(rentalcarsSearchUrl(plan))} {...sponsored} className="btn-header w-full text-center no-underline sm:w-auto">{t('rental.rentalcars')}</a>
      <a href={go(LOCALRENT_URL)} {...sponsored} className="btn-header w-full text-center no-underline sm:w-auto">Localrent</a>
    </>
  );

  if (!plan.rented) {
    return (
      <Panel id="rental" className="mt-24">
        <section aria-labelledby={headId}>
          <h3 id={headId} className="font-display text-[24px] text-ink" style={head}>{t(camper ? 'rental.needCamper' : 'rental.needCar')}</h3>
          <p className="mt-6">
            {t('rental.offerBody', { town: plan.pickup, start: date(plan.pickupDate), end: date(plan.dropoffDate) })}
          </p>
          <div className="mt-16 flex flex-wrap gap-8">{links}</div>
        </section>
      </Panel>
    );
  }

  return (
    <Panel id="rental" className="mt-24">
      <section aria-labelledby={headId}>
        <p className="text-[15px] text-muted" style={{ fontWeight: 500 }}>{t('rental.label')}</p>
        <h3 id={headId} className="font-display text-[28px] text-ink" style={head}>{t(camper ? 'rental.titleCamper' : 'rental.titleCar')}</h3>
        <dl className="mt-12 grid grid-cols-2 gap-8 sm:gap-12">
          <div className="rounded-part border border-rule bg-paper p-16">
            <dt className="text-[15px] text-muted">{t('rental.pickupLabel')}</dt>
            <dd className="m-0 text-[18px] text-ink" style={{ fontWeight: 500 }}>{plan.pickup}</dd>
            <dd className="m-0 text-[16px]">{date(plan.pickupDate)}</dd>
          </div>
          <div className="rounded-part border border-rule bg-paper p-16">
            <dt className="text-[15px] text-muted">{t('rental.dropoffLabel')}</dt>
            <dd className="m-0 text-[18px] text-ink" style={{ fontWeight: 500 }}>{plan.dropoff}</dd>
            <dd className="m-0 text-[16px]">{date(plan.dropoffDate)}</dd>
          </div>
        </dl>
        {plan.oneWay && <p className="mt-12 rounded-part border border-rule bg-paper px-16 py-12 text-[16px] text-ink-2" role="note">{t('rental.oneWay')}</p>}

        <ul aria-label={t(camper ? 'rental.sizes' : 'rental.classes')} className="mt-16 grid gap-8 p-0 sm:grid-cols-3" style={{ listStyle: 'none' }}>
          {options.map((o) => (
            <li key={o.id} className={`rounded-part border p-16 ${o.fits ? 'border-ink bg-paper' : 'border-rule bg-paper'}`}>
              <span className="block text-[18px] text-ink" style={{ fontWeight: 500 }}>{t(`rental.option.${o.id}`)}</span>
              <span className="block text-[16px]">{t(`rental.option.${o.id}Body`)}</span>
              {o.fits && <span className="mt-[6px] block text-[15px] text-ink" style={{ fontWeight: 500 }}>{t('rental.fits', { count: plan.travellers })}</span>}
              <span className="mt-[6px] block text-[15px] text-muted">{t('rental.priceOnSite')}</span>
            </li>
          ))}
        </ul>

        <p className="mt-16 text-[16px]">{t(camper ? 'rental.enterCamper' : 'rental.enterCar')}</p>
        <div className="mt-12 flex flex-wrap gap-8">{links}</div>
      </section>
    </Panel>
  );
}
