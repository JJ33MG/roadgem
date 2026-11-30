import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/hooks/usePageTitle';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { PRICE_EUR, usePurchaseEvent } from '@/hooks/usePurchaseEvent';

interface Gift { code: string; kind: 'plus_year' | 'trip_pass'; paid: boolean; redeemed?: boolean; toName?: string | null; fromName?: string | null; message?: string | null }
const head = { fontWeight: 400, letterSpacing: '-0.035em' } as const;

/** The printable voucher, and the place to redeem it. */
export function GiftVoucherPage() {
  const { t } = useTranslation();
  usePageTitle(t('gift.voucher'));
  const { code = '' } = useParams<{ code: string }>();
  const { user, refreshUser } = useAuth();
  const [gift, setGift] = useState<Gift | null | 'missing'>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const kind = gift && gift !== 'missing' ? gift.kind : null;
  usePurchaseEvent(new URLSearchParams(window.location.search).get('paid') === '1' && Boolean(kind), kind === 'plus_year' ? PRICE_EUR.giftPlusYear : PRICE_EUR.giftTripPass);

  useEffect(() => {
    apiClient.get<Gift>(`/gifts/${encodeURIComponent(code)}`).then((r) => setGift(r.data?.code ? r.data : 'missing')).catch(() => setGift('missing'));
  }, [code]);

  // Only the voucher is printed: the header, footer and buttons step aside.
  useEffect(() => {
    document.body.classList.add('voucher-print');
    return () => document.body.classList.remove('voucher-print');
  }, []);

  async function redeem() {
    setBusy(true);
    setError(null);
    try {
      const r = await apiClient.post<{ kind: Gift['kind'] }>(`/gifts/${encodeURIComponent(code)}/redeem`);
      setDone(r.data.kind === 'plus_year' ? t('gift.redeemedPlus') : t('gift.redeemedPass'));
      await refreshUser();
      setGift((g) => (g && g !== 'missing' ? { ...g, redeemed: true } : g));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } }).response?.data?.error ?? '';
      setError(/already used/i.test(msg) ? t('gift.used') : /not paid/i.test(msg) ? t('gift.unpaid') : /not found/i.test(msg) ? t('gift.notFound') : t('gift.failed'));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href.split('?')[0]);
      setCopied(true);
    } catch {
      /* the link stays visible to copy by hand */
    }
  }

  if (gift === null) return <div className="flex justify-center py-80"><LoadingSpinner size={28} /></div>;
  if (gift === 'missing') return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]">{t('gift.notFound')}</p>;
  if (!gift.paid) return <p className="mx-auto max-w-[640px] px-16 py-80 text-center text-[19px]" role="status">{t('gift.unpaid')}</p>;

  const what = gift.kind === 'plus_year' ? t('gift.plusYear') : t('gift.tripPass');
  return (
    <div className="mx-auto max-w-[760px] px-16 py-40 md:py-[64px]">
      <article className="voucher rounded-card border-2 border-ink bg-paper p-32 md:p-40" aria-label={t('gift.voucher')}>
        <p className="text-[14px] text-muted">RoamGem · {t('gift.voucher')}</p>
        {gift.toName && <p className="mt-16 text-[20px] text-ink">{t('gift.for', { name: gift.toName })}</p>}
        <h1 className="mt-8 font-display text-[44px] leading-[1.05] text-ink md:text-[60px]" style={head}>{what}</h1>
        <p className="mt-12 max-w-[48ch] text-[18px]">{gift.kind === 'plus_year' ? t('gift.plusYearDesc') : t('gift.tripPassDesc')}</p>
        {gift.message && <blockquote className="mt-24 border-l-2 border-ink pl-16 text-[19px] italic text-ink" style={{ marginLeft: 0 }}>{gift.message}</blockquote>}
        {gift.fromName && <p className="mt-12 text-[18px] text-ink">{t('gift.from', { name: gift.fromName })}</p>}
        <div className="mt-32 border-t border-dashed border-rule pt-24">
          <p className="text-[15px] text-muted">{t('gift.code')}</p>
          <p className="num font-display text-[36px] tracking-[0.08em] text-ink" style={{ fontWeight: 500 }}>{gift.code}</p>
          <p className="mt-8 text-[16px] text-muted">{t('gift.redeemHow')}</p>
        </div>
      </article>

      <div className="no-print mt-24 flex flex-wrap gap-12">
        <Button onClick={() => window.print()}>{t('gift.print')}</Button>
        <Button onClick={() => void copy()}>{copied ? t('gift.copied') : t('gift.copyLink')}</Button>
        {gift.redeemed ? (
          <p className="self-center text-ink" style={{ fontWeight: 500 }}>{done ?? t('gift.used')}</p>
        ) : user ? (
          <Button variant="primary" disabled={busy} onClick={() => void redeem()}>{busy ? t('gift.redeeming') : t('gift.redeem')}</Button>
        ) : (
          <Link to={`/login?next=${encodeURIComponent(`/gift/${gift.code}`)}`} className="btn-primary min-h-[48px] no-underline">{t('gift.loginToRedeem')}</Link>
        )}
      </div>
      {error && <p className="no-print mt-12 text-error" role="alert">{error}</p>}
    </div>
  );
}
