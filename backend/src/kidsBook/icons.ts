// Little line drawings for the car-bingo squares, each in a 100 × 100 box (y down). Original drawings made from
// simple shapes, thick outlines and white fills, so a child can colour them in.
import { ACCENT, INK, Page, circle, ellipse, poly, roundRect, smooth, star, type Style } from './draw';
import { FLAGS, type Flag } from './model';
import type { BookText } from './text';

const LW = 3.4;
const S: Style = { stroke: INK, width: LW, fill: '#ffffff' };
const L: Style = { stroke: INK, width: LW };
const thin: Style = { stroke: INK, width: 2.2 };
const dot: Style = { fill: INK };

const wheel = (p: Page, x: number, y: number, r: number) => {
  p.circle(x, y, r, S);
  p.circle(x, y, r * 0.35, S);
};

function car(p: Page, y = 0) {
  p.path(`M8 ${66 + y}V${54 + y}Q8 ${48 + y} 15 ${47 + y}L28 ${45 + y}L38 ${33 + y}Q41 ${30 + y} 46 ${30 + y}H66Q71 ${30 + y} 74 ${34 + y}L82 ${45 + y}L88 ${47 + y}Q93 ${49 + y} 93 ${55 + y}V${66 + y}Z`, S);
  p.path(`M34 ${45 + y}L42 ${36 + y}H56V${45 + y}Z`, S);
  p.path(`M60 ${45 + y}V${36 + y}H68L75 ${45 + y}Z`, S);
  wheel(p, 27, 67 + y, 9);
  wheel(p, 74, 67 + y, 9);
}

function bike(p: Page, x: number, y: number, s: number) {
  p.circle(x, y, 7 * s, L);
  p.circle(x + 22 * s, y, 7 * s, L);
  p.path(poly([[x, y], [x + 8 * s, y - 11 * s], [x + 18 * s, y - 11 * s], [x + 22 * s, y], [x + 11 * s, y]], false), L);
  p.line(x + 8 * s, y - 11 * s, x + 6 * s, y - 15 * s, L);
  p.line(x + 18 * s, y - 11 * s, x + 17 * s, y - 16 * s, L);
}

function mountains(p: Page, snow: boolean) {
  p.path(poly([[4, 84], [36, 26], [56, 60], [70, 40], [96, 84]]), S);
  if (snow) {
    p.path(poly([[27, 42], [36, 26], [45, 42], [40, 38], [36, 44], [31, 38]]), { ...S, fill: INK });
    p.path(poly([[63, 50], [70, 40], [77, 50], [70, 47]]), { ...S, fill: INK });
  }
}

function waves(p: Page, y: number, x0 = 8, x1 = 92) {
  const pts: [number, number][] = [];
  for (let x = x0; x <= x1; x += 6) pts.push([x, y + ((x / 6) % 2 ? -3 : 3)]);
  p.path(smooth(pts), L);
}

function house(p: Page, x: number, y: number, w: number, h: number) {
  p.rect(x, y, w, h, S);
  p.path(poly([[x - 4, y], [x + w / 2, y - h * 0.7], [x + w + 4, y]]), S);
  p.rect(x + w * 0.38, y + h * 0.45, w * 0.24, h * 0.55, S);
}

