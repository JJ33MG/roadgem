// A tiny drawing layer for the Onderweg-boekje: every page is a list of vector paths and text runs on an A4 sheet
// (points). The same list becomes a PDF page (pdfkit, with the font embedded) and an SVG (text turned into the font's
// own outlines, so a preview needs no fonts on the server). Text is measured with the same font files.
import path from 'node:path';
import fs from 'node:fs';
// fontkit ships no types; the few calls used here are typed below.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const fontkit = require('fontkit') as { create: (b: Buffer) => FontkitFont };

interface FontkitGlyph { path: { toSVG: () => string } }
interface FontkitRun { glyphs: FontkitGlyph[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[]; advanceWidth: number }
interface FontkitFont { unitsPerEm: number; layout: (s: string) => FontkitRun }

export const W = 595.28;
export const H = 841.89;
export const M = 40; // page margin
export const INK = '#1d1b22';
export const ACCENT = '#7f56d9';
export const TINT = '#efe9fb';
export const GREY = '#8a8790';
export const PALE = '#c9c6ce';

export type FontKey = 'head' | 'body';
const FONT_DIR = path.join(__dirname, '..', '..', 'assets', 'fonts');
export const FONT_FILES: Record<FontKey, string> = {
  head: path.join(FONT_DIR, 'Montserrat-Bold.ttf'),
  body: path.join(FONT_DIR, 'Montserrat-Medium.ttf'),
};
const fontCache: Partial<Record<FontKey, FontkitFont>> = {};
const fontBytes: Partial<Record<FontKey, Buffer>> = {};
export function fontData(k: FontKey): Buffer {
  return (fontBytes[k] ??= fs.readFileSync(FONT_FILES[k]));
}
function font(k: FontKey): FontkitFont {
  return (fontCache[k] ??= fontkit.create(fontData(k)));
}

/** Width of a text in points. */
export function measure(str: string, size: number, f: FontKey = 'body'): number {
  const ft = font(f);
  return (ft.layout(str).advanceWidth * size) / ft.unitsPerEm;
}

export type Matrix = [number, number, number, number, number, number];
export interface Style { stroke?: string; fill?: string; width?: number; dash?: [number, number]; opacity?: number; round?: boolean }
export type Op =
  | { t: 'path'; d: string; s: Style; m?: Matrix }
  | { t: 'text'; str: string; x: number; y: number; size: number; font: FontKey; fill: string; m?: Matrix; opacity?: number };

const mul = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
export const translate = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];
export const scale = (s: number): Matrix => [s, 0, 0, s, 0, 0];
export const rotate = (deg: number, cx = 0, cy = 0): Matrix => {
  const r = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  return mul(mul(translate(cx, cy), [c, s, -s, c, 0, 0]), translate(-cx, -cy));
};
const n = (v: number) => (Math.round(v * 100) / 100).toString();

export interface TextOpts { size?: number; font?: FontKey; color?: string; align?: 'left' | 'center' | 'right'; maxWidth?: number; opacity?: number }

export class Page {
  ops: Op[] = [];
  /** Every text on the page (tests and search read these). */
  texts: string[] = [];
  private stack: Matrix[] = [];

  private get m(): Matrix | undefined {
    return this.stack.length ? this.stack[this.stack.length - 1] : undefined;
  }
  /** Draws with a transform: an icon drawn in a 100 × 100 box, scaled and moved into place. */
  with(m: Matrix, fn: () => void) {
    this.stack.push(this.m ? mul(this.m, m) : m);
    try {
      fn();
    } finally {
      this.stack.pop();
    }
  }
  path(d: string, s: Style) {
    this.ops.push({ t: 'path', d, s, ...(this.m ? { m: this.m } : {}) });
  }
  rect(x: number, y: number, w: number, h: number, s: Style, r = 0) {
    this.path(roundRect(x, y, w, h, r), s);
  }
  circle(cx: number, cy: number, r: number, s: Style) {
    this.path(circle(cx, cy, r), s);
  }
  line(x1: number, y1: number, x2: number, y2: number, s: Style) {
    this.path(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`, { round: true, ...s });
  }
  /** One line of text; y is the baseline. Too wide for maxWidth: the size shrinks to fit (never below 60%), then it is cut. */
  text(str: string, x: number, y: number, o: TextOpts = {}): number {
    const f = o.font ?? 'body';
    let size = o.size ?? 12;
    let s = str;
    if (o.maxWidth) {
      const w = measure(s, size, f);
      if (w > o.maxWidth) size = Math.max(size * 0.6, (size * o.maxWidth) / w);
      while (s.length > 1 && measure(s, size, f) > o.maxWidth) s = `${s.slice(0, -2).trimEnd()}…`;
    }
    const w = measure(s, size, f);
    const left = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    this.ops.push({ t: 'text', str: s, x: left, y, size, font: f, fill: o.color ?? INK, ...(this.m ? { m: this.m } : {}), ...(o.opacity !== undefined ? { opacity: o.opacity } : {}) });
    this.texts.push(s);
    return w;
  }
  /** Wrapped text in a column; returns the baseline y below the last line. */
  para(str: string, x: number, y: number, width: number, o: TextOpts & { lineHeight?: number } = {}): number {
    const size = o.size ?? 12;
    const f = o.font ?? 'body';
    const lh = o.lineHeight ?? size * 1.35;
    for (const line of wrap(str, width, size, f)) {
      this.text(line, o.align === 'center' ? x + width / 2 : x, y, { ...o, size, font: f, maxWidth: undefined });
      y += lh;
    }
    return y;
  }
}

export function wrap(str: string, width: number, size: number, f: FontKey = 'body'): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const word of str.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (measure(next, size, f) <= width || !cur) cur = next;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---- Path helpers ----

export function roundRect(x: number, y: number, w: number, h: number, r = 0): string {
  if (!r) return `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
  r = Math.min(r, w / 2, h / 2);
  return `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`;
}
export function circle(cx: number, cy: number, r: number): string {
  return `M${n(cx - r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} ${n(cy)}Z`;
}
export function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
}
export function poly(pts: [number, number][], close = true): string {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + (close ? 'Z' : '');
}
/** A smooth line through points (Catmull-Rom as cubic Béziers). */
export function smooth(pts: [number, number][]): string {
  if (pts.length < 3) return poly(pts, false);
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return d;
}
/** A five-pointed star. */
export function star(cx: number, cy: number, r: number, inner = 0.45): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return poly(pts);
}

