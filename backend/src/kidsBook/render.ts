// The pages of the Onderweg-boekje (15 Dec), and the book as a PDF or as preview images.
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { ACCENT, GREY, H, INK, M, PALE, Page, TINT, W, drawPdfPage, ellipse, fontData, measure, poly, rotate, smooth, star, toSvg, translate, wrap, type Style } from './draw';
import { drawFlag, drawIcon } from './icons';
import { SCENE_H, SCENE_W, drawScene } from './scenes';
import { FLAGS, MOTORWAY_KMH, PLATE, VIGNETTE, bingoCards, fold, planPages, quizFor, rng, sceneFor, shuffle, type BookInput, type BookOptions, type PagePlan, type Scene } from './model';
import { bookText, countryLabel, joinNames, type BookText } from './text';

const S: Style = { stroke: INK, width: 2.4, fill: '#ffffff' };
const L: Style = { stroke: INK, width: 2.4 };
const thin: Style = { stroke: INK, width: 1.2 };
const CW = W - 2 * M;

interface Ctx { b: BookInput; o: BookOptions; t: BookText; names: string; r: () => number; scenes: Map<number, Scene> }

function header(p: Page, title: string, hint?: string): number {
  p.text(title, M, M + 34, { size: 28, font: 'head', maxWidth: CW });
  p.path(smooth([[M, M + 48], [M + 40, M + 44], [M + 80, M + 50], [M + 120, M + 45]]), { stroke: ACCENT, width: 4 });
  if (!hint) return M + 78;
  return p.para(hint, M, M + 74, CW, { size: 12, color: GREY }) + 6;
}

function footer(p: Page, c: Ctx, n: number) {
  p.text(`RoamGem · ${c.t.product}`, M, H - 22, { size: 8, color: GREY });
  p.text(String(n), W - M, H - 22, { size: 8, color: GREY, align: 'right' });
}

function checkbox(p: Page, x: number, y: number, s = 16) {
  p.rect(x, y, s, s, { ...S, width: 1.8 }, 3);
}

function carIcon(p: Page, x: number, y: number, size: number) {
  p.with([size / 100, 0, 0, size / 100, x, y], () => drawIcon(p, 'car', bookText('en')));
}

function flagPin(p: Page, x: number, y: number) {
  p.line(x, y, x, y - 34, { ...L, width: 2.6 });
  p.path(poly([[x, y - 34], [x + 24, y - 28], [x, y - 20]]), { ...S, fill: ACCENT });
}

// ---- Cover ----

function cover(p: Page, c: Ctx) {
  const { b, t } = c;
  p.rect(M - 12, M - 12, CW + 24, H - 2 * M + 4, { stroke: ACCENT, width: 3 }, 18);
  if (b.sample) {
    const w = p.text(t.sample, W - M - 14, M + 20, { size: 10, color: ACCENT, align: 'right' });
    p.rect(W - M - 22 - w, M + 7, w + 16, 19, { stroke: ACCENT, width: 1.2 }, 9);
  }
  let y = M + 96;
  for (const line of wrap(t.coverTitle, CW - 40, 40, 'head')) {
    p.text(line, W / 2, y, { size: 40, font: 'head', align: 'center' });
    y += 46;
  }
  p.text(`${b.from} → ${b.to}`, W / 2, y + 10, { size: 22, align: 'center', maxWidth: CW - 40 });
  y += 52;
  if (c.names) p.text(t.coverFor(c.names), W / 2, y, { size: 22, font: 'head', color: ACCENT, align: 'center', maxWidth: CW - 40 });
  else {
    const w = p.text(t.coverFor(''), W / 2 - 110, y, { size: 18, color: ACCENT });
    p.line(W / 2 - 104 + w, y + 2, W / 2 + 150, y + 2, { stroke: ACCENT, width: 1.4 });
  }
  // A landscape with the road from home to the destination, a pin per stop.
  const top = y + 34;
  const bottom = H - 186;
  p.path(poly([[M, top + 190], [M + 70, top + 110], [M + 130, top + 160], [M + 230, top + 50], [M + 330, top + 150], [M + 400, top + 95], [W - M, top + 180], [W - M, bottom + 18], [M, bottom + 18]]), S);
  const alpine = b.countries.some((x) => ['AT', 'CH', 'SI', 'NO', 'LI'].includes(x));
  for (const [px, py] of alpine ? ([[M + 70, top + 110], [M + 230, top + 50], [M + 400, top + 95]] as const) : []) {
    const d = 24;
    p.path(poly([[px - d * 0.8, py + d], [px, py], [px + d * 0.8, py + d], [px + d * 0.4, py + d * 0.75], [px, py + d * 1.05], [px - d * 0.4, py + d * 0.75]]), S);
  }
  p.path(`${smooth([[M, top + 215], [M + 140, top + 190], [M + 300, top + 225], [W - M, top + 200]])}L${W - M} ${bottom + 18}L${M} ${bottom + 18}Z`, S);
  const sunX = W - M - 60;
  p.circle(sunX, top + 6, 22, S);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    p.line(sunX + Math.cos(a) * 28, top + 6 + Math.sin(a) * 28, sunX + Math.cos(a) * 37, top + 6 + Math.sin(a) * 37, L);
  }
  const pts: [number, number][] = [[M, bottom], [M + 170, bottom - 6], [W / 2 + 40, bottom - 50], [W / 2 - 10, bottom - 120], [W - M - 140, bottom - 150], [W - M - 40, top + 215]];
  const road = smooth(pts);
  p.path(road, { stroke: INK, width: 24 });
  p.path(road, { stroke: '#ffffff', width: 18 });
  p.path(road, { stroke: INK, width: 1.6, dash: [8, 8] });
  const n = Math.min(b.stops.length, 5);
  for (let i = 1; i < n; i++) {
    const [x, yy] = pts[Math.min(pts.length - 1, 1 + Math.round(((i - 1) * (pts.length - 2)) / Math.max(1, n - 2)))];
    if (i === n - 1) flagPin(p, x, yy - 4);
    else {
      p.circle(x, yy - 24, 9, S);
      p.line(x, yy - 15, x, yy - 4, L);
    }
  }
  p.with([0.95, 0, 0, 0.95, M + 18, bottom - 70], () => drawIcon(p, 'car', t));
  // The facts, and the flags of the countries on the way.
  p.text(t.facts(b.days.length, b.totalKm, b.countries.length), W / 2, H - 140, { size: 15, align: 'center', maxWidth: CW });
  const flags = b.countries.filter((x) => FLAGS[x]).slice(0, 8);
  const fw = 46;
  const gap = 12;
  let fx = W / 2 - (flags.length * fw + (flags.length - 1) * gap) / 2;
  for (const code of flags) {
    drawFlag(p, code, fx, H - 116, fw, c.t);
    fx += fw + gap;
  }
  p.text(t.privacyNote, W / 2, H - 52, { size: 9, color: GREY, align: 'center' });
}

