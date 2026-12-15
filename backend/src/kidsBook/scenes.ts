// Colouring pictures, one per main stop (15 Dec): original line art drawn in code from the kind of place the stop is
// (a town, a castle, a lake, the sea, a fjord, mountains, hills, a waterfall). Thick outlines and closed white shapes,
// so the drawing stays clear when printed and coloured. Drawn in a 500 × 560 box; the seed varies the details.
import { INK, Page, circle, ellipse, poly, smooth, type Style } from './draw';
import type { Scene } from './model';

const LW = 3.2;
const S: Style = { stroke: INK, width: LW, fill: '#ffffff' };
const L: Style = { stroke: INK, width: LW };
const T: Style = { stroke: INK, width: 2 };
export const SCENE_W = 500;
export const SCENE_H = 560;

type R = () => number;
const between = (r: R, a: number, b: number) => a + r() * (b - a);

function sun(p: Page, x: number, y: number, rad: number) {
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    p.line(x + Math.cos(a) * (rad + 6), y + Math.sin(a) * (rad + 6), x + Math.cos(a) * (rad + 18), y + Math.sin(a) * (rad + 18), L);
  }
  p.circle(x, y, rad, S);
  p.path(`M${x - rad * 0.4} ${y + rad * 0.25}Q${x} ${y + rad * 0.6} ${x + rad * 0.4} ${y + rad * 0.25}`, T);
  p.circle(x - rad * 0.35, y - rad * 0.15, 2.4, { fill: INK });
  p.circle(x + rad * 0.35, y - rad * 0.15, 2.4, { fill: INK });
}

function cloud(p: Page, x: number, y: number, w: number) {
  const h = w * 0.42;
  p.path(`M${x} ${y}Q${x - h * 0.2} ${y - h * 0.9} ${x + w * 0.25} ${y - h * 0.8}Q${x + w * 0.4} ${y - h * 1.6} ${x + w * 0.62} ${y - h}Q${x + w * 0.95} ${y - h * 1.1} ${x + w} ${y - h * 0.2}Q${x + w * 1.05} ${y} ${x + w * 0.9} ${y}Z`, S);
}

function birds(p: Page, x: number, y: number) {
  for (const [dx, dy, s] of [[0, 0, 1], [26, 12, 0.8], [52, -6, 0.9]] as const) {
    const [bx, by] = [x + dx, y + dy];
    p.path(`M${bx - 10 * s} ${by}Q${bx - 5 * s} ${by - 7 * s} ${bx} ${by}Q${bx + 5 * s} ${by - 7 * s} ${bx + 10 * s} ${by}`, T);
  }
}

function pine(p: Page, x: number, base: number, h: number) {
  const w = h * 0.36;
  p.path(poly([[x, base - h], [x + w * 0.6, base - h * 0.55], [x + w * 0.35, base - h * 0.55], [x + w, base - h * 0.15], [x - w, base - h * 0.15], [x - w * 0.35, base - h * 0.55], [x - w * 0.6, base - h * 0.55]]), S);
  p.rect(x - 4, base - h * 0.15, 8, h * 0.15, S);
}

function roundTree(p: Page, x: number, base: number, h: number) {
  p.rect(x - 5, base - h * 0.4, 10, h * 0.4, S);
  p.path(`M${x} ${base - h}Q${x + h * 0.38} ${base - h} ${x + h * 0.36} ${base - h * 0.62}Q${x + h * 0.32} ${base - h * 0.34} ${x} ${base - h * 0.36}Q${x - h * 0.32} ${base - h * 0.34} ${x - h * 0.36} ${base - h * 0.62}Q${x - h * 0.38} ${base - h} ${x} ${base - h}Z`, S);
}

function cypress(p: Page, x: number, base: number, h: number) {
  p.path(`M${x} ${base - h}Q${x + h * 0.16} ${base - h * 0.45} ${x + h * 0.08} ${base - 4}H${x - h * 0.08}Q${x - h * 0.16} ${base - h * 0.45} ${x} ${base - h}Z`, S);
}

