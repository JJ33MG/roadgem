import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Panel } from '@/components/ui';
import { apiClient } from '@/lib/apiClient';

type MailStatus = { email: boolean; followUps: boolean };
/** Asked once per page load: whether RoamGem can send mail at all (RESEND_API_KEY) and may offer the follow-ups. */
let statusAsk: Promise<MailStatus> | null = null;
function mailStatus(): Promise<MailStatus> {
  statusAsk ??= apiClient
    .get<MailStatus>('/trip-mail/status')
    .then((r) => ({ email: r.data?.email === true, followUps: r.data?.followUps === true }))
    // Unknown (an older server, a network blip): the mail as before, no follow-up offer.
    .catch(() => ({ email: true, followUps: false }));
  return statusAsk;
}
/** For tests. */
export function resetMailStatusForTest() {
  statusAsk = null;
}

/**
 * "Keep this trip" (launch review, 16 Dec): the link to the trip by email, and for a visitor without an account a way
 * to save it: signup brings them back here, and the trip joins the new account. "Send me this trip" (24 Dec): an
 * optional, unticked box for two short follow-ups about this trip; only then is the address kept (and deleted by the
 * unsubscribe link in every mail). The field hides itself when the server cannot send mail (feature flag).
 */
export function KeepTrip({ tripId, signedIn }: { tripId: string; signedIn: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const [email, setEmail] = useState('');
  const [followUps, setFollowUps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Shown while asking (no jump for the usual case); hidden once the server says it cannot mail.
  const [status, setStatus] = useState<MailStatus>({ email: true, followUps: false });

  useEffect(() => {
    let live = true;
    void mailStatus().then((s) => live && setStatus(s));
    return () => { live = false; };
  }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    const to = email.trim();
    if (!to) return;
    setBusy(true);
    setNote(null);
    const consent = status.followUps && followUps;
    try {
      const res = await apiClient.post<{ ok: boolean; followUps?: boolean }>(`/trips/${encodeURIComponent(tripId)}/email`, { email: to, followUps: consent });
      setNote({ ok: true, text: t(res?.data?.followUps ? 'keep.sentFollowUps' : 'keep.sent', { email: to }) });
    } catch {
      setNote({ ok: false, text: t('keep.failed') });
    } finally {
      setBusy(false);
    }
  }

  if (!status.email && signedIn) return null;

  return (
    <Panel id="keep-trip" className="mt-20 scroll-mt-[96px] p-16" role="region" aria-labelledby={`${id}-head`}>
      <h2 id={`${id}-head`} className="text-[19px] text-ink" style={{ fontWeight: 500 }}>{t('keep.title')}</h2>
      {status.email && (
        <>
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
            {status.followUps && (
              <div className="sm:col-span-2">
                <label className="flex items-start gap-[10px] text-[16px]">
                  <input
                    type="checkbox"
                    className="mt-[3px] h-[20px] w-[20px] shrink-0"
                    style={{ accentColor: 'var(--home-teal, #035f5c)' }}
                    checked={followUps}
                    onChange={(e) => setFollowUps(e.target.checked)}
                    aria-describedby={`${id}-consent-note`}
                  />
                  <span>{t('keep.consent')}</span>
                </label>
                <p id={`${id}-consent-note`} className="mt-4 pl-[30px] text-[14px] text-muted">{t('keep.consentNote')}</p>
              </div>
            )}
          </form>
          {note && <p className={`mt-8 text-[16px] ${note.ok ? 'text-ink' : 'text-error'}`} role="status">{note.text}</p>}
          {!(status.followUps && followUps) && <p className="mt-8 text-[15px] text-muted">{t('keep.privacy')}</p>}
        </>
      )}
      {!signedIn && (
        <p className={`flex flex-wrap items-center gap-x-12 gap-y-4 text-[16px] ${status.email ? 'mt-12 border-t border-rule pt-12' : 'mt-8'}`}>
          <span>{t('keep.saveBody')}</span>
          <Link to={`/signup?next=${encodeURIComponent(`/trips/${tripId}`)}`} className="text-ink underline" style={{ fontWeight: 500 }}>{t('keep.save')}</Link>
        </p>
      )}
    </Panel>
  );
}
