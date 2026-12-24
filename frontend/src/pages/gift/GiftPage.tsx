import { PRICE_EUR } from '@/hooks/usePurchaseEvent';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { Button, Panel } from '@/components/ui';
import { formatMoney } from '@/i18n/format';
import { pixelEvent } from '@/lib/pixel';
import { trackFunnel } from '@/lib/funnel';

type Kind = 'plus_year' | 'trip_pass';
const PRICE: Record<Kind, number> = { plus_year: PRICE_EUR.giftPlusYear, trip_pass: PRICE_EUR.giftTripPass };
const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;
const field = 'mt-8 min-h-[48px] w-full rounded-input border border-rule bg-paper px-12 text-[17px] text-ink';

/** Buy a year of Plus or a Trip pass as a gift; Stripe takes the payment, then the voucher page opens. */
export function GiftPage() {
  const { t } = useTranslation();
  usePageTitle(t('gift.title'));
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind>('plus_year');
  const [toName, setToName] = useState('');
  const [fromName, setFromName] = useState('');
  const [message, setMessage] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The gift offer was opened (24 Dec funnel).
  useEffect(() => trackFunnel('offer_open', 'gift'), []);

  async function buy(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      pixelEvent('InitiateCheckout');
      const res = await apiClient.post<{ url: string }>('/gifts/checkout', { kind, toName, fromName, message });
      window.location.href = res.data.url;
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response?.status;
      setError(status === 503 ? t('gift.notOpen') : t('gift.failed'));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[880px] px-16 py-40 md:py-[64px]">
      <h1 className="font-display text-[40px] leading-[1.05] text-ink md:text-[56px]" style={head}>{t('gift.title')}</h1>
      <p className="mt-12 max-w-[56ch] text-[19px]">{t('gift.lead')}</p>

      <form onSubmit={buy} className="mt-32 grid gap-24">
        <fieldset className="grid gap-12 md:grid-cols-2" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="mb-12 text-[20px] text-ink" style={{ fontWeight: 500 }}>{t('gift.choose')}</legend>
          {(['plus_year', 'trip_pass'] as Kind[]).map((k) => (
            <label key={k} className={`block cursor-pointer rounded-card border p-24 ${kind === k ? 'border-ink bg-paper' : 'border-rule bg-paper'}`} style={kind === k ? { boxShadow: 'inset 0 0 0 1px var(--color-ink)' } : undefined}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              <span className="block text-[20px] text-ink" style={{ fontWeight: 500 }}>{k === 'plus_year' ? t('gift.plusYear') : t('gift.tripPass')}</span>
              <span className="num mt-8 block font-display text-[44px] text-ink" style={head}>{formatMoney(PRICE[k], undefined, { whole: k === 'plus_year' })}</span>
              <span className="mt-8 block">{k === 'plus_year' ? t('gift.plusYearDesc') : t('gift.tripPassDesc')}</span>
            </label>
          ))}
        </fieldset>

        <Panel>
          <div className="grid gap-16 md:grid-cols-2">
            <label className="block text-ink">{t('gift.toName')}<input className={field} value={toName} maxLength={60} onChange={(e) => setToName(e.target.value)} /></label>
            <label className="block text-ink">{t('gift.fromName')}<input className={field} value={fromName} maxLength={60} onChange={(e) => setFromName(e.target.value)} /></label>
          </div>
          <label className="mt-16 block text-ink">{t('gift.message')}<textarea className={`${field} py-12`} rows={3} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
          <Button type="submit" variant="primary" className="mt-24 w-full" disabled={busy}>
            {busy ? t('gift.buying') : t('gift.buy', { price: formatMoney(PRICE[kind], undefined, { whole: kind === 'plus_year' }) })}
          </Button>
          {error && <p className="mt-12 text-error" role="alert">{error}</p>}
        </Panel>
      </form>

      <section aria-labelledby="gift-how" className="mt-56">
        <h2 id="gift-how" className="font-display text-[32px] text-ink" style={head}>{t('gift.howTitle')}</h2>
        <ol className="mt-16 grid gap-8 pl-24">
          {['gift.how1', 'gift.how2', 'gift.how3'].map((k) => <li key={k}>{t(k)}</li>)}
        </ol>
      </section>

      <form
        className="mt-40 flex flex-wrap items-end gap-12 border-t border-rule pt-24"
        onSubmit={(e) => { e.preventDefault(); if (code.trim()) navigate(`/gift/${encodeURIComponent(code.trim().toUpperCase())}`); }}
      >
        <label className="block min-w-[220px] flex-1 text-ink">{t('gift.haveCode')}<input className={field} value={code} placeholder="RG-XXXX-XXXX" onChange={(e) => setCode(e.target.value)} /></label>
        <Button type="submit">{t('gift.go')}</Button>
      </form>
    </div>
  );
}