function house(p: Page, x: number, base: number, w: number, h: number, r: R, roof: 'gable' | 'step' | 'flat' = 'gable') {
  p.rect(x, base - h, w, h, S);
  if (roof === 'gable') p.path(poly([[x - 6, base - h], [x + w / 2, base - h - w * 0.55], [x + w + 6, base - h]]), S);
  if (roof === 'step') {
    const s = w / 6;
    p.path(poly([[x, base - h], [x, base - h - s], [x + s, base - h - s], [x + s, base - h - 2 * s], [x + 2 * s, base - h - 2 * s], [x + 2 * s, base - h - 3 * s], [x + 4 * s, base - h - 3 * s], [x + 4 * s, base - h - 2 * s], [x + 5 * s, base - h - 2 * s], [x + 5 * s, base - h - s], [x + w, base - h - s], [x + w, base - h]]), S);
  }
  if (roof === 'flat') p.rect(x - 4, base - h - 8, w + 8, 8, S);
  const cols = Math.max(1, Math.floor(w / 26));
  const rows = Math.max(1, Math.floor((h - 34) / 30));
  const gap = (w - cols * 14) / (cols + 1);
  for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
    const wx = x + gap + c * (14 + gap);
    const wy = base - h + 12 + rr * 30;
    p.rect(wx, wy, 14, 16, S);
    p.line(wx + 7, wy, wx + 7, wy + 16, T);
  }
  const dx = x + w / 2 - 9;
  p.path(`M${dx} ${base}V${base - 22}Q${dx + 9} ${base - 32} ${dx + 18} ${base - 22}V${base}`, S);
  if (r() > 0.5) p.rect(x + 6, base - 14, 16, 8, S); // a flower box
}

function churchTower(p: Page, x: number, base: number, h: number) {
  p.rect(x, base - h, 44, h, S);
  p.path(poly([[x - 4, base - h], [x + 22, base - h - 70], [x + 48, base - h]]), S);
  p.line(x + 22, base - h - 70, x + 22, base - h - 88, L);
  p.line(x + 14, base - h - 81, x + 30, base - h - 81, L);
  p.circle(x + 22, base - h + 26, 12, S);
  p.line(x + 22, base - h + 26, x + 22, base - h + 18, T);
  p.line(x + 22, base - h + 26, x + 28, base - h + 26, T);
  p.path(`M${x + 12} ${base}V${base - 30}Q${x + 22} ${base - 42} ${x + 32} ${base - 30}V${base}`, S);
}

function familyCar(p: Page, x: number, base: number, s = 1) {
  p.with([s, 0, 0, s, x, base - 70 * s], () => {
    p.path('M6 58V44Q6 36 16 35L32 33L46 14Q50 10 56 10H92Q100 10 104 16L116 33L126 36Q134 38 134 46V58Z', S);
    p.path('M40 33L52 18H74V33Z', S);
    p.path('M80 33V18H96L106 33Z', S);
    p.rect(36, 2, 64, 8, S, 3); // luggage on the roof
    p.line(48, 2, 48, 10, T);
    p.line(76, 2, 76, 10, T);
    for (const cx of [34, 106]) {
      p.circle(cx, 60, 13, S);
      p.circle(cx, 60, 5, S);
    }
  });
}

function road(p: Page, w: number, y: number) {
  p.path(`M0 ${y}H${w}`, L);
  p.path(`M0 ${y + 44}H${w}`, L);
  for (let x = 14; x < w; x += 56) p.rect(x, y + 20, 28, 5, { fill: INK });
}

function waves(p: Page, x0: number, x1: number, y: number, amp = 5) {
  const pts: [number, number][] = [];
  for (let x = x0, i = 0; x <= x1; x += 14, i++) pts.push([x, y + (i % 2 ? -amp : amp)]);
  p.path(smooth(pts), T);
}

function sailboat(p: Page, x: number, y: number, s = 1) {
  p.path(poly([[x, y - 70 * s], [x, y - 10 * s], [x - 38 * s, y - 10 * s]]), S);
  p.path(poly([[x + 6 * s, y - 60 * s], [x + 6 * s, y - 10 * s], [x + 34 * s, y - 10 * s]]), S);
  p.path(`M${x - 46 * s} ${y - 6 * s}H${x + 44 * s}L${x + 32 * s} ${y + 10 * s}H${x - 34 * s}Z`, S);
}

