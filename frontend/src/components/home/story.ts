import { DEMO } from './demoTrip';

/**
 * Story time T runs from 0 (the hero) to STEPS (the bill): one unit per panel that scrolls past (day 1, day 2,
 * day 3, the bill). The map, the route and the trip computer all read T, so they cannot drift apart.
 */
export const STEPS = 4;

export type TripSource = { get: () => number; on: (fn: (T: number) => void) => () => void };

const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** How much of each driving day is drawn at story time T. */
export function routeAt(T: number): [number, number] {
  return [clamp((T - 0.15) / 0.75), clamp((T - 1.15) / 0.75)];
}

const [D1, D2] = DEMO.days;
const MIN1 = D1.h * 60 + Number(D1.m);
const MIN2 = D2.h * 60 + Number(D2.m);

/** The trip computer at story time T: the real figures of the example plan, counted up as the route is driven. */
export function meterAt(T: number) {
  const [a, b] = routeAt(T);
  const minutes = Math.round(MIN1 * a + MIN2 * b);
  return {
    km: Math.round(D1.km * a + D2.km * b),
    h: Math.floor(minutes / 60),
    m: String(minutes % 60).padStart(2, '0'),
    eur: Math.round(D1.eur * a + (DEMO.total - D1.eur) * b),
  };
}

/** A story clock fed by the page scroll; `set` moves the target, the clock eases towards it (a light scrub). */
export function createClock(): TripSource & { set: (T: number) => void; stop: () => void } {
  let shown = 0, target = 0, raf = 0;
  const subs = new Set<(T: number) => void>();
  const tick = () => {
    const d = target - shown;
    shown = Math.abs(d) < 0.0008 ? target : shown + d * 0.16;
    subs.forEach((fn) => fn(shown));
    raf = shown === target ? 0 : requestAnimationFrame(tick);
  };
  return {
    get: () => shown,
    on: (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    set: (T) => {
      target = T;
      if (!raf) raf = requestAnimationFrame(tick);
    },
    stop: () => cancelAnimationFrame(raf),
  };
}