// ---- This book belongs to + draw your family ----

function hello(p: Page, c: Ctx) {
  const { t, o } = c;
  let y = header(p, t.belongsTo);
  const lines = Math.max(2, o.names.length);
  for (let i = 0; i < Math.min(lines, 4); i++) {
    if (o.names[i]) p.text(o.names[i], M + 10, y + 4, { size: 20, font: 'head', color: ACCENT, maxWidth: CW - 20 });
    p.line(M, y + 10, W - M, y + 10, { stroke: PALE, width: 1.4 });
    y += 34;
  }
  y += 12;
  p.text(t.drawFamily, M, y, { size: 16, font: 'head' });
  const boxTop = y + 14;
  const boxH = 300;
  p.rect(M, boxTop, CW, boxH, { stroke: INK, width: 2 }, 14);
  // An empty car with big windows: the faces are for the child to draw.
  p.with([2.9, 0, 0, 2.9, W / 2 - 70 * 2.9, boxTop + 20], () => {
    p.path('M6 74V58Q6 50 16 49L30 47L44 26Q48 22 54 22H96Q102 22 106 28L118 47L128 50Q134 52 134 60V74Z', { stroke: INK, width: 1, fill: '#ffffff' });
    p.path('M38 47L50 30H72V47Z', { stroke: INK, width: 0.8, fill: '#ffffff' });
    p.path('M78 47V30H96L108 47Z', { stroke: INK, width: 0.8, fill: '#ffffff' });
    for (const cx of [34, 106]) {
      p.circle(cx, 76, 10, { stroke: INK, width: 1, fill: '#ffffff' });
      p.circle(cx, 76, 4, { stroke: INK, width: 0.8, fill: '#ffffff' });
    }
  });
  y = boxTop + boxH + 40;
  p.text(t.howTitle, M, y, { size: 18, font: 'head' });
  y += 26;
  t.how.forEach((line, i) => {
    p.circle(M + 11, y - 4, 11, { fill: ACCENT });
    p.text(String(i + 1), M + 11, y + 0.5, { size: 12, font: 'head', color: '#ffffff', align: 'center' });
    y = p.para(line, M + 32, y, CW - 32, { size: 12.5 }) + 8;
  });
}

// ---- Route map with tick boxes ----