function mountainsBack(p: Page, base: number, r: R, snow = true) {
  const peaks: [number, number][] = [[0, base], [between(r, 60, 100), base - between(r, 170, 230)], [between(r, 170, 200), base - between(r, 90, 130)], [between(r, 260, 300), base - between(r, 220, 280)], [between(r, 370, 400), base - between(r, 120, 160)], [between(r, 440, 470), base - between(r, 180, 220)], [500, base - 80], [500, base]];
  p.path(poly(peaks), S);
  if (!snow) return;
  for (const i of [1, 3, 5]) {
    const [x, y] = peaks[i];
    const d = 34;
    p.path(`M${x - d * 0.9} ${y + d}L${x} ${y}L${x + d * 0.9} ${y + d}L${x + d * 0.45} ${y + d * 0.75}L${x} ${y + d * 1.05}L${x - d * 0.45} ${y + d * 0.75}Z`, S);
  }
}

function cow(p: Page, x: number, y: number, s = 1) {
  p.with([s, 0, 0, s, x, y], () => {
    p.path('M0 0H48Q56 0 56 8V24Q56 28 50 28H4Q-2 28 -2 22V2Z', S);
    p.path(ellipse(18, 10, 7, 5), { fill: INK });
    p.path(ellipse(40, 16, 6, 5), { fill: INK });
    for (const lx of [4, 14, 38, 48]) p.line(lx, 28, lx, 42, { ...L, width: 3.6 });
    p.path('M54 -8Q66 -10 70 0Q72 10 64 14Q56 14 54 8Z', S);
    p.line(58, -8, 56, -15, L);
    p.line(66, -8, 70, -15, L);
    p.circle(62, 1, 1.6, { fill: INK });
  });
}

function fence(p: Page, x0: number, x1: number, y: number) {
  p.line(x0, y - 18, x1, y - 18, L);
  p.line(x0, y - 6, x1, y - 6, L);
  for (let x = x0; x <= x1; x += 22) p.path(`M${x} ${y}V${y - 26}L${x + 4} ${y - 30}L${x + 8} ${y - 26}V${y}Z`, S);
}

function chalet(p: Page, x: number, base: number) {
  p.rect(x, base - 90, 130, 90, S);
  p.path(poly([[x - 18, base - 86], [x + 65, base - 150], [x + 148, base - 86]]), S);
  p.rect(x + 10, base - 54, 110, 8, S); // balcony
  for (let i = 0; i < 9; i++) p.line(x + 16 + i * 12, base - 46, x + 16 + i * 12, base - 34, T);
  p.line(x + 10, base - 34, x + 120, base - 34, T);
  for (const wx of [x + 20, x + 90]) {
    p.rect(wx, base - 80, 20, 20, S);
    p.line(wx + 10, base - 80, wx + 10, base - 60, T);
  }
  p.rect(x + 54, base - 30, 22, 30, S);
  p.path(`M${x + 50} ${base - 116}h30v22h-30z`, S);
}

function castle(p: Page, x: number, base: number, w: number) {
  const crenel = (cx: number, top: number, cw: number) => {
    const n = 5;
    const u = cw / (2 * n - 1);
    const pts: [number, number][] = [[cx, top + 14]];
    for (let i = 0; i < n; i++) {
      pts.push([cx + 2 * i * u, top], [cx + (2 * i + 1) * u, top]);
      if (i < n - 1) pts.push([cx + (2 * i + 1) * u, top + 8], [cx + (2 * i + 2) * u, top + 8]);
    }
    pts.push([cx + cw, top + 14]);
    p.path(poly(pts), S);
  };
  const wallTop = base - 150;
  p.rect(x + 50, wallTop + 14, w - 100, 136, S);
  crenel(x + 50, wallTop, w - 100);
  for (const tx of [x, x + w - 70]) {
    p.rect(tx, base - 230, 70, 230, S);
    p.path(poly([[tx - 8, base - 230], [tx + 35, base - 310], [tx + 78, base - 230]]), S);
    p.line(tx + 35, base - 310, tx + 35, base - 342, L);
    p.path(poly([[tx + 35, base - 342], [tx + 66, base - 334], [tx + 35, base - 326]]), S);
    p.path(`M${tx + 26} ${base - 170}V${base - 190}Q${tx + 35} ${base - 202} ${tx + 44} ${base - 190}V${base - 170}Z`, S);
    p.path(`M${tx + 26} ${base - 100}V${base - 120}Q${tx + 35} ${base - 132} ${tx + 44} ${base - 120}V${base - 100}Z`, S);
  }
  const mid = x + w / 2;
  p.rect(mid - 40, base - 250, 80, 116, S);
  crenel(mid - 46, base - 264, 92);
  p.path(`M${mid - 14} ${base - 180}V${base - 206}Q${mid} ${base - 222} ${mid + 14} ${base - 206}V${base - 180}Z`, S);
  p.path(`M${mid - 34} ${base}V${base - 60}Q${mid} ${base - 100} ${mid + 34} ${base - 60}V${base}Z`, S);
  for (let i = 1; i < 6; i++) p.line(mid - 34 + i * 11.3, base, mid - 34 + i * 11.3, base - 64 + Math.abs(3 - i) * 4, T);
}

