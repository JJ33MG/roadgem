import { usePageTitle } from '@/hooks/usePageTitle';
import { TripPlanner } from '@/components/planner/TripPlanner';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { planFromQuery } from '@/lib/tripPlan';

/** The planner on its own page, for travellers who come straight to "Plan a trip". */
export function SearchFormPage() {
  const { t } = useTranslation();
  usePageTitle(t('nav.plan'));
  // A ready-made trip or a cost page opens the planner with its start, end, days and vehicle filled in.
  const initial = planFromQuery(useLocation().search);
  return (
    <section className="mx-auto max-w-[760px] px-16 py-40 md:py-[64px]">
      <h1 className="font-display text-[40px] leading-[1.05] text-ink md:text-[56px]" style={{ fontWeight: 400, letterSpacing: '-0.035em' }}>
        {t('nav.plan')}
      </h1>
      <p className="mt-12 max-w-[44ch] text-[19px]">{t('planner.pageLead')}</p>
      <div className="mt-32">
        <TripPlanner initial={initial} />
      </div>
    </section>
  );
}
