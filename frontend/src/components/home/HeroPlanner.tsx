import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CityField } from '@/components/planner/CityField';
import { RENTAL_CHOICES, VEHICLES, type VehicleChoice } from '@/lib/tripPlan';
import { planLink } from '@/pages/roads/roadTypes';

/**
 * The planner in the homepage hero: start, end, days and vehicle. "Plan my trip" opens the full
 * planner with these fields filled in and planning already running (see SearchFormPage), so the
 * days check, the progress, the errors and the trip limit all stay in one place.
 */
export function HeroPlanner() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ids = { from: useId(), to: useId(), days: useId() };
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [days, setDays] = useState('3');
  const [vehicle, setVehicle] = useState<VehicleChoice>('campervan');
  const [missing, setMissing] = useState(false);

  const pill = (v: VehicleChoice) => (
    <button
      key={v}
      type="button"
      role="radio"
      aria-checked={vehicle === v}
      onClick={() => setVehicle(v)}
      className={`min-h-[44px] rounded-full border px-[14px] text-[15px] ${vehicle === v ? 'border-home-teal bg-home-teal text-home-cream-2' : 'border-home-sand bg-home-cream-2 text-home-ground'}`}
      style={{ fontWeight: 600 }}
    >
      {t(`vehicle.${v}`)}
    </button>
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!from.trim() || !to.trim()) {
      setMissing(true);
      return;
    }
    const n = Math.min(30, Math.max(1, Math.round(Number(days)) || 3));
    navigate(planLink({ from: from.trim(), to: to.trim(), days: n, vehicle }), { state: { autoStart: true } });
  }

  return (
    <form
      id="plan"
      aria-label={t('planner.form')}
      onSubmit={submit}
      noValidate
      className="theme-cream mt-32 scroll-mt-[96px] rounded-[24px] bg-home-cream p-16 text-home-ground shadow-[0_30px_80px_rgba(0,0,0,0.45)] sm:p-20"
    >
      <div className="grid grid-cols-1 gap-12 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_104px]">
        <CityField id={ids.from} label={t('planner.from')} value={from} placeholder="Utrecht" onChange={setFrom} />
        <CityField id={ids.to} label={t('planner.to')} value={to} placeholder="Annecy" onChange={setTo} />
        <label htmlFor={ids.days} className="flex flex-col gap-[6px] text-[16px] text-muted" style={{ fontWeight: 500 }}>
          {t('planner.days')}
          <input
            id={ids.days}
            type="number"
            inputMode="numeric"
            min={1}
            max={30}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="h-[56px] w-full rounded-input border border-rule bg-paper px-16 text-[19px] text-ink"
          />
        </label>
      </div>
      {missing && <p className="mt-8 text-error" role="alert">{t('planner.missing')}</p>}
      <div className="mt-12 flex flex-wrap items-center gap-8">
        <div role="radiogroup" aria-label={t('planner.travellingBy')} className="flex flex-wrap gap-8">
          {VEHICLES.map((v) => pill(v))}
        </div>
        {/* "I'll rent" (10 Dec): its own row on the hero, so the own vehicles keep one line. */}
        <div role="radiogroup" aria-label={t('planner.illRent')} className="flex flex-wrap items-center gap-8">
          <span aria-hidden="true" className="text-[15px] text-home-ground opacity-70" style={{ fontWeight: 600 }}>{t('planner.illRent')}</span>
          {RENTAL_CHOICES.map((v) => pill(v))}
        </div>
        <button type="submit" className="ml-auto min-h-[52px] w-full rounded-full bg-home-ground px-24 text-[17px] text-home-cream sm:w-auto" style={{ fontWeight: 600 }}>
          {t('planner.planMyTrip')}
        </button>
      </div>
    </form>
  );
}