function lighthouse(p: Page, x: number, base: number) {
  p.path(poly([[x - 30, base], [x - 18, base - 220], [x + 18, base - 220], [x + 30, base]]), S);
  for (const k of [0.25, 0.55]) {
    const y1 = base - 220 * k;
    const y2 = y1 - 34;
    const w1 = 30 - 12 * k;
    const w2 = 30 - 12 * (k + 34 / 220);
    p.path(poly([[x - w1, y1], [x + w1, y1], [x + w2, y2], [x - w2, y2]]), { ...S, fill: '#ffffff' });
    p.path(poly([[x - w1, y1], [x + w1, y1], [x + w2, y2], [x - w2, y2]]), { stroke: INK, width: 2, fill: '#ffffff' });
    for (let i = -2; i <= 2; i++) p.line(x + i * 6, y1 - 2, x + i * 6 + 4, y2 + 2, T);
  }
  p.rect(x - 24, base - 252, 48, 32, S);
  p.line(x - 8, base - 252, x - 8, base - 220, T);
  p.line(x + 8, base - 252, x + 8, base - 220, T);
  p.path(`M${x - 30} ${base - 252}L${x} ${base - 282}L${x + 30} ${base - 252}Z`, S);
  p.path(`M${x + 30} ${base - 240}L${x + 90} ${base - 262}M${x + 30} ${base - 232}L${x + 90} ${base - 212}`, T);
}

function turfHouse(p: Page, x: number, base: number, w: number) {
  p.rect(x, base - 50, w, 50, S);
  p.path(poly([[x - 8, base - 48], [x + w / 2, base - 84], [x + w + 8, base - 48]]), S);
  for (let i = 0; i <= 10; i++) {
    const tx = x - 6 + (i * (w + 12)) / 10;
    const ty = base - 48 - (1 - Math.abs(i - 5) / 5) * 36;
    p.line(tx, ty, tx - 3, ty - 8, T);
  }
  p.rect(x + w / 2 - 8, base - 28, 16, 28, S);
}

function rainbow(p: Page, cx: number, cy: number, r: number) {
  for (const k of [0, 14, 28]) p.path(`M${cx - r + k} ${cy}A${r - k} ${r - k} 0 0 1 ${cx + r - k} ${cy}`, L);
}

function rocks(p: Page, x: number, y: number) {
  p.path(`M${x} ${y}Q${x + 4} ${y - 22} ${x + 24} ${y - 20}Q${x + 44} ${y - 18} ${x + 46} ${y}Z`, S);
  p.path(`M${x + 34} ${y}Q${x + 40} ${y - 14} ${x + 56} ${y - 12}Q${x + 70} ${y - 8} ${x + 70} ${y}Z`, S);
}

