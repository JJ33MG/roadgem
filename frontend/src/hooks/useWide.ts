import { useEffect, useState } from 'react';

const QUERY = '(min-width: 1024px)';
const media = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null);

/** True where the trip page has two columns (the map beside the plan); also true when the browser cannot say. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => media()?.matches ?? true);
  useEffect(() => {
    const m = media();
    if (!m?.addEventListener) return;
    const change = () => setWide(m.matches);
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, []);
  return wide;
}
