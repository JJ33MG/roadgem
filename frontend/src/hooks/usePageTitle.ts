import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Sets the browser tab title ("Pricing | RoamGem"); the home page keeps the full default title. Without the brand
 * when that would pass 65 characters, the length Google shows (17 Dec; the server's <title> follows the same rule). null while a
 * page is loading or its data did not come: the server's own title stays (28 Dec: search engines kept the general one). */
export function usePageTitle(title?: string | null) {
  const { t } = useTranslation();
  const home = t('meta.homeTitle');
  useEffect(() => {
    if (title === null) return;
    document.title = title ? (title.length + ' | RoamGem'.length <= 65 ? `${title} | RoamGem` : title) : home;
  }, [title, home]);
}