export const ICONS: Record<string, (p: Page) => void> = {
  car: (p) => car(p),
  redCar: (p) => car(p),
  yellowCar: (p) => car(p),
  cow: (p) => {
    p.path('M22 38H72Q80 38 80 46V62Q80 66 74 66H26Q20 66 20 60V40Z', S);
    p.path('M34 44Q42 40 44 50Q40 58 32 54Z', dot);
    p.path('M58 52Q66 48 68 58Q60 62 56 58Z', dot);
    for (const x of [26, 36, 62, 72]) p.line(x, 66, x, 82, { ...L, width: 4 });
    p.path('M78 30Q90 28 94 38Q96 48 88 52Q80 52 78 46Z', S);
    p.line(82, 30, 80, 22, L);
    p.line(90, 30, 94, 22, L);
    p.circle(88, 38, 1.6, dot);
    p.path('M20 44Q12 48 12 60', L);
  },
  sheep: (p) => {
    for (const [x, y] of [[30, 44], [42, 38], [56, 38], [68, 44], [70, 56], [58, 62], [42, 62], [28, 56]] as const) p.circle(x, y, 11, S);
    p.path(ellipse(49, 50, 22, 13), { fill: '#ffffff' });
    for (const x of [34, 44, 56, 66]) p.line(x, 68, x, 84, { ...L, width: 4 });
    p.path(ellipse(84, 44, 9, 12), { ...S, fill: INK });
  },
  horse: (p) => {
    p.path('M20 46Q24 36 40 38H62L70 22Q72 16 78 16L88 24Q90 28 86 30L80 30L76 44Q76 60 66 62H30Q20 62 20 52Z', S);
    for (const x of [28, 38, 60, 68]) p.line(x, 60, x, 86, { ...L, width: 4 });
    p.path('M20 46Q8 50 10 66', { ...L, width: 4 });
    p.path('M70 22Q64 26 66 38', L);
    p.circle(80, 23, 1.6, dot);
  },
  tractor: (p) => {
    p.path(poly([[30, 62], [30, 24], [56, 24], [60, 46], [88, 48], [88, 66], [30, 66]]), S);
    p.rect(36, 30, 16, 14, S);
    p.line(74, 48, 74, 34, { ...L, width: 4 });
    wheel(p, 34, 66, 17);
    wheel(p, 80, 72, 10);
  },
  truck: (p) => {
    p.rect(6, 26, 60, 40, S, 3);
    p.path('M66 36H82L94 50V66H66Z', S);
    p.path('M70 40H80L88 50H70Z', S);
    wheel(p, 20, 68, 8);
    wheel(p, 44, 68, 8);
    wheel(p, 82, 68, 8);
  },
  motorbike: (p) => {
    wheel(p, 22, 66, 14);
    wheel(p, 78, 66, 14);
    p.path('M22 66L40 48H60L78 66', L);
    p.path('M36 48Q40 38 52 40H64L60 50Z', S);
    p.line(64, 40, 70, 30, L);
    p.line(66, 30, 76, 30, L);
  },
  caravan: (p) => {
    p.path(roundRect(10, 26, 70, 42, 12), S);
    p.rect(20, 36, 22, 14, S, 3);
    p.rect(52, 36, 14, 30, S);
    p.line(80, 60, 94, 62, L);
    wheel(p, 40, 70, 9);
  },
  camper: (p) => {
    p.path('M8 70V36Q8 24 20 24H64Q70 24 70 30V40H80L94 54V70Z', S);
    p.rect(16, 32, 20, 14, S, 3);
    p.path('M72 44H80L88 54H72Z', S);
    p.line(46, 34, 46, 68, thin);
    wheel(p, 26, 72, 9);
    wheel(p, 76, 72, 9);
  },
  bikeRack: (p) => {
    car(p, 10);
    p.line(30, 40, 72, 40, L);
    bike(p, 38, 34, 1);
  },
  bridge: (p) => {
    p.path('M4 40H96V50H4Z', S);
    p.path('M14 50V84M86 50V84', L);
    p.path('M14 84Q14 58 50 58Q86 58 86 84', L);
    for (const x of [24, 38, 50, 62, 76]) p.line(x, 40, x, 30, thin);
    p.line(4, 30, 96, 30, L);
    waves(p, 90);
  },
  church: (p) => {
    p.rect(22, 52, 56, 34, S);
    p.path(poly([[18, 52], [50, 32], [82, 52]]), S);
    p.rect(40, 26, 20, 60, S);
    p.path(poly([[38, 26], [50, 6], [62, 26]]), S);
    p.line(50, 6, 50, 0, L);
    p.line(46, 3, 54, 3, L);
    p.path('M44 86V72Q50 64 56 72V86', S);
    p.circle(50, 40, 5, S);
  },
  onionChurch: (p) => {
    p.rect(20, 56, 60, 32, S);
    p.rect(38, 34, 24, 54, S);
    p.path('M50 6Q60 14 60 24Q60 32 50 34Q40 32 40 24Q40 14 50 6Z', S);
    p.line(50, 6, 50, 0, L);
    p.path('M44 88V76Q50 68 56 76V88', S);
    p.circle(50, 46, 5, S);
  },
  windTurbine: (p) => {
    p.path('M48 94L50 38L52 94Z', S);
    p.circle(50, 36, 4, S);
    p.path('M50 36Q46 20 50 4Q54 20 50 36Z', S);
    p.path('M50 36Q66 40 80 50Q62 48 50 36Z', S);
    p.path('M50 36Q36 46 20 50Q34 40 50 36Z', S);
  },
  fuel: (p) => {
    p.rect(24, 20, 36, 68, S, 4);
    p.rect(30, 28, 24, 16, S);
    p.path('M60 34H70Q76 34 76 40V70Q76 76 82 74', L);
    p.path('M78 70L86 66L84 78Z', S);
    p.rect(18, 86, 48, 6, S);
  },
  river: (p) => {
    p.path('M10 20Q40 30 30 50Q20 70 50 84', L);
    p.path('M50 16Q78 26 68 48Q58 70 90 82', L);
    waves(p, 46, 34, 62);
    p.path('M14 70L22 60L30 70Z', S);
    p.path('M70 26L78 16L86 26Z', S);
  },
  train: (p) => {
    p.rect(6, 34, 50, 32, S, 4);
    p.path('M56 40H84Q92 40 94 50V66H56Z', S);
    for (const x of [12, 26, 40]) p.rect(x, 40, 10, 10, S);
    p.rect(64, 46, 14, 10, S);
    for (const x of [16, 42, 68, 86]) wheel(p, x, 70, 6);
    p.line(2, 78, 98, 78, L);
  },
  bus: (p) => {
    p.rect(6, 26, 88, 42, S, 6);
    for (const x of [12, 28, 44, 60]) p.rect(x, 34, 12, 14, S, 2);
    p.rect(76, 34, 12, 30, S, 2);
    wheel(p, 24, 70, 8);
    wheel(p, 72, 70, 8);
  },
  plane: (p) => {
    p.path('M50 6Q56 6 56 18V40L92 58V66L56 56V78L68 86V92L50 88L32 92V86L44 78V56L8 66V58L44 40V18Q44 6 50 6Z', S);
  },
  trafficLight: (p) => {
    p.rect(36, 6, 28, 66, S, 6);
    p.circle(50, 20, 7, { ...S, fill: ACCENT });
    p.circle(50, 39, 7, S);
    p.circle(50, 58, 7, S);
    p.line(50, 72, 50, 96, { ...L, width: 5 });
  },
  tree: (p) => {
    for (const [x, h] of [[24, 56], [50, 70], [76, 52]] as const) {
      p.path(poly([[x, 90 - h], [x + 16, 82], [x - 16, 82]]), S);
      p.line(x, 82, x, 92, { ...L, width: 4 });
    }
  },
  border: (p) => {
    p.rect(14, 16, 72, 52, S, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      p.path(star(50 + 16 * Math.cos(a), 40 + 16 * Math.sin(a), 3.4), dot);
    }
    p.line(30, 68, 30, 94, { ...L, width: 4 });
    p.line(70, 68, 70, 94, { ...L, width: 4 });
  },
  vignette: (p) => {
    p.path('M10 80L22 22Q24 16 32 16H68Q76 16 78 22L90 80Z', S);
    p.rect(64, 22, 14, 12, { ...S, fill: ACCENT }, 2);
    p.path('M28 72Q50 54 72 72', thin);
  },
  tollBooth: (p) => {
    p.rect(8, 14, 84, 12, S);
    p.rect(18, 26, 22, 60, S);
    p.rect(22, 34, 14, 14, S);
    p.line(40, 66, 92, 66, { ...L, width: 6 });
    for (const x of [52, 68, 84]) p.line(x, 63, x, 69, { stroke: '#ffffff', width: 4 });
    p.line(4, 86, 96, 86, L);
  },
  signBlue: (p) => motorwaySign(p),
  signGreen: (p) => motorwaySign(p),
  noLimit: (p) => {
    p.circle(50, 50, 40, S);
    for (const o of [-18, -9, 0, 9, 18]) p.line(26 + o, 74 + o, 74 + o, 26 + o, { stroke: INK, width: 2.2 });
  },
  windmill: (p) => {
    p.path(poly([[38, 92], [42, 40], [58, 40], [62, 92]]), S);
    p.path('M38 40Q50 26 62 40Z', S);
    p.path('M44 92V80Q50 74 56 80V92', S);
    for (const a of [45, 135, 225, 315]) {
      const r = (a * Math.PI) / 180;
      const [c, s] = [Math.cos(r), Math.sin(r)];
      const pt = (d: number, w: number): [number, number] => [50 + d * c - w * s, 38 + d * s + w * c];
      p.path(poly([pt(4, -3), pt(40, -3), pt(40, 8), pt(10, 8)]), S);
    }
    p.circle(50, 38, 4, S);
  },
  snowPeak: (p) => mountains(p, true),
  tunnel: (p) => {
    mountains(p, false);
    p.path('M30 84V70Q30 54 50 54Q70 54 70 70V84Z', { ...S, fill: INK });
    p.path('M36 84L44 60M64 84L56 60', { stroke: '#ffffff', width: 2.4 });
  },
  cableCar: (p) => {
    p.line(4, 20, 96, 50, L);
    p.line(50, 35, 50, 46, L);
    p.rect(34, 46, 32, 28, S, 4);
    p.rect(38, 50, 10, 10, S);
    p.rect(52, 50, 10, 10, S);
    p.path(poly([[0, 96], [30, 70], [56, 96]]), S);
  },
  ferry: (p) => {
    p.path('M6 58H94L84 78H16Z', S);
    p.rect(22, 40, 40, 18, S);
    p.rect(60, 32, 16, 26, S);
    p.line(68, 32, 68, 22, { ...L, width: 4 });
    for (const x of [28, 38, 48]) p.rect(x, 45, 6, 6, S);
    waves(p, 88);
  },
  waterfall: (p) => {
    p.path('M4 24H40V92H4Z', { ...S, fill: '#ffffff' });
    p.path('M60 24H96V92H60Z', S);
    p.path('M40 24H60', L);
    for (const x of [44, 50, 56]) p.line(x, 26, x, 82, thin);
    for (const x of [38, 50, 62]) p.circle(x, 86, 4, S);
    p.path('M4 24L14 16L26 22L40 14', L);
  },
  turfRoof: (p) => {
    p.rect(18, 46, 64, 40, S);
    p.path(poly([[10, 48], [50, 20], [90, 48]]), S);
    for (let x = 14; x <= 86; x += 6) {
      const y = 48 - (x < 50 ? (x - 10) * 0.7 : (90 - x) * 0.7);
      p.line(x, y, x - 2, y - 7, thin);
    }
    p.rect(42, 62, 16, 24, S);
    p.rect(24, 56, 12, 12, S);
  },
  sailboat: (p) => {
    p.path(poly([[48, 10], [48, 64], [16, 64]]), S);
    p.path(poly([[54, 18], [54, 64], [80, 64]]), S);
    p.path('M10 68H90L80 82H20Z', S);
    waves(p, 90);
  },
  sea: (p) => {
    p.circle(70, 30, 12, S);
    for (const y of [58, 70, 82]) waves(p, y);
    p.path('M6 40L20 32L34 40', L);
  },
  lake: (p) => {
    p.path(ellipse(50, 66, 42, 18), S);
    waves(p, 66, 22, 78);
    for (const x of [12, 18, 84]) {
      p.line(x, 66, x, 40, L);
      p.path(ellipse(x, 40, 3, 7), { ...S, fill: INK });
    }
    p.path(poly([[30, 46], [44, 22], [58, 46]]), S);
  },
  castle: (p) => {
    p.rect(22, 44, 56, 46, S);
    const crenel = (x: number, y: number, w: number) => p.path(poly([[x, y], [x, y - 8], [x + w / 5, y - 8], [x + w / 5, y - 4], [x + (2 * w) / 5, y - 4], [x + (2 * w) / 5, y - 8], [x + (3 * w) / 5, y - 8], [x + (3 * w) / 5, y - 4], [x + (4 * w) / 5, y - 4], [x + (4 * w) / 5, y - 8], [x + w, y - 8], [x + w, y]]), S);
    crenel(22, 44, 56);
    for (const x of [8, 72]) {
      p.rect(x, 30, 20, 60, S);
      p.path(poly([[x - 3, 30], [x + 10, 10], [x + 23, 30]]), S);
    }
    p.path('M40 90V72Q50 60 60 72V90', S);
    p.rect(14, 44, 8, 10, S);
    p.rect(78, 44, 8, 10, S);
  },
  vineyard: (p) => {
    p.path('M2 84Q40 40 98 60V96H2Z', S);
    for (const o of [0, 14, 28]) p.path(`M${10 + o} ${86 - o * 0.4}Q${50 + o} ${56 - o * 0.4} ${94} ${70 - o * 0.6}`, thin);
    for (const [x, y] of [[66, 30], [72, 30], [69, 35], [75, 35], [72, 40], [63, 35]] as const) p.circle(x, y, 3.4, S);
    p.path('M68 26Q70 18 78 18', L);
  },
  cypress: (p) => {
    for (const [x, h] of [[26, 66], [50, 80], [74, 58]] as const) {
      p.path(`M${x} ${90 - h}Q${x + 11} ${90 - h * 0.5} ${x + 6} 88H${x - 6}Q${x - 11} ${90 - h * 0.5} ${x} ${90 - h}Z`, S);
      p.line(x, 88, x, 94, L);
    }
  },
  scooter: (p) => {
    wheel(p, 24, 70, 11);
    wheel(p, 78, 70, 11);
    p.path('M14 62Q16 46 34 46H50Q56 46 58 58L68 30H76', S);
    p.path('M58 58H84Q90 58 90 66', L);
    p.path('M30 46Q34 38 46 40H54', S);
    p.line(72, 30, 80, 24, L);
  },
  bakery: (p) => {
    p.path('M10 70Q6 54 22 48L80 26Q94 22 94 36Q94 46 82 50L26 72Q14 76 10 70Z', S);
    for (const x of [30, 46, 62, 76]) p.line(x, 54 - (x - 30) * 0.32, x + 8, 64 - (x - 30) * 0.36, thin);
  },
  palm: (p) => {
    p.path('M48 94Q52 60 50 34L56 34Q58 60 56 94Z', S);
    p.path('M52 32Q30 20 8 34Q30 28 52 32Z', S);
    p.path('M52 32Q74 18 94 30Q74 28 52 32Z', S);
    p.path('M52 32Q40 10 22 8Q40 18 52 32Z', S);
    p.path('M52 32Q66 8 82 10Q66 20 52 32Z', S);
    p.circle(48, 38, 3, S);
    p.circle(56, 38, 3, S);
  },
  lighthouse: (p) => {
    p.path(poly([[36, 90], [42, 30], [58, 30], [64, 90]]), S);
    p.path(poly([[39, 70], [61, 70], [60, 60], [40, 60]]), { ...S, fill: ACCENT });
    p.path(poly([[41, 48], [59, 48], [58, 40], [42, 40]]), { ...S, fill: ACCENT });
    p.rect(40, 18, 20, 12, S);
    p.path('M38 18L50 8L62 18Z', S);
    p.path('M62 22L92 14M62 26L92 34', thin);
    waves(p, 94);
  },
};