// ---- SVG ----

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const matrixAttr = (m?: Matrix) => (m ? ` transform="matrix(${m.map(n).join(' ')})"` : '');
function styleAttr(s: Style): string {
  const fill = s.fill ?? 'none';
  const parts = [`fill="${fill}"`];
  if (s.stroke) parts.push(`stroke="${s.stroke}" stroke-width="${n(s.width ?? 1)}"`);
  if (s.round !== false) parts.push('stroke-linejoin="round" stroke-linecap="round"');
  if (s.dash) parts.push(`stroke-dasharray="${s.dash.map(n).join(' ')}"`);
  if (s.opacity !== undefined) parts.push(`opacity="${n(s.opacity)}"`);
  return parts.join(' ');
}

function textSvg(op: Extract<Op, { t: 'text' }>): string {
  const ft = font(op.font);
  const run = ft.layout(op.str);
  const k = op.size / ft.unitsPerEm;
  let x = 0;
  const glyphs: string[] = [];
  run.glyphs.forEach((g, i) => {
    const p = run.positions[i];
    const d = g.path.toSVG();
    if (d) glyphs.push(`<path transform="translate(${n(x + p.xOffset)} ${n(p.yOffset)})" d="${d}"/>`);
    x += p.xAdvance;
  });
  // Font units have y pointing up: flip them under the baseline.
  return `<g${matrixAttr(op.m)}><g transform="translate(${n(op.x)} ${n(op.y)}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})" fill="${op.fill}"${op.opacity !== undefined ? ` opacity="${n(op.opacity)}"` : ''}>${glyphs.join('')}</g></g>`;
}

export function toSvg(page: Page, widthPx?: number): string {
  const body = page.ops.map((op) => (op.t === 'path' ? `<path${matrixAttr(op.m)} d="${esc(op.d)}" ${styleAttr(op.s)}/>` : textSvg(op))).join('');
  const size = widthPx ? ` width="${widthPx}" height="${Math.round((widthPx * H) / W)}"` : ` width="${n(W)}" height="${n(H)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg"${size} viewBox="0 0 ${n(W)} ${n(H)}"><rect width="100%" height="100%" fill="#ffffff"/>${body}</svg>`;
}

// ---- PDF (pdfkit) ----

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = any;
export function drawPdfPage(doc: Doc, page: Page) {
  for (const op of page.ops) {
    doc.save();
    if (op.m) doc.transform(...op.m);
    if (op.t === 'path') {
      const s = op.s;
      if (s.opacity !== undefined) doc.opacity(s.opacity);
      doc.path(op.d);
      if (s.stroke) {
        doc.lineWidth(s.width ?? 1).strokeColor(s.stroke);
        if (s.round !== false) doc.lineJoin('round').lineCap('round');
        if (s.dash) doc.dash(s.dash[0], { space: s.dash[1] });
        else doc.undash();
      }
      if (s.fill && s.fill !== 'none' && s.stroke) doc.fillColor(s.fill).fillAndStroke();
      else if (s.fill && s.fill !== 'none') doc.fillColor(s.fill).fill();
      else if (s.stroke) doc.stroke();
    } else {
      if (op.opacity !== undefined) doc.opacity(op.opacity);
      doc.font(op.font).fontSize(op.size).fillColor(op.fill).text(op.str, op.x, op.y, { lineBreak: false, baseline: 'alphabetic' });
    }
    doc.restore();
  }
}
