import { useEffect, useRef } from 'react';
import { BORDERS, DAY1, DAY2, LAKES, LAND, PLACES } from './europeMap';
import { STEPS, routeAt, type TripSource } from './story';

type Pt = readonly [number, number];

/** The road as a smooth line (Catmull-Rom through the waypoints), sampled densely so it can be cut at any length. */
function smooth(points: readonly Pt[], per = 14) {
  const out: Pt[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(points[points.length - 1]);
  const cum = [0];
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, cum, len: cum[cum.length - 1] };
}
const LEGS = [smooth(DAY1), smooth(DAY2)];
const r1 = (n: number) => Math.round(n * 10) / 10;
const line = (pts: readonly Pt[]) => (pts.length ? `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L')}` : '');
const FULL = line(LEGS[0].pts) + line(LEGS[1].pts);

/** The first `f` (0..1) of a leg, with the point where it ends. */
function cut(leg: (typeof LEGS)[number], f: number): { d: string; head: Pt } {
  if (f <= 0) return { d: '', head: leg.pts[0] };
  const want = f * leg.len;
  let i = 1;
  while (i < leg.cum.length - 1 && leg.cum[i] < want) i++;
  const a = leg.pts[i - 1], b = leg.pts[i];
  const seg = leg.cum[i] - leg.cum[i - 1] || 1;
  const k = Math.min(1, (want - leg.cum[i - 1]) / seg);
  const head: Pt = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return { d: line([...leg.pts.slice(0, i), head]), head };
}

/** Where along a leg (0..1) the road passes closest to a point: the moment a gem beside it comes into view. */
function passAt(leg: (typeof LEGS)[number], p: Pt) {
  let best = 0, bd = Infinity;
  leg.pts.forEach((q, i) => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < bd) { bd = d; best = i; }
  });
  return leg.cum[best] / leg.len;
}

// Camera stops: centre (map units), span (map units that fill the focus box) and tilt (degrees), at story time T.
const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const ROUTE_C = mid(PLACES.utrecht, PLACES.annecy);
const CAM: { T: number; c: Pt; span: number; tilt: number }[] = [
  { T: 0, c: [ROUTE_C[0] + 40, ROUTE_C[1] - 20], span: 1250, tilt: 0 },
  { T: 0.35, c: mid(PLACES.utrecht, PLACES.reims), span: 430, tilt: 22 },
  { T: 1, c: mid(PLACES.brussels, PLACES.reims), span: 360, tilt: 22 },
  { T: 1.35, c: mid(PLACES.reims, PLACES.annecy), span: 420, tilt: 26 },
  { T: 2, c: mid(PLACES.chateauChalon, PLACES.annecy), span: 330, tilt: 26 },
  { T: 2.4, c: mid(PLACES.annecy, PLACES.forclaz), span: 120, tilt: 34 },
  { T: 3, c: mid(PLACES.annecy, PLACES.forclaz), span: 130, tilt: 30 },
  { T: 3.45, c: [ROUTE_C[0] + 10, ROUTE_C[1]], span: 700, tilt: 0 },
  { T: STEPS, c: [ROUTE_C[0] + 10, ROUTE_C[1]], span: 700, tilt: 0 },
];
const ease = (x: number) => x * x * (3 - 2 * x);
function camera(T: number) {
  let i = 0;
  while (i < CAM.length - 2 && T > CAM[i + 1].T) i++;
  const a = CAM[i], b = CAM[i + 1];
  const k = ease(Math.min(1, Math.max(0, (T - a.T) / (b.T - a.T || 1))));
  return {
    c: [a.c[0] + (b.c[0] - a.c[0]) * k, a.c[1] + (b.c[1] - a.c[1]) * k] as Pt,
    span: Math.exp(Math.log(a.span) + (Math.log(b.span) - Math.log(a.span)) * k),
    tilt: a.tilt + (b.tilt - a.tilt) * k,
  };
}

const TOWNS = ['amsterdam', 'brussels', 'paris', 'lyon', 'geneva', 'frankfurt', 'luxembourg', 'strasbourg', 'milan', 'london', 'zurich'] as const;
const TOWN_NAME: Record<(typeof TOWNS)[number], string> = {
  amsterdam: 'Amsterdam', brussels: 'Brussels', paris: 'Paris', lyon: 'Lyon', geneva: 'Geneva', frankfurt: 'Frankfurt',
  luxembourg: 'Luxembourg', strasbourg: 'Strasbourg', milan: 'Milan', london: 'London', zurich: 'Zürich',
};
const GEMS = [
  { at: PLACES.verzy, leg: 0, when: 1, dx: 12, dy: 18 },
  { at: PLACES.chateauChalon, leg: 1, when: passAt(LEGS[1], PLACES.chateauChalon), dx: 14, dy: 5 },
  { at: PLACES.forclaz, leg: 2, when: 1, dx: 14, dy: 18 },
] as const;

export type FocusBox = { x: number; y: number; size: number };

type Props = {
  /** Scroll: follows the story time; still: the whole route, drawn. */
  source: TripSource | null;
  /** The part of the element the camera frames (px), from its size. */
  focus: (w: number, h: number) => FocusBox;
  gemNames: readonly [string, string, string];
  label: string;
};