function routeMap(p: Page, c: Ctx) {
  const { b, t } = c;
  const top = header(p, t.mapTitle, t.mapHint) + 30;
  const stops = b.stops.length > 12 ? keepEvenly(b.stops.map((_, i) => i), 12) : b.stops.map((_, i) => i);
  const perRow = stops.length <= 4 ? 2 : 3;
  const rows = Math.ceil(stops.length / perRow);
  const rowH = Math.min(200, (H - 110 - top) / Math.max(1, rows));
  const colW = (CW - 120) / Math.max(1, perRow - 1);
  const y0 = top + 30 + Math.max(0, (H - 110 - top - rows * rowH) / 2);
  const pos: [number, number][] = stops.map((_, k) => {
    const row = Math.floor(k / perRow);
    const col = k % perRow;
    const x = M + 60 + (row % 2 ? perRow - 1 - col : col) * colW;
    return [x, y0 + row * rowH];
  });
  if (pos.length > 1) {
    const d = smooth(pos);
    p.path(d, { stroke: INK, width: 22 });
    p.path(d, { stroke: '#ffffff', width: 17 });
    p.path(d, { stroke: INK, width: 1.4, dash: [7, 7] });
  }
  const dayAt = new Map<string, number>();
  for (const d of b.days) if (!dayAt.has(fold(d.to))) dayAt.set(fold(d.to), d.day);
  stops.forEach((si, k) => {
    const s = b.stops[si];
    const [x, y] = pos[k];
    p.circle(x, y, 16, { ...S, width: 2.6, fill: k === 0 ? ACCENT : '#ffffff' });
    p.text(String(k + 1), x, y + 5, { size: 14, font: 'head', align: 'center', color: k === 0 ? '#ffffff' : INK });
    const label = k === 0 ? t.start : k === stops.length - 1 ? t.finish : undefined;
    const nameW = Math.min(colW - 12, 160);
    // White behind the words, so the road never runs through a name.
    const wName = Math.min(nameW, measure(s.name, 12.5, 'head'));
    p.rect(x - wName / 2 - 5, y + 24, wName + 10, 58, { fill: '#ffffff' }, 4);
    if (label) {
      const wl = measure(label.toUpperCase(), 9, 'head');
      p.rect(x - wl / 2 - 4, y - 34, wl + 8, 14, { fill: '#ffffff' }, 3);
      p.text(label.toUpperCase(), x, y - 24, { size: 9, font: 'head', color: ACCENT, align: 'center' });
    }
    p.text(s.name, x, y + 38, { size: 12.5, font: 'head', align: 'center', maxWidth: nameW });
    const day = dayAt.get(fold(s.name));
    const sub = [s.country ? countryLabel(s.country, c.o.lang) : '', day ? t.day(day) : ''].filter(Boolean).join(' · ');
    if (sub) p.text(sub, x, y + 53, { size: 9.5, color: GREY, align: 'center', maxWidth: nameW });
    checkbox(p, x - 9, y + 60, 18);
  });
}

const keepEvenly = (xs: number[], n: number) => Array.from({ length: n }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (n - 1))]);

// ---- Car bingo ----

function bingo(p: Page, c: Ctx, card: 0 | 1) {
  const { t } = c;
  header(p, `${t.bingoTitle} · ${t.card(card ? 'B' : 'A')}`);
  const nameW = p.text(t.player, M, M + 104, { size: 13 });
  p.line(M + nameW + 8, M + 106, M + 260, M + 106, { stroke: PALE, width: 1.4 });
  const items = bingoCards(c.b, c.o.lang)[card];
  const cell = 122;
  const cellH = 138;
  const x0 = (W - 4 * cell) / 2;
  const y0 = M + 126;
  items.forEach((it, i) => {
    const x = x0 + (i % 4) * cell;
    const y = y0 + Math.floor(i / 4) * cellH;
    p.rect(x + 3, y + 3, cell - 6, cellH - 6, { stroke: INK, width: 1.8 }, 10);
    p.with([0.74, 0, 0, 0.74, x + cell / 2 - 37, y + 12], () => drawIcon(p, it.key, t));
    const lines = wrap(it.label, cell - 16, 10.5, 'head').slice(0, 2);
    lines.forEach((ln, k) => p.text(ln, x + cell / 2, y + cellH - 26 + k * 12 - (lines.length - 1) * 6, { size: 10.5, font: 'head', align: 'center', maxWidth: cell - 14 }));
  });
  p.para(t.bingoHint, M, y0 + 4 * cellH + 26, CW, { size: 12, color: GREY, align: 'center' });
}

// ---- Flags and signs ----

