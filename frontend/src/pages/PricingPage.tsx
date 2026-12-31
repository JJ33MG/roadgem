import { PRICE_EUR } from '@/hooks/usePurchaseEvent';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSubscription } from '@/hooks/useSubscription';
import axios from 'axios';
import { apiClient, apiErrorText } from '@/lib/apiClient';
import { Button, Panel } from '@/components/ui';
import { Trans, useTranslation } from 'react-i18next';
import { formatMoney } from '@/i18n/format';
import { pixelEvent } from '@/lib/pixel';
import { trackFunnel } from '@/lib/funnel';
import { ConsentStep } from '@/components/checkout/ConsentStep';
import { lastTrip } from '@/lib/lastTrip';
import { DEMO } from '@/components/home/demoTrip';
import { OPERATOR } from '@/pages/legal/LegalLayout';
import { OFFER_EUR, activeOffer, countdown, endOffer } from '@/lib/offer';

const FREE = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `pricing.free${n}`);
const PASS = ['pricing.pass1', 'pricing.everyGem', 'pricing.filters', 'pricing.cheapest', 'pricing.pdf', 'pricing.pass6'];
const PLUS = ['pricing.plus1', 'pricing.everyGem', 'pricing.filters', 'pricing.cheapest', 'pricing.pdf', 'pricing.plus6', 'pricing.plus7', 'pricing.plus8', 'pricing.plus9'];
const FAQS = [1, 2, 3, 4, 5, 6].map((n) => ({ q: `pricing.q${n}`, a: `pricing.a${n}` }));

const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