export function drawScene(p: Page, scene: Scene, r: R) {
  const W = SCENE_W;
  const ground = 430;
  const sky = () => {
    sun(p, between(r, 380, 440), between(r, 70, 90), 34);
    cloud(p, between(r, 30, 90), between(r, 80, 110), 110);
    if (r() > 0.4) cloud(p, between(r, 190, 250), between(r, 50, 70), 80);
    birds(p, between(r, 250, 300), between(r, 120, 150));
  };
  if (scene === 'city') {
    sky();
    // Houses of different heights and roofs, with the church at a different place each time.
    const church = Math.floor(between(r, 1, 4));
    let x = 6;
    for (let i = 0; i < 5 && x < 430; i++) {
      if (i === church) {
        churchTower(p, x + 6, ground, between(r, 180, 220));
        x += 62;
        continue;
      }
      const w = between(r, 56, 78);
      const roofs = ['gable', 'step', 'flat'] as const;
      house(p, x, ground, w, between(r, 130, 210), r, roofs[Math.floor(r() * 3)]);
      x += w + between(r, 10, 20);
    }
    if (x < 440) roundTree(p, Math.max(x + 40, 430), ground, 90);
    p.line(0, ground, W, ground, L);
    road(p, W, ground + 20);
    familyCar(p, between(r, 60, 260), ground + 60, 0.9);
    roundTree(p, 420, ground + 120, 60);
    roundTree(p, 40, ground + 120, 60);
    for (const fx of [140, 170, 240, 270]) flower(p, fx, ground + 116);
  } else if (scene === 'castle') {
    sky();
    p.path(`M0 ${ground + 20}Q120 ${ground - 70} 250 ${ground - 76}Q380 ${ground - 70} 500 ${ground + 20}V${ground + 30}H0Z`, S);
    castle(p, 110, ground - 70, 280);
    pine(p, 40, ground + 10, 110);
    pine(p, 76, ground + 16, 80);
    pine(p, 460, ground + 10, 100);
    p.path(smooth([[250, ground - 72], [230, ground - 20], [300, ground + 30], [240, ground + 90], [270, 560]]), L);
    p.path(smooth([[282, ground - 72], [262, ground - 20], [336, ground + 30], [280, ground + 90], [320, 560]]), L);
    roundTree(p, 120, ground + 110, 70);
    for (const fx of [380, 410, 440, 60]) flower(p, fx, ground + 118);
  } else if (scene === 'lake') {
    sky();
    mountainsBack(p, 300, r);
    p.path(`M0 300H500V${ground + 40}H0Z`, S);
    for (const y of [330, 360, 395]) waves(p, 20, 480, y, 4);
    sailboat(p, between(r, 140, 300), 380, 1.1);
    duck(p, 380, 410);
    duck(p, 420, 420);
    p.path(`M0 ${ground + 40}Q250 ${ground + 10} 500 ${ground + 40}V560H0Z`, S);
    pine(p, 40, ground + 50, 120);
    pine(p, 90, ground + 56, 90);
    roundTree(p, 450, ground + 60, 100);
    for (const fx of [180, 220, 260, 300]) flower(p, fx, ground + 90);
  } else if (scene === 'sea') {
    sky();
    p.path(`M0 270H500V${ground}H0Z`, S);
    for (const y of [300, 335, 370, 405]) waves(p, 20, 480, y, 4);
    sailboat(p, between(r, 120, 220), 330, 0.9);
    lighthouse(p, 420, ground - 10);
    p.path(`M0 ${ground}Q250 ${ground - 30} 500 ${ground + 10}V560H0Z`, S);
    // a parasol and a sandcastle
    p.line(120, ground + 120, 140, ground - 10, L);
    p.path(`M80 ${ground + 10}Q140 ${ground - 60} 200 ${ground - 10}Q170 ${ground - 2} 140 ${ground - 10}Q110 ${ground + 2} 80 ${ground + 10}Z`, S);
    p.path(`M260 ${ground + 120}V${ground + 70}H280V${ground + 80}H292V${ground + 70}H312V${ground + 80}H324V${ground + 70}H344V${ground + 120}Z`, S);
    p.path(`M292 ${ground + 120}V${ground + 102}Q302 ${ground + 92} 312 ${ground + 102}V${ground + 120}`, S);
    shell(p, 400, ground + 110);
    shell(p, 200, ground + 130);
  } else if (scene === 'fjord') {
    cloud(p, 190, 80, 110);
    birds(p, 300, 60);
    // Far mountains between the cliffs, then the steep fjord walls left and right.
    p.path(poly([[120, ground - 60], [180, 210], [230, 250], [280, 190], [340, 260], [380, ground - 60]]), S);
    p.path(poly([[0, 50], [40, 60], [70, 110], [90, 100], [110, 170], [130, 230], [150, 300], [175, ground - 60], [0, ground - 60]]), S);
    p.path(poly([[500, 40], [470, 50], [440, 100], [420, 95], [405, 160], [385, 240], [360, 310], [330, ground - 60], [500, ground - 60]]), S);
    for (const [x, y] of [[30, 140], [80, 220], [40, 300], [120, 330], [440, 180], [470, 260], [400, 320]] as const) p.path(`M${x} ${y}l16 -7l12 9`, T);
    for (const x of [428, 436, 444]) p.line(x, 120, x - 18 + (x - 428), ground - 66, T); // a waterfall down the cliff
    p.path(`M0 ${ground - 60}H500V${ground + 40}H0Z`, S);
    for (const y of [ground - 40, ground - 16, ground + 10]) waves(p, 20, 480, y, 4);
    ferry(p, 230, ground - 18);
    p.path(`M0 ${ground + 40}H500V560H0Z`, S);
    turfHouse(p, 40, ground + 130, 80);
    turfHouse(p, 360, ground + 130, 90);
    pine(p, 180, ground + 140, 90);
    pine(p, 300, ground + 140, 70);
  } else if (scene === 'waterfall') {
    cloud(p, 210, 70, 90);
    birds(p, 60, 60);
    p.path(`M0 140H190V${ground}H0Z`, S);
    p.path(`M310 140H500V${ground}H310Z`, S);
    for (const [x, y] of [[30, 200], [120, 260], [60, 330], [150, 380], [350, 220], [430, 300], [370, 370], [460, 190]] as const) p.path(`M${x} ${y}l18 -8l14 10`, T);
    p.line(190, 140, 310, 140, L);
    for (const x of [205, 225, 250, 275, 295]) p.path(smooth([[x, 142], [x + 4, 260], [x - 2, 380], [x + 2, ground - 10]]), T);
    rainbow(p, 250, 300, 120);
    p.path(ellipse(250, ground + 20, 200, 34), S);
    waves(p, 90, 410, ground + 20, 4);
    rocks(p, 20, ground + 70);
    rocks(p, 400, ground + 80);
    pine(p, 40, 140, 80);
    pine(p, 90, 140, 60);
    pine(p, 450, 140, 90);
    roundTree(p, 120, 560, 110);
    for (const fx of [300, 330, 360]) flower(p, fx, 540);
  } else if (scene === 'mountain') {
    cloud(p, 30, 100, 100);
    sun(p, 420, 70, 30);
    mountainsBack(p, 330, r);
    p.path(`M0 330Q250 300 500 330V560H0Z`, S);
    chalet(p, 300, ground + 20);
    pine(p, 40, ground, 140);
    pine(p, 100, ground + 10, 100);
    pine(p, 470, ground + 10, 90);
    cow(p, 110, ground + 60, 1.2);
    fence(p, 0, 260, ground + 140);
    for (const fx of [300, 340, 380, 420]) flower(p, fx, ground + 100);
  } else {
    sky();
    p.path(`M0 300Q120 240 240 290Q360 330 500 270V560H0Z`, S);
    p.path(`M0 380Q160 330 300 380Q420 420 500 370`, L);
    for (let i = 0; i < 6; i++) p.path(`M${20 + i * 40} 556Q${130 + i * 40} 430 ${300 + i * 34} 386`, T);
    for (const [x, h] of [[300, 120], [330, 140], [360, 110], [390, 130]] as const) cypress(p, x, 300, h);
    house(p, 120, 300, 80, 60, r, 'gable');
    p.path(smooth([[500, 470], [400, 450], [300, 470], [200, 520], [120, 560]]), L);
    roundTree(p, 440, 420, 90);
  }
}

