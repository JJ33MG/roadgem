import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Panel } from '@/components/ui';

type Field = { id: string; label: string; type: string; value: string; autoComplete: string; onChange: (v: string) => void; minLength?: number };

type Props = {
  title: string;
  intro: string;
  fields: Field[];
  submitLabel: string;
  busyLabel: string;
  busy: boolean;
  error: string | null;
  onSubmit: () => void;
  footer: ReactNode;
};

/** The one form layout for logging in and signing up. */
export function AuthLayout({ title, intro, fields, submitLabel, busyLabel, busy, error, onSubmit, footer }: Props) {
  return (
    <section className="mx-auto max-w-[520px] px-16 py-40 md:py-80">
      <h1 className="font-display text-[44px] leading-[1.04] text-ink" style={{ fontWeight: 400, letterSpacing: '-0.035em' }}>{title}</h1>
      <p className="mt-12 text-[19px]">{intro}</p>
      <Panel className="mt-32">
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            onSubmit();
          }}
          className="grid gap-16"
        >
          {fields.map((f) => (f.type === 'password' ? <PasswordField key={f.id} f={f} /> : (
            <label key={f.id} htmlFor={f.id} className="grid gap-[6px] text-[16px] text-muted" style={{ fontWeight: 500 }}>
              {f.label}
              <input
                id={f.id}
                type={f.type}
                required
                minLength={f.minLength}
                autoComplete={f.autoComplete}
                value={f.value}
                onChange={(e) => f.onChange(e.target.value)}
                className="h-[56px] w-full rounded-input border border-rule bg-paper px-16 text-[19px] text-ink"
              />
            </label>
          )))}
          {error && <p className="text-error" role="alert">{error}</p>}
          <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? busyLabel : submitLabel}</Button>
        </form>
      </Panel>
      <p className="mt-24 text-[18px]">{footer}</p>
    </section>
  );
}

/** A password field with a show/hide button beside it (UX audit 22 Dec): fewer typos at sign-up on a phone. */
function PasswordField({ f }: { f: Field }) {
  const [shown, setShown] = useState(false);
  const { t } = useTranslation();
  return (
    <div className="grid gap-[6px]">
      <label htmlFor={f.id} className="text-[16px] text-muted" style={{ fontWeight: 500 }}>{f.label}</label>
      <div className="relative">
        <input
          id={f.id}
          type={shown ? 'text' : 'password'}
          required
          minLength={f.minLength}
          autoComplete={f.autoComplete}
          value={f.value}
          onChange={(e) => f.onChange(e.target.value)}
          className="h-[56px] w-full rounded-input border border-rule bg-paper pl-16 pr-[60px] text-[19px] text-ink"
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-pressed={shown}
          aria-label={shown ? t('auth.hidePassword') : t('auth.showPassword')}
          aria-controls={f.id}
          className="pw-toggle absolute right-[4px] top-[4px] flex h-[48px] w-[48px] items-center justify-center rounded-btn text-muted"
        >
          {shown ? <EyeOff size={22} aria-hidden="true" /> : <Eye size={22} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