function flags(p: Page, c: Ctx) {
  const { b, t, o } = c;
  let y = header(p, t.flagsTitle, t.flagsHint) + 10;
  const list = b.countries.slice(0, 8);
  const two = list.length > 4;
  const colW = two ? CW / 2 - 8 : CW;
  const big = list.length <= 2;
  const rowH = Math.min(two ? 150 : big ? 280 : 160, (H - 80 - y) / Math.ceil(list.length / (two ? 2 : 1)));
  list.forEach((code, i) => {
    const x = M + (two ? (i % 2) * (CW / 2 + 8) : 0);
    const yy = y + (two ? Math.floor(i / 2) : i) * rowH;
    const fw = two ? 92 : big ? 190 : 120;
    drawFlag(p, code, x, yy, fw, t);
    const tx = x + fw + 14;
    const tw = colW - fw - 14;
    p.text(countryLabel(code, o.lang), tx, yy + 16, { size: big ? 20 : 16, font: 'head', maxWidth: tw - 26 });
    checkbox(p, x + colW - 20, yy + 2, 18);
    let ny = yy + 34;
    const notes = [VIGNETTE.includes(code) ? t.vignette(countryLabel(code, o.lang)) : '', MOTORWAY_KMH[code] ? t.speed(countryLabel(code, o.lang), MOTORWAY_KMH[code]) : '', code === 'DE' ? t.noLimit : ''].filter(Boolean);
    for (const note of notes) ny = p.para(note, tx, ny, tw, { size: two ? 9.5 : big ? 12.5 : 11, color: INK, lineHeight: two ? 12 : big ? 16 : 14 }) + 2;
  });
  if (list.length <= 3) {
    // Room left: a flag of their own.
    const by = y + Math.ceil(list.length / (two ? 2 : 1)) * rowH + 10;
    const fw = 260;
    const fh = fw * 0.66;
    if (H - 80 - by > fh + 110) {
      p.text(t.ownFlag, M, by + 14, { size: 16, font: 'head', maxWidth: CW });
      p.line(M + 20, by + 34, M + 20, by + 40 + fh + 60, { stroke: INK, width: 4 });
      p.rect(M + 22, by + 40, fw, fh, { stroke: INK, width: 2 }, 2);
    }
  }
}

// ---- Number plates ----

function plates(p: Page, c: Ctx) {
  const { b, t, o } = c;
  const y0 = header(p, t.platesTitle, t.platesHint) + 16;
  const codes = [...b.countries.filter((x) => PLATE[x]), ...['DE', 'NL', 'BE', 'FR', 'IT', 'AT', 'CH', 'PL'].filter((x) => !b.countries.includes(x))].slice(0, 11);
  const cells = [...codes, 'other'];
  const colW = CW / 2;
  const rowH = Math.min(96, (H - 80 - y0) / Math.ceil(cells.length / 2));
  cells.forEach((code, i) => {
    const x = M + (i % 2) * colW;
    const y = y0 + Math.floor(i / 2) * rowH;
    p.rect(x, y, 128, 34, { stroke: INK, width: 2, fill: '#ffffff' }, 5);
    if (code !== 'other') {
      p.rect(x, y, 24, 34, { stroke: INK, width: 2, fill: TINT }, 5);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        p.path(star(x + 12 + 6 * Math.cos(a), y + 11 + 6 * Math.sin(a), 1.6), { fill: INK });
      }
      p.text(PLATE[code], x + 12, y + 29, { size: 6.5, font: 'head', align: 'center' });
      p.text(countryLabel(code, o.lang), x + 36, y + 22, { size: 12, font: 'head', maxWidth: 88 });
    } else p.text(t.other, x + 14, y + 22, { size: 12, font: 'head' });
    for (let k = 0; k < 2; k++) p.line(x, y + 54 + k * 18, x + colW - 20, y + 54 + k * 18, { stroke: PALE, width: 1.2 });
  });
}

// ---- Colouring page ----

function colour(p: Page, c: Ctx, si: number) {
  const s = c.b.stops[si];
  header(p, c.t.colourTitle(s.name));
  const sx = (W - SCENE_W) / 2;
  const sy = M + 76;
  p.rect(sx - 6, sy - 6, SCENE_W + 12, SCENE_H + 12, { stroke: INK, width: 2 }, 12);
  p.with(translate(sx, sy), () => drawScene(p, c.scenes.get(si) ?? sceneFor(s), rng(`${c.b.seed}:scene:${si}`)));
  const gems = s.gems.slice(0, 3).map((g) => g.name);
  let y = sy + SCENE_H + 34;
  if (s.country) {
    drawFlag(p, s.country, M, y - 14, 36, c.t);
    p.text(countryLabel(s.country, c.o.lang), M + 46, y + 2, { size: 13, font: 'head' });
    y += 30;
  }
  if (gems.length) {
    const w = p.text(c.t.gemsHere, M, y, { size: 11, color: GREY });
    p.para(gems.join(' · '), M + w + 6, y, CW - w - 6, { size: 11 });
  }
}

// ---- Word search ----

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'SS').replace(/[øØ]/g, 'O').replace(/[æÆ]/g, 'AE').replace(/[łŁ]/g, 'L').replace(/[đĐ]/g, 'D').toUpperCase().replace(/[^A-Z]/g, '');