function motorwaySign(p: Page) {
  p.rect(8, 10, 84, 54, S, 5);
  p.path('M24 50V30L18 36M24 30L30 36', L);
  p.line(40, 28, 80, 28, { ...L, width: 4 });
  p.line(40, 42, 72, 42, { ...L, width: 4 });
  p.line(30, 64, 30, 94, { ...L, width: 4 });
  p.line(70, 64, 70, 94, { ...L, width: 4 });
}

/** A round speed sign with its number. */
export function speedSign(p: Page, kmh: string) {
  p.circle(50, 50, 40, { ...S, fill: '#ffffff' });
  p.circle(50, 50, 31, { stroke: INK, width: 2 });
  p.text(kmh, 50, 61, { size: 30, font: 'head', align: 'center' });
}

/** A flag to colour in: each stripe shows the first letters of its colour, small. */
export function drawFlag(p: Page, code: string, x: number, y: number, w: number, t: BookText) {
  const f: Flag | undefined = FLAGS[code];
  const h = w * 0.66;
  const st: Style = { stroke: INK, width: 1.6, fill: '#ffffff' };
  const hint = (c: string, cx: number, cy: number) => w >= 60 && p.text(t.colours[c as keyof BookText['colours']], cx, cy + 3, { size: Math.max(6, w / 12), color: '#8a8790', align: 'center' });
  if (!f) {
    p.rect(x, y, w, h, st);
    return;
  }
  if (f.kind === 'h' || f.kind === 'v') {
    const weights = f.weights ?? f.stripes.map(() => 1);
    const sum = weights.reduce((a, b) => a + b, 0);
    let o = 0;
    f.stripes.forEach((c, i) => {
      const part = weights[i] / sum;
      if (f.kind === 'h') {
        p.rect(x, y + o * h, w, part * h, st);
        hint(c, x + w / 2, y + (o + part / 2) * h);
      } else {
        p.rect(x + o * w, y, part * w, h, st);
        hint(c, x + (o + part / 2) * w, y + h / 2);
      }
      o += part;
    });
    if (f.shield) p.path(`M${x + w * 0.3} ${y + h * 0.25}H${x + w * 0.42}V${y + h * 0.55}Q${x + w * 0.36} ${y + h * 0.7} ${x + w * 0.3} ${y + h * 0.55}Z`, st);
  } else if (f.kind === 'nordic') {
    p.rect(x, y, w, h, st);
    hint(f.field, x + w * 0.17, y + h * 0.2);
    const cx = x + w * 0.36;
    const cy = y + h / 2;
    const plus = (a: number) => poly([[cx - a, y], [cx + a, y], [cx + a, cy - a], [x + w, cy - a], [x + w, cy + a], [cx + a, cy + a], [cx + a, y + h], [cx - a, y + h], [cx - a, cy + a], [x, cy + a], [x, cy - a], [cx - a, cy - a]]);
    if (f.border) p.path(plus(0.13 * h), st);
    p.path(plus((f.border ? 0.07 : 0.09) * h), st);
    hint(f.cross, x + w * 0.72, cy);
  } else if (f.kind === 'swiss') {
    const s = h;
    const sx = x + (w - s) / 2;
    p.rect(sx, y, s, s, st);
    const a = s * 0.19;
    const b = s * 0.06;
    p.path(poly([[sx + s / 2 - b * 1.5, y + a], [sx + s / 2 + b * 1.5, y + a], [sx + s / 2 + b * 1.5, y + s / 2 - b * 1.5], [sx + s - a, y + s / 2 - b * 1.5], [sx + s - a, y + s / 2 + b * 1.5], [sx + s / 2 + b * 1.5, y + s / 2 + b * 1.5], [sx + s / 2 + b * 1.5, y + s - a], [sx + s / 2 - b * 1.5, y + s - a], [sx + s / 2 - b * 1.5, y + s / 2 + b * 1.5], [sx + a, y + s / 2 + b * 1.5], [sx + a, y + s / 2 - b * 1.5], [sx + s / 2 - b * 1.5, y + s / 2 - b * 1.5]]), st);
    hint('red', sx + s * 0.18, y + s * 0.12);
  } else if (f.kind === 'czech') {
    p.rect(x, y, w, h / 2, st);
    p.rect(x, y + h / 2, w, h / 2, st);
    p.path(poly([[x, y], [x + w * 0.45, y + h / 2], [x, y + h]]), st);
    hint('white', x + w * 0.72, y + h / 4);
    hint('red', x + w * 0.72, y + (3 * h) / 4);
    hint('blue', x + w * 0.15, y + h / 2);
  }
}

/** Draws a bingo square's picture in the 100 × 100 box. */
export function drawIcon(p: Page, key: string, t: BookText) {
  const [k, arg] = key.split(':');
  if (k === 'flag') return drawFlag(p, arg, 8, 20, 84, t);
  if (k === 'speed') return speedSign(p, arg);
  (ICONS[k] ?? ICONS.car)(p);
}
