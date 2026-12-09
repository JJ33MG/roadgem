import { usePageTitle } from '@/hooks/usePageTitle';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '@/components/utility/AuthLayout';
import { authApi } from '@/lib/api';
import { apiErrorText } from '@/lib/apiClient';
import { useTranslation } from 'react-i18next';

/** Step 1: the traveller asks for a reset link by email. */
export function ForgotPasswordPage() {
  const { t } = useTranslation();
  usePageTitle(t('auth.forgotTitle'));
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await authApi.forgot(email);
      setSent(true);
    } catch (err) {
      setError(apiErrorText(err, t('auth.forgotFailed')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title={t('auth.forgotTitle')}
      intro={sent ? t('auth.forgotSent') : t('auth.forgotIntro')}
      fields={[{ id: 'email', label: t('auth.email'), type: 'email', autoComplete: 'email', value: email, onChange: setEmail }]}
      submitLabel={sent ? t('auth.forgotAgain') : t('auth.forgotSend')}
      busyLabel={t('auth.forgotSending')}
      busy={busy}
      error={error}
      onSubmit={submit}
      footer={<Link to="/login">{t('nav.logIn')}</Link>}
    />
  );
}

/** Step 2: the link in the email opens this page with ?token=…; a new password is set. */
export function ResetPasswordPage() {
  const { t } = useTranslation();
  usePageTitle(t('auth.resetTitle'));
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(token ? null : t('auth.resetBadLink'));
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await authApi.reset(token, password);
      navigate('/login?reset=1');
    } catch (err) {
      setError(apiErrorText(err, t('auth.resetFailed')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title={t('auth.resetTitle')}
      intro={t('auth.resetIntro')}
      fields={[{ id: 'password', label: t('auth.newPassword'), type: 'password', autoComplete: 'new-password', value: password, onChange: setPassword, minLength: 8 }]}
      submitLabel={t('auth.resetSave')}
      busyLabel={t('auth.resetSaving')}
      busy={busy}
      error={error}
      onSubmit={submit}
      footer={<Link to="/forgot-password">{t('auth.resetNewLink')}</Link>}
    />
  );
}
