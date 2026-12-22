import type { ReactNode } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@/i18n/format';

/**
 * Who runs RoamGem (Jarne, 22 Dec: name "Mignon", country Czech Republic, hello@roamgem.com). The street address of a
 * virtual office in Prague follows once it is rented; until then the city. The IČO is added after the živnost.
 */
export const OPERATOR = {
  name: 'Mignon',
  address: 'Prague, Czech Republic',
  email: 'hello@roamgem.com',
  country: 'the Czech Republic',
};

export const UPDATED = '2026-12-22';

export function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  usePageTitle(title);
  const { t, i18n } = useTranslation();
  return (
    <article className="legal mx-auto max-w-[760px] px-16 py-40 md:px-40 md:py-[64px]">
      <h1 className="font-display text-[44px] leading-[1.04] text-ink md:text-[56px]" style={{ fontWeight: 400, letterSpacing: '-0.035em' }}>{title}</h1>
      <p className="mt-12 text-[16px] text-muted">{t('legal.updated', { date: formatDate(UPDATED, undefined, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
      {i18n.language !== 'en' && <p className="mt-12 text-[16px] text-muted">{t('legal.englishApplies')}</p>}
      {children}
    </article>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-40">
      <h2 className="font-display text-[28px] text-ink" style={{ fontWeight: 400, letterSpacing: '-0.02em' }}>{title}</h2>
      <div className="mt-12 grid gap-12 text-[18px] leading-[1.55]">{children}</div>
    </section>
  );
}