export function PricingPage() {
  const { t } = useTranslation();
  usePageTitle(t('nav.pricing'));
  const { user } = useAuth();
  const { isPremium } = useSubscription();
  const navigate = useNavigate();
  const [seen] = useState(lastTrip);
  const [params] = useSearchParams();
  // Back from signup with the plan chosen before (launch review, 16 Dec). The consent box is never ticked for the
  // buyer: the EU withdrawal waiver must be an explicit tick on this page, so it starts unticked and we say so.
  const returnedPlan = params.get('plan') === 'yearly' ? 'yearly' : params.get('plan') === 'monthly' ? 'monthly' : null;
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [plan, setPlan] = useState<'monthly' | 'yearly'>(returnedPlan ?? 'monthly');
  const [error, setError] = useState<string | null>(null);
  // The discount popup's offer (24 Dec), while its 24 hours run: the first month at €4.50, monthly plan only. The
  // server decides with the signed token; this only shows it and sends the token along.
  const [offer, setOffer] = useState(() => activeOffer());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!offer) return;
    const id = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (Date.parse(offer.expiresAt) <= n) setOffer(null);
    }, 1000);
    return () => window.clearInterval(id);
  }, [offer]);
  const withOffer = !!offer && plan === 'monthly' && !isPremium;

  // The Plus offer was opened (24 Dec funnel); not for those who already have Plus.
  useEffect(() => {
    if (!isPremium) trackFunnel('offer_open', 'plus');
  }, [isPremium]);

  // On a phone Plus sits below the fold: bring it into view for the tick.
  const resuming = !!returnedPlan && !!user;
  // The consent step (25 Dec): "Start Plus" is always active; the withdrawal tick is asked after the click, in a
  // small dialog. Back from signup the click was already made, so the step is open (the box unticked, as the law asks).
  const [step, setStep] = useState(resuming && !isPremium);
  useEffect(() => {
    if (resuming) document.getElementById('plus')?.scrollIntoView?.({ block: 'center' });
  }, [resuming]);

  async function startPlus() {
    if (!user) {
      navigate(`/signup?next=${encodeURIComponent(`/pricing?plan=${plan}${offer ? '&offer=popup50' : ''}`)}`);
      return;
    }
    // EU consumer law: never a checkout without the buyer's express tick. Without it, the step asks for it.
    if (!agree) {
      setStep(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      pixelEvent('InitiateCheckout');
      const res = await apiClient.post<{ url: string }>('/stripe/create-checkout-session', { plan, consent: agree, ...(withOffer && offer ? { offer: offer.token } : {}) });
      if (res.data.url) window.location.href = res.data.url;
    } catch (err) {
      // The offer ended (24 hours over) or does not apply (a first month only): gone for good, the normal price stays.
      if (withOffer && axios.isAxiosError(err) && (err.response?.status === 410 || err.response?.status === 409)) {
        endOffer();
        setOffer(null);
        setError(err.response?.status === 410 ? t('offer.ended', { regular: formatMoney(PRICE_EUR.plusMonthly, undefined, { whole: true }) }) : t('offer.firstOnly'));
        return;
      }
      // Never Plus without paying: the real reason is shown (the direct upgrade is gone, launch review 16 Dec).
      setError(axios.isAxiosError(err) && err.response?.status === 503 ? t('pricing.paymentsSoon') : apiErrorText(err, t('pricing.startFailed')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1040px] px-16 py-40 md:px-40 md:py-[64px]">
      <h1 className="font-display text-[44px] leading-[1.04] text-ink md:text-[64px]" style={head}>{t('pricing.title')}</h1>
      <p className="mt-16 max-w-[44ch] text-[20px]">{t('pricing.lead')}</p>

      <div className="mt-40 grid gap-24 md:grid-cols-3">
        <section aria-labelledby="free-head" className="rounded-card border border-rule bg-paper p-24">
          <h2 id="free-head" className="text-[20px] text-ink" style={{ fontWeight: 500 }}>{t('pricing.free')}</h2>
          <p className="num mt-8 font-display text-[56px] text-ink" style={head}>{formatMoney(0, undefined, { whole: true })}</p>
          <ul className="mt-16 grid gap-8 p-0" style={{ listStyle: 'none' }}>
            {FREE.map((f) => <li key={f} className="border-t border-rule pt-8">{t(f)}</li>)}
          </ul>
          <Button className="mt-24 w-full" onClick={() => navigate('/plan')}>{t('nav.plan')}</Button>
        </section>

        <section aria-labelledby="pass-head" className="rounded-card border border-rule bg-paper p-24">
          <h2 id="pass-head" className="text-[20px] text-ink" style={{ fontWeight: 500 }}>Trip pass</h2>
          <p className="mt-8 text-ink">
            <span className="num font-display text-[56px]" style={head}>{formatMoney(4.99)}</span>
            <span className="ml-8 text-[18px] text-muted">{t('pricing.once')}</span>
          </p>
          <ul className="mt-16 grid gap-8 p-0" style={{ listStyle: 'none' }}>
            {PASS.map((f) => (
              <li key={f} className="border-t border-rule pt-8">
                {t(f)}
                {f === 'pricing.cheapest' && <span className="mt-[4px] block text-[15px] text-muted">{t('pricing.tollExample', { amount: formatMoney(DEMO.tollFreeSaves, undefined, { whole: true }), hours: DEMO.tollFreeHours })}</span>}
              </li>
            ))}
          </ul>
          {seen
            ? <Link to={`/trips/${seen.id}#trip-pass`} className="btn-primary mt-24 w-full no-underline">{t('pricing.passCtaTrip', { from: seen.from, to: seen.to })}</Link>
            : <Link to="/plan" className="btn-header mt-24 w-full no-underline" aria-label={t('pricing.passCta')}>{t('pricing.passCta')}</Link>}
          <p className="mt-8 text-[15px] text-muted">{t('pricing.passNote')}</p>
        </section>

        <Panel id="plus" aria-labelledby="plus-head">
          <h2 id="plus-head" className="text-[20px] text-ink" style={{ fontWeight: 500 }}>Plus</h2>
          {withOffer && offer ? (
            <>
              <p className="mt-8 inline-block rounded-btn bg-accent-soft px-12 py-4 text-[15px] text-ink" style={{ fontWeight: 600 }}>{t('offer.pricingBadge', { price: formatMoney(OFFER_EUR) })}</p>
              <p className="mt-8 text-ink">
                <span className="sr-only">{t('offer.priceLabel', { price: formatMoney(OFFER_EUR), regular: formatMoney(PRICE_EUR.plusMonthly, undefined, { whole: true }) })}</span>
                <span aria-hidden="true">
                  <del className="num mr-8 text-[24px] text-muted">{formatMoney(PRICE_EUR.plusMonthly, undefined, { whole: true })}</del>
                  <span className="num font-display text-[56px]" style={head}>{formatMoney(OFFER_EUR)}</span>
                </span>
              </p>
              <p className="mt-4 text-[15px] text-muted">{t('offer.pricingNote', { price: formatMoney(OFFER_EUR), regular: formatMoney(PRICE_EUR.plusMonthly, undefined, { whole: true }), time: countdown(Date.parse(offer.expiresAt) - now) })}</p>
            </>
          ) : (
            <p className="mt-8 text-ink">
              <span className="num font-display text-[56px]" style={head}>{formatMoney(plan === 'yearly' ? PRICE_EUR.plusYearly : PRICE_EUR.plusMonthly, undefined, { whole: true })}</span>
              <span className="ml-8 text-[18px] text-muted">{plan === 'yearly' ? t('pricing.aYear') : t('pricing.aMonth')}</span>
            </p>
          )}
          {offer && plan === 'yearly' && !isPremium && <p className="mt-4 text-[15px] text-muted">{t('offer.monthlyOnly')}</p>}
          <div role="radiogroup" aria-label={t('pricing.pay')} className="mt-12 grid grid-cols-2 gap-8">
            {(['monthly', 'yearly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={plan === p}
                aria-label={p === 'monthly' ? t('pricing.monthlyLabel', { price: formatMoney(PRICE_EUR.plusMonthly, undefined, { whole: true }) }) : t('pricing.yearlyLabel', { price: formatMoney(PRICE_EUR.plusYearly, undefined, { whole: true }) })}
                onClick={() => setPlan(p)}
                className={`min-h-[48px] rounded-btn border px-12 text-[16px] ${plan === p ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink'}`}
                style={{ fontWeight: 500 }}
              >
                {p === 'monthly' ? t('pricing.monthly') : t('pricing.yearlySave')}
              </button>
            ))}
          </div>
          <ul className="mt-16 grid gap-8 p-0" style={{ listStyle: 'none' }}>
            {PLUS.map((f) => <li key={f} className="border-t border-rule pt-8 text-ink">{t(f)}</li>)}
          </ul>
          {isPremium ? (
            <p className="mt-24 text-ink" style={{ fontWeight: 500 }}>{t('pricing.havePlus')}</p>
          ) : (
            <>
              {returnedPlan && user && !agree && <p className="mt-16 text-ink" role="status" style={{ fontWeight: 500 }}>{t('pricing.resume')}</p>}
              <Button variant="primary" className="mt-16 w-full" onClick={() => { if (!user) return void startPlus(); setError(null); setStep(true); }} disabled={busy}>
                {busy ? t('pricing.startingPlus') : t('pricing.startPlus')}
              </Button>
              <ConsentStep
                open={step && !!user}
                id="consent-plus"
                summary={`RoamGem Plus · ${withOffer && offer ? formatMoney(OFFER_EUR) : formatMoney(plan === 'yearly' ? PRICE_EUR.plusYearly : PRICE_EUR.plusMonthly, undefined, { whole: true })} ${withOffer && offer ? '' : plan === 'yearly' ? t('pricing.aYear') : t('pricing.aMonth')}`.trim()}
                note={returnedPlan && !agree ? t('pricing.resume') : undefined}
                checked={agree}
                onChange={setAgree}
                busy={busy}
                busyLabel={t('pricing.startingPlus')}
                error={error}
                onContinue={() => void startPlus()}
                onClose={() => setStep(false)}
              />
            </>
          )}
          {error && !(step && user) && <p className="mt-12 text-error" role="alert">{error}</p>}
        </Panel>
      </div>
      <p className="mt-24 text-[17px]">
        <Trans i18nKey="pricing.contact" values={{ email: OPERATOR.email }} components={{ m: <a href={`mailto:${OPERATOR.email}`} /> }} />
      </p>

      <section aria-labelledby="faq-head" className="mt-80">
        <h2 id="faq-head" className="font-display text-[32px] text-ink md:text-[40px]" style={head}>{t('pricing.questions')}</h2>
        <dl className="mt-16">
          {FAQS.map((f) => (
            <div key={f.q} className="border-t border-rule py-20">
              <dt className="text-[19px] text-ink" style={{ fontWeight: 500 }}>{t(f.q)}</dt>
              <dd className="mt-[6px] max-w-[60ch]" style={{ marginLeft: 0 }}>{t(f.a)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
