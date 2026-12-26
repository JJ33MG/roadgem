import { useEffect, useRef, useState, type ReactNode } from 'react';

type Idle = Window & { requestIdleCallback?: (f: () => void) => number; cancelIdleCallback?: (id: number) => void };

/** After the page loaded, this long without anyone near the map before it loads anyway. */
const QUIET_MS = 2500;

/**
 * Holds the map back (26 Dec: its engine is 283 KB, more than the rest of the trip page) until it is about to come into
 * view, or until the page has loaded and the browser has nothing else to do. The frame keeps its size meanwhile.
 */
export function MapWhenNear({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (near || !box.current) return;
    const w = window as Idle;
    const show = () => setNear(true);
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) show(); }, { rootMargin: '300px 0px' });
    io.observe(box.current);
    let timer = 0;
    let idle = 0;
    const later = () => {
      timer = window.setTimeout(() => {
        if (w.requestIdleCallback) idle = w.requestIdleCallback(show);
        else show();
      }, QUIET_MS);
    };
    if (document.readyState === 'complete') later();
    else window.addEventListener('load', later, { once: true });
    return () => {
      io.disconnect();
      window.removeEventListener('load', later);
      window.clearTimeout(timer);
      if (idle) w.cancelIdleCallback?.(idle);
    };
  }, [near]);

  return near ? <>{children}</> : <div ref={box} className="rt-map" aria-hidden="true" />;
}
