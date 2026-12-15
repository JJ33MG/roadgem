import { usePageTitle } from '@/hooks/usePageTitle';
import { InvitePanel } from '@/components/community/InvitePanel';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Route, Wallet, Crown, Plus, ArrowRight, CheckCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useUserTrips } from '@/hooks/useUserTrips';
import { useSubscription } from '@/hooks/useSubscription';
import { useManageSubscription } from '@/hooks/useManageSubscription';
import { SavedTripCard } from '@/components/display/SavedTripCard';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { apiClient } from '@/lib/apiClient';
import { useEffect, useState } from 'react';
import { formatDate, formatMoney, formatNumber } from '@/i18n/format';
import { useTranslation } from 'react-i18next';
import { PRICE_EUR, usePurchaseEvent } from '@/hooks/usePurchaseEvent';
import { AccountData } from '@/components/account/AccountData';

const fadeUp = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } };
const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.08 } } };

export function DashboardPage() {
  const { t } = useTranslation();
  usePageTitle(t('nav.myTrips'));
  const [searchParams] = useSearchParams();
  const justUpgraded = searchParams.get('upgraded') === 'true';
  usePurchaseEvent(justUpgraded && searchParams.has('plan'), searchParams.get('plan') === 'yearly' ? PRICE_EUR.plusYearly : PRICE_EUR.plusMonthly);
  const { user, refreshUser } = useAuth();
  const { trips, isLoading, error } = useUserTrips();
  const { isPremium, subscriptionExpires } = useSubscription();
  // Back from paying for Plus: Stripe tells us a moment later, so ask for the account again every 2 s
  // (at most 10 times) until it shows Plus.
  const [upgradeTries, setUpgradeTries] = useState(0);
  useEffect(() => {
    if (!justUpgraded || isPremium || upgradeTries >= 10) return;
    const timer = setTimeout(() => {
      refreshUser().catch(() => undefined).finally(() => setUpgradeTries((n) => n + 1));
    }, 2000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justUpgraded, isPremium, upgradeTries]);
  const { downgrade, isLoading: isSubscriptionLoading } = useManageSubscription();
  const [portalLoading, setPortalLoading] = useState(false);
  // Invoices, card and cancelling in Stripe's customer portal (30 Nov).
  async function openPortal() {
    setPortalLoading(true);
    try {
      const res = await apiClient.post<{ url: string }>('/stripe/portal', {});
      window.location.href = res.data.url;
    } catch {
      setStripeError(t('dash.billingFailed'));
      setPortalLoading(false);
    }
  }
  const [stripeError, setStripeError] = useState<string | null>(null);



  const totalDistance = trips.reduce((sum, t) => sum + t.totalDistance, 0);
  const totalSpent = trips.reduce((sum, t) => sum + t.totalCost, 0);

  const stats = [
    { icon: MapPin, label: t('dash.tripsPlanned'), value: formatNumber(trips.length) },
    { icon: Route, label: t('dash.totalDistance'), value: `${formatNumber(Math.round(totalDistance))} km` },
    { icon: Wallet, label: t('dash.totalCost'), value: formatMoney(Math.round(totalSpent), undefined, { whole: true }) },
  ];

  return (
    <div className="section py-40">
      <motion.div initial="hidden" animate="visible" variants={stagger}>
        {/* Header */}
        <motion.div variants={fadeUp} transition={{ duration: 0.4 }}>
          <h1 className="text-heading font-display font-w360 text-starlight">
            {user?.name ? t('dash.hey', { name: user.name }) : t('dash.title')}
          </h1>
          <p className="mt-8 text-body-sm text-silver">{t('dash.lead')}</p>
        </motion.div>

        <div className="mt-24"><InvitePanel /></div>

        {/* Stats */}
        <motion.div variants={fadeUp} transition={{ duration: 0.4 }} className="mt-32 grid gap-16 sm:grid-cols-3">
          {stats.map(({ icon: Icon, label, value }) => (
            <div key={label} className="card flex items-center gap-16">
              <div className="flex h-40 w-40 flex-shrink-0 items-center justify-center rounded-full bg-mercury-blue/15">
                <Icon size={18} className="text-mercury-blue" />
              </div>
              <div>
                <p className="text-caption text-silver">{label}</p>
                <p className="mt-4 text-heading-sm font-display font-w480 text-starlight">{value}</p>
              </div>
            </div>
          ))}
        </motion.div>

        {/* Upgrade success banner */}
        {justUpgraded && (
          <motion.div
            variants={fadeUp}
            transition={{ duration: 0.4 }}
            className="mt-24 flex items-center gap-12 rounded-container border border-green-500/30 bg-green-500/10 px-16 py-12"
          >
            <CheckCircle size={18} className="flex-shrink-0 text-green-400" />
            <p className="text-body-sm text-green-400">{t('dash.upgraded')}</p>
          </motion.div>
        )}

        {/* Subscription */}
        <motion.div
          variants={fadeUp}
          transition={{ duration: 0.4 }}
          className={`mt-24 rounded-container border p-24 ${isPremium ? 'border-mercury-blue/30 bg-mercury-blue/5' : 'border-starlight/10 bg-starlight/[0.03]'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-16">
            <div className="flex items-center gap-12">
              <Crown size={20} className={isPremium ? 'text-mercury-blue' : 'text-lead'} />
              <div>
                <p className="text-body-sm font-w480 text-starlight">
                  {isPremium ? t('dash.plusPlan') : t('dash.freePlan')}
                </p>
                {isPremium && subscriptionExpires ? (
                  <p className="mt-2 text-caption text-silver">
                    {t(user?.plusCancelled ? 'dash.endsOn' : 'dash.renews', { date: formatDate(String(subscriptionExpires), undefined, { day: 'numeric', month: 'long', year: 'numeric' }) })}
                  </p>
                ) : (
                  <p className="mt-2 text-caption text-silver">{t('dash.freeNote')}</p>
                )}
              </div>
            </div>
            <div className="flex flex-col items-end gap-6">
              {isPremium ? (
                <div className="flex flex-wrap justify-end gap-8">
                  {user?.hasSubscription && (
                    <button onClick={openPortal} disabled={portalLoading} className="btn-header text-body-sm">{t('dash.billing')}</button>
                  )}
                  {user?.hasSubscription && !user.plusCancelled && (
                    <button onClick={downgrade} disabled={isSubscriptionLoading} className="btn-header text-body-sm">
                      {t('dash.stopPlus')}
                    </button>
                  )}
                </div>
              ) : (
                <Link to="/pricing" className="btn-primary inline-flex items-center gap-8 text-body-sm">
                  <><Crown size={14} /> {t('dash.getPlus', { price: formatMoney(9, undefined, { whole: true }) })} <ArrowRight size={14} /></>
                </Link>
              )}
              {stripeError && <p className="text-caption text-red-400">{stripeError}</p>}
            </div>
          </div>
        </motion.div>

        {/* Trips */}
        <motion.div variants={fadeUp} transition={{ duration: 0.4 }} className="mt-40">
          <div className="flex items-center justify-between">
            <h2 className="text-heading-sm font-display font-w480 text-starlight">{t('dash.yourTrips')}</h2>
            <Link to="/plan" className="btn-header flex items-center gap-8 text-body-sm">
              <Plus size={16} /> {t('dash.planNew')}
            </Link>
          </div>

          {isLoading && (
            <div className="flex justify-center py-56">
              <LoadingSpinner size={32} />
            </div>
          )}

          {error && (
            <div className="mt-16 rounded-container border border-red-500/30 bg-red-500/10 px-16 py-12">
              <p className="text-body-sm text-red-400">{error}</p>
            </div>
          )}

          {!isLoading && trips.length === 0 && (
            <div className="mt-24 rounded-container border border-dashed border-starlight/20 py-56 text-center">
              <MapPin size={32} className="mx-auto text-lead" />
              <p className="mt-16 text-body-sm text-silver">{t('dash.noTrips')}</p>
              <Link to="/plan" className="btn-primary mt-16 inline-block">
                {t('dash.planFirst')}
              </Link>
            </div>
          )}

          <div className="mt-24 grid gap-16 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip) => (
              <SavedTripCard key={trip.id} trip={trip} />
            ))}
          </div>
        </motion.div>

        <AccountData />
      </motion.div>
    </div>
  );
}
