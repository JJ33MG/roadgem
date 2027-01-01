import { usePageTitle } from '@/hooks/usePageTitle';
import { TripPlanner } from '@/components/planner/TripPlanner';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { planFromQuery } from '@/lib/tripPlan';

/** The planner on its own page, for travellers who come straight to "Plan a trip". */
export function SearchFormPage() {
  const { t } = useTranslation();
  usePageTitle(t('meta.planTitle'));
  // A ready-made trip or a cost page opens the planner with its start, end, days and vehicle filled in.
  const location = useLocation();
  const navigate = useNavigate();
  const initial = planFromQuery(location.search);
  // The homepage form arrives with autoStart: planning begins at once. The mark is then dropped,
  // so a reload or the back button shows the filled-in planner without planning again.
  const [autoStart] = useState(() => Boolean((location.state as { autoStart?: boolean } | null)?.autoStart));
  useEffect(() => {
    if (autoStart) navigate(location.pathname + location.search, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className="mx-auto max-w-[760px] px-16 py-40 md:py-[64px]">
      <h1 className="font-display text-[34px] leading-[1.05] text-ink md:text-[50px]" style={{ fontWeight: 400, letterSpacing: '-0.035em', textWrap: 'balance', hyphens: 'manual' }}>
        {t('planner.title')}
      </h1>
      <p className="mt-12 max-w-[44ch] text-[19px]">{t('planner.pageLead')}</p>
      <div className="mt-32">
        <TripPlanner initial={initial} autoStart={autoStart} />
      </div>
    </section>
  );
}
