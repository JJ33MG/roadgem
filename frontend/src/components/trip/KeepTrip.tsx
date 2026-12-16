import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Panel } from '@/components/ui';
import { apiClient } from '@/lib/apiClient';

/**
 * "Keep this trip" (launch review, 16 Dec): the link to the trip by email (the address is not stored), and for a
 * visitor without an account a way to save it: signup brings them back here, and the trip joins the new account.
 */
export function KeepTrip({ tripId, signedIn }: { tripId: string; signedIn: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    const to = email.trim();
    if (!to) return;
    setBusy(true);
    setNote(null);
    try {
      await apiClient.post(`/trips/${encodeURIComponent(tripId)}/email`, { email: to });
      setNote({ ok: true, text: t('keep.sent', { email: to }) });
    } catch {
      setNote({ ok: false, text: t('keep.failed') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="mt-20 p-16" role="region" aria-labelledby={`${id}-head`}>
      <h2 id={`${id}-head`} className="text-[19px] text-ink" style={{ fontWeight: 500 }}>{t('keep.title')}</h2>
      <form className="mt-8 grid gap-8 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={(e) => void send(e)}>
        <label htmlFor={`${id}-email`} className="text-[16px] sm:col-span-2">{t('keep.emailLabel')}</label>
        <input
          id={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={254}
          className="input-field"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button type="submit" disabled={busy || !email.trim()}>{busy ? t('keep.sending') : t('keep.send')}</Button>
      </form>
      {note && <p className={`mt-8 text-[16px] ${note.ok ? 'text-ink' : 'text-error'}`} role="status">{note.text}</p>}
      <p className="mt-8 text-[15px] text-muted">{t('keep.privacy')}</p>
      {!signedIn && (
        <p className="mt-12 flex flex-wrap items-center gap-x-12 gap-y-4 border-t border-rule pt-12 text-[16px]">
          <span>{t('keep.saveBody')}</span>
          <Link to={`/signup?next=${encodeURIComponent(`/trips/${tripId}`)}`} className="text-ink underline" style={{ fontWeight: 500 }}>{t('keep.save')}</Link>
        </p>
      )}
    </Panel>
  );
}