export function wordSearch(words: string[], size: number, r: () => number): { grid: string[][]; placed: string[] } {
  const grid: string[][] = Array.from({ length: size }, () => Array.from({ length: size }, () => ''));
  const placed: string[] = [];
  for (const w of words) {
    if (w.length > size || placed.includes(w)) continue;
    for (let tries = 0; tries < 200; tries++) {
      const down = r() > 0.5;
      const row = Math.floor(r() * (down ? size - w.length + 1 : size));
      const col = Math.floor(r() * (down ? size : size - w.length + 1));
      const fits = [...w].every((ch, k) => {
        const cell = grid[row + (down ? k : 0)][col + (down ? 0 : k)];
        return cell === '' || cell === ch;
      });
      if (!fits) continue;
      [...w].forEach((ch, k) => (grid[row + (down ? k : 0)][col + (down ? 0 : k)] = ch));
      placed.push(w);
      break;
    }
  }
  const A = 'ABCDEFGHIJKLMNOPRSTUVWZ';
  for (const row of grid) for (let i = 0; i < size; i++) if (!row[i]) row[i] = A[Math.floor(r() * A.length)];
  return { grid, placed };
}

function words(p: Page, c: Ctx) {
  const { b, t, o } = c;
  const y0 = header(p, t.wordTitle, t.wordHint) + 8;
  const size = 12;
  let list = [...new Set(b.stops.map((s) => plain(s.name)).filter((w) => w.length >= 3 && w.length <= size))];
  if (list.length < 5) list = [...list, ...b.countries.map((x) => plain(countryLabel(x, o.lang))).filter((w) => w.length >= 3 && w.length <= size)];
  if (list.length < 5) list = [...list, ...['AUTO', 'ROUTE', 'MAP'].filter((w) => !list.includes(w))];
  const r = rng(`${b.seed}:words`);
  const { grid, placed } = wordSearch(shuffle(list, r).slice(0, 9), size, r);
  const cell = 34;
  const gx = (W - size * cell) / 2;
  p.rect(gx - 8, y0 - 8, size * cell + 16, size * cell + 16, { stroke: INK, width: 2 }, 10);
  grid.forEach((row, i) => row.forEach((ch, j) => p.text(ch, gx + j * cell + cell / 2, y0 + i * cell + cell / 2 + 6, { size: 17, font: 'head', align: 'center' })));
  let y = y0 + size * cell + 40;
  placed.forEach((w, i) => {
    const x = M + (i % 3) * (CW / 3);
    if (i && i % 3 === 0) y += 26;
    checkbox(p, x, y - 13, 15);
    p.text(w, x + 22, y, { size: 12.5, font: 'head', maxWidth: CW / 3 - 28 });
  });
}

// ---- Maze ----

export function maze(n: number, r: () => number): { right: boolean[][]; down: boolean[][] } {
  // A perfect maze (one way through) by depth-first search: walls stay where no passage was cut.
  const right = Array.from({ length: n }, () => Array.from({ length: n }, () => true));
  const down = Array.from({ length: n }, () => Array.from({ length: n }, () => true));
  const seen = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  const stack: [number, number][] = [[0, 0]];
  seen[0][0] = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const next = shuffle([[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as [number, number][], r).filter(([a, z]) => a >= 0 && z >= 0 && a < n && z < n && !seen[a][z]);
    if (!next.length) {
      stack.pop();
      continue;
    }
    const [a, z] = next[0];
    if (a === i + 1) down[i][j] = false;
    if (a === i - 1) down[a][j] = false;
    if (z === j + 1) right[i][j] = false;
    if (z === j - 1) right[i][z] = false;
    seen[a][z] = true;
    stack.push([a, z]);
  }
  return { right, down };
}

function mazePage(p: Page, c: Ctx, n: number) {
  const y0 = header(p, c.t.mazeTitle(c.b.to), c.t.mazeHint) + 50;
  const size = 420;
  const cell = size / n;
  const x0 = (W - size) / 2;
  const { right, down } = maze(n, rng(`${c.b.seed}:maze:${n}`));
  const wall: Style = { stroke: INK, width: n > 10 ? 3 : 4 };
  // Outer walls, open at the top-left (in) and the bottom-right (out).
  p.line(x0 + cell, y0, x0 + size, y0, wall);
  p.line(x0, y0, x0, y0 + size, wall);
  p.line(x0, y0 + size, x0 + size - cell, y0 + size, wall);
  p.line(x0 + size, y0, x0 + size, y0 + size, wall);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = x0 + j * cell;
    const y = y0 + i * cell;
    if (right[i][j] && j < n - 1) p.line(x + cell, y, x + cell, y + cell, wall);
    if (down[i][j] && i < n - 1) p.line(x, y + cell, x + cell, y + cell, wall);
  }
  carIcon(p, x0 - 30, y0 - 66, 70);
  flagPin(p, x0 + size - cell / 2, y0 + size + 46);
  p.text(c.b.to, x0 + size - cell / 2 + 30, y0 + size + 40, { size: 13, font: 'head', maxWidth: 120 });
}