function flower(p: Page, x: number, y: number) {
  p.line(x, y, x, y + 24, T);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5;
    p.circle(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 4.5, S);
  }
  p.circle(x, y, 3.4, S);
}

function duck(p: Page, x: number, y: number) {
  p.path(`M${x - 18} ${y}Q${x - 20} ${y - 14} ${x} ${y - 12}Q${x + 2} ${y - 26} ${x + 12} ${y - 24}Q${x + 20} ${y - 22} ${x + 18} ${y - 14}L${x + 26} ${y - 12}L${x + 16} ${y - 8}Q${x + 20} ${y} ${x + 12} ${y}Z`, S);
  p.circle(x + 12, y - 19, 1.6, { fill: INK });
}

function shell(p: Page, x: number, y: number) {
  p.path(`M${x - 14} ${y}Q${x} ${y - 26} ${x + 14} ${y}Z`, S);
  for (const dx of [-6, 0, 6]) p.line(x, y - 2, x + dx * 1.4, y - 14, T);
}

function ferry(p: Page, x: number, y: number) {
  p.path(`M${x - 70} ${y - 20}H${x + 70}L${x + 56} ${y + 6}H${x - 56}Z`, S);
  p.rect(x - 50, y - 46, 70, 26, S);
  p.rect(x + 20, y - 62, 26, 42, S);
  p.line(x + 33, y - 62, x + 33, y - 78, { ...L, width: 4 });
  for (const wx of [x - 42, x - 26, x - 10, x + 6]) p.rect(wx, y - 40, 10, 10, S);
  p.circle(x + 33, y - 46, 6, S);
}

export { circle };
