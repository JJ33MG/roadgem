import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/**
 * EU consumer law (30 Nov): a digital service that starts at once may only be sold after the buyer asks for the
 * immediate start and confirms that the 14-day right of withdrawal then ends. Unticked by default; pay stays off until ticked.
 */
export function CheckoutConsent({ checked, onChange, id, text }: { checked: boolean; onChange: (v: boolean) => void; id: string; text?: string }) {
  const { t } = useTranslation();
  return (
    <label htmlFor={id} className="mt-12 flex items-start gap-8 text-left text-[15px] text-muted">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-4 h-[18px] w-[18px] flex-shrink-0" />
      <span>
        {text ?? t('checkout.consent')} <Link to="/terms" className="underline">{t('checkout.terms')}</Link>
      </span>
    </label>
  );
}