// ---- Quiz ----

function quiz(p: Page, c: Ctx) {
  const { t } = c;
  let y = header(p, t.quizTitle, t.quizHint) + 14;
  const qs = quizFor(c.b, c.o.lang);
  const blockH = Math.min(78, (H - 150 - y) / Math.max(1, qs.length));
  qs.forEach((q, i) => {
    p.circle(M + 11, y - 4, 11, { fill: ACCENT });
    p.text(String(i + 1), M + 11, y + 0.5, { size: 12, font: 'head', color: '#ffffff', align: 'center' });
    const qy = p.para(q.question, M + 30, y, CW - 30, { size: 12.5, font: 'head', lineHeight: 15 });
    const optW = (CW - 30) / q.options.length;
    q.options.forEach((opt, k) => {
      const ox = M + 30 + k * optW;
      p.circle(ox + 8, qy + 1, 8, { stroke: INK, width: 1.6 });
      p.text('ABC'[k], ox + 8, qy + 5, { size: 9, font: 'head', align: 'center' });
      p.text(opt, ox + 22, qy + 5, { size: 11.5, maxWidth: optW - 28 });
    });
    y = Math.max(y + blockH, qy + 34);
  });
  // The answers, upside down at the bottom.
  const ans = `${t.answers}: ${qs.map((q, i) => `${i + 1} ${'ABC'[q.options.indexOf(q.answer)]}`).join('  ·  ')}`;
  p.with(rotate(180, W / 2, H - 62), () => p.text(ans, W / 2, H - 62, { size: 10, color: GREY, align: 'center', maxWidth: CW }));
}

// ---- How far still? ----

function face(p: Page, x: number, y: number, kind: 0 | 1 | 2) {
  p.circle(x, y, 15, S);
  p.circle(x - 5, y - 4, 1.8, { fill: INK });
  p.circle(x + 5, y - 4, 1.8, { fill: INK });
  if (kind === 0) p.path(`M${x - 7} ${y + 4}Q${x} ${y + 11} ${x + 7} ${y + 4}`, { stroke: INK, width: 1.8 });
  if (kind === 1) p.line(x - 6, y + 6, x + 6, y + 6, { stroke: INK, width: 1.8 });
  if (kind === 2) p.path(`M${x - 7} ${y + 9}Q${x} ${y + 2} ${x + 7} ${y + 9}`, { stroke: INK, width: 1.8 });
}

function progress(p: Page, c: Ctx, days: number[]) {
  const { t, b } = c;
  const top = header(p, t.progressTitle, t.progressHint) + 6;
  const slots = Math.max(days.length, c.b.days.length <= 8 ? 2 : days.length);
  const blockH = (H - 50 - top) / slots;
  const compact = blockH < 230;
  if (slots > days.length) {
    // A page with a single day: the rest is room to draw the day.
    const by = top + days.length * blockH + 20;
    p.text(t.todaySaw, M, by + 6, { size: 14, font: 'head' });
    p.rect(M, by + 18, CW, blockH - 60, { stroke: INK, width: 1.6 }, 10);
  }
  days.forEach((dn, k) => {
    const d = b.days.find((x) => x.day === dn)!;
    let y = top + k * blockH + 22;
    p.text(d.from ? t.dayFromTo(dn, d.from, d.to) : t.dayAt(dn, d.to), M, y, { size: 16, font: 'head', maxWidth: CW - 120 });
    if (d.km) p.text(t.aboutKm(d.km), W - M, y, { size: 12, color: ACCENT, align: 'right' });
    y += 22;
    const boxes = 10;
    const bw = (CW - 110) / boxes;
    carIcon(p, M - 4, y - 8, 52);
    for (let i = 0; i < boxes; i++) p.rect(M + 54 + i * bw, y + 6, bw - 4, 26, { stroke: INK, width: 1.8 }, 4);
    flagPin(p, W - M - 34, y + 34);
    if (d.km) {
      const marks: [number, string][] = [[0, '0'], [5, `${Math.round(d.km / 2)}`], [10, `${d.km} km`]];
      for (const [i, label] of marks) p.text(label, M + 54 + i * bw - (i === 10 ? 4 : 0), y + 46, { size: 9, color: GREY, align: i === 0 ? 'left' : i === 10 ? 'right' : 'center' });
    }
    y += compact ? 64 : 72;
    p.text(t.todaySaw, M, y, { size: 12 });
    const lineCount = compact ? 1 : 2;
    for (let i = 0; i < lineCount; i++) p.line(M + (i ? 0 : 110), y + 2 + i * 26, W - M, y + 2 + i * 26, { stroke: PALE, width: 1.3 });
    y += lineCount * 26 + 14;
    p.text(t.feeling, M, y, { size: 12 });
    face(p, M + 170, y - 4, 0);
    face(p, M + 214, y - 4, 1);
    face(p, M + 258, y - 4, 2);
    if (k < days.length - 1) p.line(M, top + (k + 1) * blockH, W - M, top + (k + 1) * blockH, { stroke: PALE, width: 1, dash: [4, 6] });
  });
}

