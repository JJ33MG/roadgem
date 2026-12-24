import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { Modal } from '@/components/utility/Modal';
import { CheckoutConsent } from '@/components/checkout/CheckoutConsent';
import { LANGUAGES, currentLang } from '@/i18n';
import { formatMoney } from '@/i18n/format';
import { pixelEvent } from '@/lib/pixel';
import { trackFunnel } from '@/lib/funnel';
import { buyKidsBook, downloadKidsBook, kidsBookPreview, kidsBookStatus, sampleBookUrl, splitNames, type KidsBookStatus } from '@/lib/kidsBook';

type Props = {
  tripId: string;
  /** Back from Stripe (?book=ok): open by itself and wait for the payment to arrive. */
  paidReturn?: boolean;
  pollMs?: number;
};

/**
 * The Onderweg-boekje (15 Dec): a printable activity book for children (4–10) made from this trip: car bingo with
 * what the route really passes, colouring pages of the stops, a map to tick off, a quiz and a certificate.
 * A preview of three pages first; €3.99 for the trip, free with Plus. The names are only printed, never saved.
 */
export function KidsBook({ tripId, paidReturn = false, pollMs = 2000 }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(paidReturn);
  const [status, setStatus] = useState<KidsBookStatus | null>(null);
  const [lang, setLang] = useState<string>(currentLang());
  const [names, setNames] = useState('');
  const [preview, setPreview] = useState<{ pages: string[]; total: number } | null>(null);
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState<'preview' | 'pdf' | 'buy' | null>(null);
  const [agree, setAgree] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // again after React's development double mount
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    let tries = paidReturn ? 10 : 1;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      kidsBookStatus(tripId)
        .then((s) => {
          if (!alive.current) return;
          setStatus(s);
          if (paidReturn && s.unlocked) setPaid(true);
          // Stripe tells us a moment after the payment page closes: ask again for a little while.
          else if (paidReturn && --tries > 0) timer = setTimeout(check, pollMs);
        })
        .catch(() => alive.current && setNote(t('kidsBook.failed')));
    };
    check();
    return () => clearTimeout(timer);
  }, [open, tripId, paidReturn, pollMs, t]);

  const price = formatMoney((status?.priceCents ?? 399) / 100);
  const kids = splitNames(names);

  async function showPreview() {
    setBusy('preview');
    setNote(null);
    try {
      setPreview(await kidsBookPreview(tripId, lang, kids));
      setShown(0);
    } catch {
      setNote(t('kidsBook.failed'));
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    setBusy('pdf');
    setNote(null);
    try {
      await downloadKidsBook(tripId, lang, kids);
    } catch {
      setNote(t('kidsBook.failed'));
    } finally {
      setBusy(null);
    }
  }

  async function buy() {
    setBusy('buy');
    setNote(null);
    try {
      pixelEvent('InitiateCheckout');
      window.location.href = await buyKidsBook(tripId, agree);
    } catch (err) {
      const code = (err as { response?: { status?: number } }).response?.status;
      setNote(code === 503 ? t('kidsBook.soon') : t('kidsBook.failed'));
      setBusy(null);
    }
  }

  return (
    <>
      <Button onClick={() => { setOpen(true); trackFunnel('offer_open', 'kids_book', tripId); }}>{t('kidsBook.button')}</Button>
      <Modal isOpen={open} title={t('kidsBook.title')} onClose={() => setOpen(false)}>
        <div id="kids-book" className="grid gap-16 text-[16px]">
          {paid && <p className="text-ink" role="status" style={{ fontWeight: 500 }}>{t('kidsBook.paid')}</p>}
          {paidReturn && !paid && status && !status.unlocked && <p role="status" className="text-muted">{t('kidsBook.waiting')}</p>}
          <p>{t('kidsBook.lead', { pages: status?.pages ?? 18 })}</p>

          <div className="grid gap-4">
            <label htmlFor="kb-lang" className="text-ink" style={{ fontWeight: 500 }}>{t('kidsBook.language')}</label>
            <select id="kb-lang" className="min-h-[48px] rounded-input border border-rule bg-paper px-12 text-[17px] text-ink" value={lang} onChange={(e) => { setLang(e.target.value); setPreview(null); }}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </div>
          <div className="grid gap-4">
            <label htmlFor="kb-names" className="text-ink" style={{ fontWeight: 500 }}>{t('kidsBook.names')}</label>
            <input id="kb-names" aria-describedby="kb-names-hint" className="input-field w-full" value={names} maxLength={90} autoComplete="off" placeholder={t('kidsBook.namesPlaceholder')} onChange={(e) => { setNames(e.target.value); setPreview(null); }} />
            <span id="kb-names-hint" className="text-[14px] text-muted">{t('kidsBook.namesHint')}</span>
          </div>

          {!preview && (
            <Button onClick={() => void showPreview()} disabled={busy !== null}>{busy === 'preview' ? t('kidsBook.previewing') : t('kidsBook.preview')}</Button>
          )}
          {preview && (
            <figure className="grid gap-8">
              <img src={preview.pages[shown]} alt={t('kidsBook.pageAlt', { n: shown + 1 })} className="w-full rounded-card border border-rule bg-white" />
              <div className="flex gap-8">
                {preview.pages.map((src, i) => (
                  <button key={i} type="button" onClick={() => setShown(i)} aria-label={t('kidsBook.pageAlt', { n: i + 1 })} aria-pressed={i === shown} className={`w-1/3 overflow-hidden rounded-card border ${i === shown ? 'border-ink' : 'border-rule'} bg-white`}>
                    <img src={src} alt="" className="block w-full" />
                  </button>
                ))}
              </div>
              <figcaption className="text-[14px] text-muted">{t('kidsBook.previewOf', { shown: preview.pages.length, total: preview.total })}</figcaption>
            </figure>
          )}

          {status?.unlocked ? (
            <div className="grid gap-8">
              {status.plus && <p>{t('kidsBook.freePlus')}</p>}
              <Button variant="primary" onClick={() => void download()} disabled={busy !== null}>{busy === 'pdf' ? t('kidsBook.downloading') : t('kidsBook.download')}</Button>
              <p className="text-[14px] text-muted">{t('kidsBook.printTip')}</p>
            </div>
          ) : status ? (
            <div className="grid gap-8">
              <p className="text-ink" style={{ fontWeight: 500 }}>{t('kidsBook.price', { price })}</p>
              <CheckoutConsent id="consent-book" checked={agree} onChange={setAgree} text={t('checkout.consentBook')} />
              <Button variant="primary" disabled={busy !== null || !agree} onClick={() => void buy()} aria-label={t('kidsBook.buy', { price })}>
                {busy === 'buy' ? t('trip.openingCheckout') : t('kidsBook.buy', { price })}
              </Button>
              <Link to="/pricing" className="text-[15px] underline">{t('kidsBook.plusLink')}</Link>
            </div>
          ) : null}
          <a href={sampleBookUrl(lang)} target="_blank" rel="noopener noreferrer" className="text-[15px] underline">{t('kidsBook.sample')}</a>
          {note && <p role="status" className="text-[15px] text-muted">{note}</p>}
        </div>
      </Modal>
    </>
  );
}