/** The road atlas: Western Europe, the example route drawn as far as the story has come, the gems it passed. */
export default function StoryMap({ source, focus, gemNames, label }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const q = <E extends Element>(s: string) => svg.querySelector<E>(s)!;
    const roads = [0, 1].map((i) => [q<SVGPathElement>(`.case.l${i}`), q<SVGPathElement>(`.road.l${i}`)]);
    const marks = [...svg.querySelectorAll<SVGGElement>('[data-x]')];
    const head = q<SVGGElement>('.head');
    let size = { w: svg.clientWidth || 1, h: svg.clientHeight || 1 };
    let last = -1;

    const draw = (T: number) => {
      const cam = camera(T);
      const f = focus(size.w, size.h);
      const u = cam.span / f.size; // map units per screen pixel
      svg.setAttribute('viewBox', `${r1(cam.c[0] - f.x * u)} ${r1(cam.c[1] - f.y * u)} ${r1(size.w * u)} ${r1(size.h * u)}`);
      svg.style.transform = cam.tilt > 0.1 ? `perspective(1600px) rotateX(${cam.tilt.toFixed(2)}deg) scale(${(1 + cam.tilt * 0.011).toFixed(3)})` : '';

      const legs = routeAt(T);
      let tip: Pt = LEGS[0].pts[0];
      legs.forEach((lf, i) => {
        const { d, head: h } = cut(LEGS[i], lf);
        roads[i][0].setAttribute('d', d);
        roads[i][1].setAttribute('d', d);
        if (lf > 0) tip = h;
      });
      const moving = (legs[0] > 0 && legs[0] < 1) || (legs[1] > 0 && legs[1] < 1);
      head.setAttribute('transform', `translate(${r1(tip[0])} ${r1(tip[1])}) scale(${u.toFixed(4)})`);
      head.style.opacity = moving ? '1' : '0';

      const gates = [legs[0], legs[1], Math.min(1, Math.max(0, (T - 2.2) / 0.2))]; // day 3: the viewpoint
      for (const m of marks) {
        m.setAttribute('transform', `translate(${m.dataset.x} ${m.dataset.y}) scale(${u.toFixed(4)})`);
        const show = m.dataset.leg ? gates[Number(m.dataset.leg)] >= Number(m.dataset.when) : true;
        const townFade = m.classList.contains('town') ? (cam.span < 200 ? 0 : 1) : 1;
        m.style.opacity = String(show ? townFade : 0);
      }
      last = T;
    };

    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      size = { w: svg.clientWidth || 1, h: svg.clientHeight || 1 };
      svg.classList.toggle('narrow', size.w < 560);
      draw(source ? source.get() : STEPS);
    });
    ro?.observe(svg);
    svg.classList.toggle('narrow', size.w < 560);
    draw(source ? source.get() : STEPS);
    const off = source?.on((T) => T !== last && draw(T));
    return () => {
      ro?.disconnect();
      off?.();
    };
  }, [source, focus]);

  const at = (p: Pt) => ({ 'data-x': r1(p[0]), 'data-y': r1(p[1]) });
  return (
    <svg ref={svgRef} className="hm-map" role="img" aria-label={label} viewBox="0 0 1000 1000">
      <rect x="-3000" y="-3000" width="7000" height="7000" fill="var(--hm-sea)" />
      <path className="land" d={LAND} />
      <path className="borders" d={BORDERS} />
      <path className="lakes" d={LAKES} />
      <path className="ghost" d={FULL} />
      {[0, 1].map((i) => <path key={`c${i}`} className={`case l${i}`} d="" />)}
      {[0, 1].map((i) => <path key={`r${i}`} className={`road l${i}`} d="" />)}

      {TOWNS.map((k) => (
        <g key={k} className="town mk" {...at(PLACES[k])}>
          <circle r="3" fill="var(--hm-town)" />
          <text x="7" y="4.5">{TOWN_NAME[k]}</text>
        </g>
      ))}
      {GEMS.map((g, i) => (
        <g key={gemNames[i]} className="gem mk" {...at(g.at)} data-leg={g.leg} data-when={g.when}>
          <path d="M0 -9 L8 0 L0 9 L-8 0 Z" fill="var(--hm-gem)" stroke="#fff" strokeWidth="2.5" />
          <text x={g.dx} y={g.dy}>{gemNames[i]}</text>
        </g>
      ))}
      <g className="stop mk" {...at(PLACES.utrecht)}>
        <circle r="8" fill="#fff" stroke="var(--color-ink)" strokeWidth="3.5" />
        <text x="14" y="-6">Utrecht</text>
      </g>
      <g className="stop mk" {...at(PLACES.reims)} data-leg="0" data-when="1">
        <rect x="-8" y="-8" width="16" height="16" rx="2" fill="var(--color-ink)" stroke="#fff" strokeWidth="2.5" />
        <text x="-14" y="5" textAnchor="end">Reims</text>
      </g>
      <g className="stop mk" {...at(PLACES.annecy)}>
        <rect x="-8" y="-8" width="16" height="16" rx="2" fill="var(--color-ink)" stroke="#fff" strokeWidth="2.5" />
        <text x="-14" y="5" textAnchor="end">Annecy</text>
      </g>
      <g className="head" style={{ opacity: 0 }}>
        <circle r="13" fill="var(--hm-route)" opacity="0.22" />
        <circle r="7" fill="var(--hm-route)" stroke="#fff" strokeWidth="3" />
      </g>
    </svg>
  );
}