// ---- Postcard, window, certificate ----

function postcard(p: Page, c: Ctx) {
  const y0 = header(p, c.t.postcardTitle, c.t.postcardHint) + 10;
  const h = 300;
  p.rect(M, y0, CW, h, { stroke: INK, width: 2 }, 10);
  p.text(c.b.to, M + 16, y0 + 30, { size: 20, font: 'head', color: ACCENT, maxWidth: CW - 40 });
  const y1 = y0 + h + 24;
  p.rect(M, y1, CW, h, { stroke: INK, width: 2 }, 10);
  p.line(W / 2, y1 + 20, W / 2, y1 + h - 20, thin);
  for (let i = 0; i < 6; i++) p.line(M + 20, y1 + 60 + i * 36, W / 2 - 20, y1 + 60 + i * 36, { stroke: PALE, width: 1.2 });
  p.rect(W - M - 86, y1 + 20, 66, 80, { stroke: INK, width: 1.6, dash: [4, 4] }, 4);
  p.text(c.t.to, W / 2 + 20, y1 + 150, { size: 12 });
  for (let i = 0; i < 4; i++) p.line(W / 2 + 20, y1 + 170 + i * 30, W - M - 20, y1 + 170 + i * 30, { stroke: PALE, width: 1.2 });
}

function view(p: Page, c: Ctx) {
  const y0 = header(p, c.t.viewTitle, c.t.viewHint) + 20;
  const h = H - 110 - y0;
  p.path(`M${M + 30} ${y0 + h}L${M} ${y0 + 60}Q${M} ${y0} ${M + 60} ${y0}H${W - M - 60}Q${W - M} ${y0} ${W - M} ${y0 + 60}L${W - M - 30} ${y0 + h}Z`, { stroke: INK, width: 4 });
  p.path(`M${M + 44} ${y0 + h - 12}L${M + 16} ${y0 + 64}Q${M + 16} ${y0 + 16} ${M + 64} ${y0 + 16}H${W - M - 64}Q${W - M - 16} ${y0 + 16} ${W - M - 16} ${y0 + 64}L${W - M - 44} ${y0 + h - 12}Z`, { stroke: INK, width: 1.4 });
  p.path(ellipse(W - M - 70, y0 + h + 30, 40, 10), { stroke: INK, width: 1.6 });
}

function certificate(p: Page, c: Ctx) {
  const { b, t, o } = c;
  p.rect(M - 10, M - 10, CW + 20, H - 2 * M + 4, { stroke: ACCENT, width: 4 }, 16);
  p.rect(M, M, CW, H - 2 * M - 16, { stroke: INK, width: 1.4 }, 10);
  for (const [x, y] of [[M + 22, M + 22], [W - M - 22, M + 22], [M + 22, H - M - 38], [W - M - 22, H - M - 38]] as const) p.path(star(x, y, 11), { ...S, width: 1.6 });
  // The medal.
  const cx = W / 2;
  p.path(poly([[cx - 40, 120], [cx - 60, 200], [cx - 34, 188], [cx - 22, 214], [cx - 6, 140]]), S);
  p.path(poly([[cx + 40, 120], [cx + 60, 200], [cx + 34, 188], [cx + 22, 214], [cx + 6, 140]]), S);
  p.circle(cx, 120, 52, { ...S, width: 3 });
  p.circle(cx, 120, 40, { stroke: ACCENT, width: 2 });
  p.path(star(cx, 122, 28), { ...S, width: 2.4, fill: TINT });
  let y = 268;
  for (const line of wrap(t.certTitle, CW - 60, 38, 'head')) {
    p.text(line, cx, y, { size: 38, font: 'head', align: 'center', color: ACCENT });
    y += 44;
  }
  y += 14;
  p.text(t.certGoesTo, cx, y, { size: 14, color: GREY, align: 'center' });
  y += 46;
  if (c.names) p.text(c.names, cx, y, { size: 30, font: 'head', align: 'center', maxWidth: CW - 60 });
  p.line(M + 60, y + 10, W - M - 60, y + 10, { stroke: PALE, width: 1.4 });
  y += 44;
  y = p.para(t.certRoute(b.from, b.to), M + 30, y, CW - 60, { size: 14, align: 'center' }) + 4;
  if (b.totalKm) {
    p.text(t.certKm(b.totalKm), cx, y, { size: 22, font: 'head', align: 'center' });
    y += 30;
  }
  if (b.countries.length) y = p.para(t.certCountries(b.countries.map((x) => countryLabel(x, o.lang)).join(', ')), M + 30, y, CW - 60, { size: 13, align: 'center', color: INK }) + 6;
  p.text(t.cheer, cx, y + 16, { size: 18, font: 'head', align: 'center', color: ACCENT });
  // Room for a sticker or a stamp from the trip.
  const sy = H - 150;
  if (sy - (y + 40) > 110) p.circle(cx, (y + 40 + sy) / 2, Math.min(56, (sy - y - 60) / 2), { stroke: PALE, width: 1.6, dash: [5, 5] });
  p.line(M + 30, sy, M + 220, sy, { stroke: INK, width: 1.2 });
  p.text(t.certSign, M + 30, sy + 18, { size: 11, color: GREY });
  p.line(W - M - 200, sy, W - M - 30, sy, { stroke: INK, width: 1.2 });
  p.text(t.date, W - M - 200, sy + 18, { size: 11, color: GREY });
}

