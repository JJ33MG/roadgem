import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/lib/apiClient';
import { Modal } from '@/components/utility/Modal';

const REASONS = ['illegal', 'private', 'hateful', 'copyright', 'spam', 'other'] as const;

/** "Report this photo" (30 Nov, Digital Services Act): anyone can flag a photo with a reason; the team decides. */
export function ReportPhoto({ postId }: { postId: string }) {
  return <ReportContent id={postId} url={`/community/posts/${postId}/report`} kind="photo" />;
}

/** The same report for a traveller's note on a gem (12 Dec). */
export function ReportNote({ ratingId }: { ratingId: string }) {
  return <ReportContent id={ratingId} url={`/community/gem-ratings/${ratingId}/report`} kind="note" />;
}

function ReportContent({ id, url, kind }: { id: string; url: string; kind: 'photo' | 'note' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number] | ''>('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function send() {
    setState('sending');
    try {
      await apiClient.post(url, { reason, note: note.trim() });
      setState('sent');
    } catch {
      setState('error');
    }
  }

  const close = () => { setOpen(false); setReason(''); setNote(''); setState('idle'); };

  return (
    <>
      <button type="button" className="cm-report text-[14px] text-muted underline" onClick={() => setOpen(true)}>{t('report.open')}</button>
      <Modal isOpen={open} onClose={close} title={t(kind === 'note' ? 'report.titleNote' : 'report.title')}>
        {state === 'sent' ? (
          <p role="status">{t(kind === 'note' ? 'report.thanksNote' : 'report.thanks')}</p>
        ) : (
          <div className="grid gap-12">
            <fieldset className="grid gap-8">
              <legend className="mb-4 text-[16px]">{t('report.why')}</legend>
              {REASONS.map((r) => (
                <label key={r} className="flex items-center gap-8 text-[16px]">
                  <input type="radio" name={`report-${id}`} value={r} checked={reason === r} onChange={() => setReason(r)} />
                  {t(`report.${r}`)}
                </label>
              ))}
            </fieldset>
            <label className="grid gap-4 text-[15px] text-muted">
              {t('report.note')}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} className="rounded-btn border border-rule bg-paper p-8 text-ink" />
            </label>
            {state === 'error' && <p role="alert" className="text-[15px] text-error">{t('report.failed')}</p>}
            <button type="button" className="btn-primary" disabled={!reason || state === 'sending'} onClick={send}>
              {state === 'sending' ? t('report.sending') : t('report.send')}
            </button>
          </div>
        )}
      </Modal>
    </>
  );
}
