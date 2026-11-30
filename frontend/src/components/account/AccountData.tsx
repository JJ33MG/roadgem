import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

/** Your data (30 Nov, GDPR): download everything we keep, or delete the account after typing your email again. */
export function AccountData() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null);
  const [asking, setAsking] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy('export');
    setError(null);
    try {
      const res = await apiClient.get('/auth/me/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'roamgem-my-data.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(t('account.failed'));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy('delete');
    setError(null);
    try {
      await apiClient.delete('/auth/me', { data: { confirm } });
      logout();
      navigate('/?deleted=1');
    } catch (err) {
      setError((axios.isAxiosError(err) && err.response?.status === 400) ? t('account.typeEmail') : t('account.failed'));
      setBusy(null);
    }
  }

  const matches = confirm.trim().toLowerCase() === (user?.email ?? '').toLowerCase() && confirm.trim() !== '';

  return (
    <section aria-labelledby="account-data" className="mt-56 border-t border-rule pt-32">
      <h2 id="account-data" className="text-heading-sm font-display font-w480 text-starlight">{t('account.title')}</h2>
      <p className="mt-8 max-w-[65ch] text-body-sm text-silver">{t('account.intro')}</p>
      <div className="mt-16 flex flex-wrap gap-8">
        <button type="button" className="btn-header text-body-sm" onClick={download} disabled={busy !== null}>
          {busy === 'export' ? t('account.preparing') : t('account.download')}
        </button>
        {!asking && (
          <button type="button" className="btn-header text-body-sm" onClick={() => setAsking(true)}>{t('account.delete')}</button>
        )}
      </div>
      {asking && (
        <div className="mt-16 max-w-[560px] rounded-container border border-red-500/30 p-16">
          <p className="text-body-sm text-starlight">{t('account.deleteWarn')}</p>
          <label className="mt-12 block text-caption text-silver" htmlFor="confirm-email">{t('account.typeEmail')}</label>
          <input id="confirm-email" type="email" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)}
            className="mt-4 w-full rounded-btn border border-rule bg-paper px-12 py-8 text-body-sm text-ink" />
          <div className="mt-12 flex flex-wrap gap-8">
            <button type="button" className="btn-header text-body-sm text-red-400" onClick={remove} disabled={!matches || busy !== null}>
              {busy === 'delete' ? t('account.deleting') : t('account.deleteForGood')}
            </button>
            <button type="button" className="btn-header text-body-sm" onClick={() => { setAsking(false); setConfirm(''); }}>{t('account.cancel')}</button>
          </div>
        </div>
      )}
      {error && <p className="mt-12 text-caption text-red-400" role="alert">{error}</p>}
    </section>
  );
}