// ---- The whole book ----

export function buildBook(b: BookInput, o: BookOptions): Page[] {
  const t = bookText(o.lang);
  const plan = planPages(b);
  // Two town pictures in a row: the second becomes the countryside, for variety.
  const scenes = new Map<number, Scene>();
  let last: Scene | undefined;
  for (const x of plan) if (x.kind === 'colour') {
    let sc = sceneFor(b.stops[x.stop]);
    if (sc === last && (sc === 'city' || sc === 'hills')) sc = sc === 'city' ? 'hills' : 'city';
    scenes.set(x.stop, sc);
    last = sc;
  }
  const c: Ctx = { b, o, t, names: joinNames(o.names, o.lang), r: rng(b.seed), scenes };
  return plan.map((plan, i) => {
    const p = new Page();
    drawPage(p, c, plan);
    if (i > 0) footer(p, c, i + 1);
    return p;
  });
}

function drawPage(p: Page, c: Ctx, plan: PagePlan) {
  switch (plan.kind) {
    case 'cover': return cover(p, c);
    case 'hello': return hello(p, c);
    case 'map': return routeMap(p, c);
    case 'bingo': return bingo(p, c, plan.card);
    case 'flags': return flags(p, c);
    case 'plates': return plates(p, c);
    case 'colour': return colour(p, c, plan.stop);
    case 'words': return words(p, c);
    case 'maze': return mazePage(p, c, plan.size);
    case 'quiz': return quiz(p, c);
    case 'progress': return progress(p, c, plan.days);
    case 'postcard': return postcard(p, c);
    case 'view': return view(p, c);
    case 'certificate': return certificate(p, c);
  }
}

export const pageSvg = (page: Page, widthPx?: number) => toSvg(page, widthPx);

/** Fixed dates keep the PDF the same, byte for byte, for the same trip and options. */
const FIXED_DATE = new Date('2026-01-01T00:00:00Z');

export function bookPdf(b: BookInput, o: BookOptions): Promise<Buffer> {
  const pages = buildBook(b, o);
  const t = bookText(o.lang);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      autoFirstPage: false,
      info: { Title: `${t.coverTitle}: ${b.from} → ${b.to}`, Author: 'RoamGem', Creator: 'RoamGem', Producer: 'RoamGem', CreationDate: FIXED_DATE, ModDate: FIXED_DATE },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (d: Buffer) => chunks.push(d));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.registerFont('head', fontData('head'));
    doc.registerFont('body', fontData('body'));
    for (const page of pages) {
      doc.addPage({ size: 'A4', margin: 0 });
      drawPdfPage(doc, page);
    }
    doc.end();
  });
}

/** A page as a PNG (sample previews), optionally marked as a preview. */
export async function pagePng(page: Page, widthPx = 900, mark?: string): Promise<Buffer> {
  if (mark) {
    page.with(rotate(-32, W / 2, H / 2), () => page.text(mark, W / 2, H / 2 + 30, { size: 84, font: 'head', color: ACCENT, align: 'center', opacity: 0.16 }));
  }
  return sharp(Buffer.from(toSvg(page, widthPx))).png({ compressionLevel: 9, palette: true }).toBuffer();
}

/** The preview before paying: the cover, the first bingo card and the first colouring page, marked as a preview. */
export async function previewPngs(b: BookInput, o: BookOptions, widthPx = 720): Promise<Buffer[]> {
  const plan = planPages(b);
  const pages = buildBook(b, o);
  // The colouring page of the destination (the last one) says most about the trip.
  const colour = plan.map((x, i) => (x.kind === 'colour' ? i : -1)).filter((i) => i >= 0).pop() ?? -1;
  const pick = [0, plan.findIndex((x) => x.kind === 'bingo'), colour].filter((i) => i >= 0);
  return Promise.all(pick.map((i) => pagePng(pages[i], widthPx, bookText(o.lang).preview)));
}
