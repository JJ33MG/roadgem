import { useTranslation } from 'react-i18next';
import { countryName, formatMoney } from '@/i18n/format';
import type { DriveCosts } from './roadTypes';

/** Fuel, tolls, each vignette and the total, as a small table. */
export function DriveCostsTable({ c }: { c: DriveCosts }) {
  const { t } = useTranslation();
  const row = (label: string, value: number, strong = false) => (
    <tr className="border-t border-rule">
      <th scope="row" className="py-8 pr-16 text-left" style={{ fontWeight: strong ? 500 : 400 }}>{label}</th>
      <td className="num py-8 text-right text-ink" style={{ fontWeight: strong ? 500 : 400 }}>{formatMoney(value)}</td>
    </tr>
  );
  return (
    <table className="w-full text-[17px]">
      <tbody>
        {row(t('rt.fuel'), c.fuel)}
        {c.tollsNotIncluded?.length
          ? (
            <tr className="border-t border-rule">
              <th scope="row" className="py-8 pr-16 text-left" style={{ fontWeight: 400 }}>{t('rt.tolls')}</th>
              <td className="py-8 text-right text-ink">
                {c.tolls > 0 ? `${formatMoney(c.tolls)} + ` : ''}{t('rt.tollsNotIncluded', { countries: c.tollsNotIncluded.map((k) => countryName(k)).join(', ') })}
              </td>
            </tr>
          )
          : row(t('rt.tolls'), c.tolls)}
        {c.vignettes.map((v) => row(`${t('rt.vignettes')}: ${countryName(v.country)}`, v.price))}
        {row(t('rt.total'), c.total, true)}
      </tbody>
    </table>
  );
}
