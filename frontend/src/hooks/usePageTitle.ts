import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Sets the browser tab title ("Pricing | RoamGem"); the home page keeps the full default title. Without the brand
 * when that would pass 65 characters, the length Google shows (17 Dec; the server's <title> follows the same rule). */
export function usePageTitle(title?: string) {
  const { t } = useTranslation();
  const home = t('meta.homeTitle');
  useEffect(() => {
    document.title = title ? (title.length + ' | RoamGem'.length <= 65 ? `${title} | RoamGem` : title) : home;
  }, [title, home]);
}
