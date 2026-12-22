import { MessageSquare } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import axios from 'axios';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { Modal } from '@/components/utility/Modal';
import { Button } from '@/components/ui';
import { useTranslation } from 'react-i18next';

const TYPES = [
  ['bug', 'feedback.bug'],
  ['idea', 'feedback.idea'],
  ['other', 'feedback.other'],
] as const;

/** What the floating button must never cover: fields, buttons and links (live check 22 Dec, 390px: the right edge of
 * the "To" field and the cost page's call to action). */
const CONTROL = 'input, textarea, select, button, a[href], label, [role="button"], [contenteditable="true"]';
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]), textarea, select, [contenteditable="true"]';

/** True when a field, button or link of the page lies under the button (its corners and middle). */
function overlapsControl(fab: HTMLElement): boolean {
  if (typeof document.elementsFromPoint !== 'function') return false;
  const r = fab.getBoundingClientRect();
  const points = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2], [(r.left + r.right) / 2, (r.top + r.bottom) / 2]];
  return points.some(([x, y]) => document.elementsFromPoint(x, y).some((el) => !fab.contains(el) && !!el.closest(CONTROL)));
}

/** True while the traveller types in a field (the keyboard is up; the button would sit on the field). */
const typing = () => !!document.activeElement?.matches?.(TYPING);

/** Feedback from any page in two clicks (27 Nov, ready for testers): it reaches the team on Telegram. */
export function FeedbackButton() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<(typeof TYPES)[number][0]>('bug');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  const fab = useRef<HTMLButtonElement>(null);
  // Out of the way (faded, not clickable) while it would cover a field or button, or while the traveller types.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      if (fab.current) setTucked(typing() || overlapsControl(fab.current));
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(check); };
    // Focus leaves a field before the next one has it: look once the move is over.
    const later = () => window.setTimeout(soon, 0);
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    document.addEventListener('focusin', soon);
    document.addEventListener('focusout', later);
    // Content that loads later (a cost page's button) moves under it without a scroll.
    const every = window.setInterval(check, 1000);
    check();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
      document.removeEventListener('focusin', soon);
      document.removeEventListener('focusout', later);
      window.clearInterval(every);
    };
  }, [pathname]);

  async function send() {
    setState('sending');
    try {
      await apiClient.post('/feedback', { type, message: message.trim(), page: pathname, email: email.trim() });
      setState('sent');
      setMessage('');
    } catch (err) {
      setError((axios.isAxiosError(err) && (err.response?.data as { error?: string } | undefined)?.error) || t('feedback.failed'));
      setState('error');
    }
  }

  function close() {
    setOpen(false);
    if (state === 'sent') setState('idle');
  }

  return (
    <>
      <button ref={fab} type="button" className={`feedback-fab${tucked ? ' is-tucked' : ''}`} onClick={() => setOpen(true)} aria-label={t('feedback.button')}>
        <MessageSquare size={18} aria-hidden="true" />
        <span className="feedback-fab-text">{t('feedback.button')}</span>
      </button>
      <Modal isOpen={open} title={t('feedback.title')} onClose={close}>
        {state === 'sent' ? (
          <div className="grid gap-16 py-8">
            <p className="text-[18px] text-ink">{t('feedback.thanks')}</p>
            <Button variant="primary" onClick={close}>{t('common.close')}</Button>
          </div>
        ) : (
          <form
            className="grid gap-16"
            onSubmit={(e) => {
              e.preventDefault();
              if (message.trim()) void send();
            }}
          >
            <div role="radiogroup" aria-label={t('feedback.kind')} className="flex flex-wrap gap-8">
              {TYPES.map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={type === value} onClick={() => setType(value)} className={`gem-filter ${type === value ? 'is-on' : ''}`}>
                  {t(label)}
                </button>
              ))}
            </div>
            <label className="grid gap-6 text-[16px] text-muted" style={{ fontWeight: 500 }}>
              {t('feedback.message')}
              <textarea id="feedback-message" rows={5} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} className="rounded-input border border-rule bg-paper p-12 text-[17px] text-ink" />
            </label>
            {!user && (
              <label className="grid gap-6 text-[16px] text-muted" style={{ fontWeight: 500 }}>
                {t('feedback.email')}
                <input id="feedback-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-[48px] rounded-input border border-rule bg-paper px-12 text-[17px] text-ink" />
              </label>
            )}
            {state === 'error' && <p className="text-error" role="alert">{error}</p>}
            <Button variant="primary" type="submit" disabled={!message.trim() || state === 'sending'}>
              {state === 'sending' ? t('feedback.sending') : t('feedback.send')}
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}
