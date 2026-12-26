/* Drawing. Every picture is made of a few primitives so the same code serves the screen (SVG)
   and the printed report (recorded, then replayed to SVG preview and PDF). */

import { esc } from '../engine/util';

const round2 = (v) => Math.round(v * 100) / 100;

/** f fill, s stroke, w stroke width, d dashes, o opacity, cap line cap, j line join */
export interface Style {
  f?: string;
  s?: string;
  w?: number;
  d?: string;
  o?: number;
  cap?: string;
  j?: string;
}

/** f colour, a anchor, b bold, halo background outline, rot degrees */
export interface TextStyle {
  f?: string;
  size?: number;
  a?: string;
  b?: boolean | number;
  halo?: boolean | number;
  rot?: number;
}

export class SvgG {
  o: string[];
  constructor() {
    this.o = [];
  }
  st(s: Style = {}) {
    return `${s.f ? ` fill="${s.f}"` : ' fill="none"'}${s.s ? ` stroke="${s.s}" stroke-width="${s.w ?? 1}"` : ''}${s.d ? ` stroke-dasharray="${s.d}"` : ''}${s.o != null ? ` opacity="${s.o}"` : ''}${s.cap ? ` stroke-linecap="${s.cap}"` : ''}${s.j ? ` stroke-linejoin="${s.j}"` : ''}`;
  }
  line(a: number, b: number, c: number, d: number, s?: Style) {
    this.o.push(
      `<line x1="${round2(a)}" y1="${round2(b)}" x2="${round2(c)}" y2="${round2(d)}"${this.st(s)}/>`,
    );
  }
  poly(p: number[][], s?: Style, closed?: boolean | number) {
    if (p.length) {
      this.o.push(
        `<path d="M${p.map((q) => round2(q[0]) + ' ' + round2(q[1])).join('L')}${closed ? 'Z' : ''}"${this.st(s)}/>`,
      );
    }
  }
  circle(x: number, y: number, r: number, s?: Style) {
    this.o.push(`<circle cx="${round2(x)}" cy="${round2(y)}" r="${round2(r)}"${this.st(s)}/>`);
  }
  rect(x: number, y: number, w: number, h: number, s?: Style, rx?: number) {
    this.o.push(
      `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(Math.max(0, w))}" height="${round2(Math.max(0, h))}"${rx ? ` rx="${rx}"` : ''}${this.st(s)}/>`,
    );
  }
  text(x: number, y: number, t: string | number, s: TextStyle = {}) {
    this.o.push(
      `<text x="${round2(x)}" y="${round2(y)}" fill="${s.f || 'var(--ink)'}" font-size="${s.size || 13}"${s.a ? ` text-anchor="${s.a}"` : ''}${s.b ? ' font-weight="600"' : ''}${s.halo ? ' class="halo"' : ''}${s.rot ? ` transform="rotate(${s.rot} ${round2(x)} ${round2(y)})"` : ''}>${esc(t)}</text>`,
    );
  }
  image(h, x, y, w, k) {
    this.o.push(
      `<image href="${h}" x="${round2(x)}" y="${round2(y)}" width="${round2(w)}" height="${round2(k)}" preserveAspectRatio="none"/>`,
    );
  }
  open(a) {
    this.o.push(`<g ${a}>`);
  }
  close() {
    this.o.push('</g>');
  }
  raw(s) {
    this.o.push(s);
  }
  width(t: string | number, size: number, b?: boolean | number) {
    return String(t).length * size * (b ? 0.56 : 0.53);
  }
  toString() {
    return this.o.join('');
  }
}

const cssVar = (n) => `var(--${n})`;

export const UI = {
  ink: cssVar('ink'),
  mute: cssVar('mute'),
  line: cssVar('line'),
  bg: cssVar('bg'),
  soft: cssVar('soft'),
  steel: cssVar('steel'),
  load: cssVar('load'),
  react: cssVar('react'),
  V: cssVar('shear'),
  M: cssVar('moment'),
  t: cssVar('slope'),
  v: cssVar('defl'),
  N: cssVar('axial'),
  hot: cssVar('hot'),
  size: 13,
  k: 1,
};

export const INK = {
  ink: '#1b1b1b',
  mute: '#63686b',
  line: '#cfd3d5',
  bg: '#ffffff',
  soft: '#f1f2f2',
  steel: '#c9ced1',
  load: '#cf3417',
  react: '#0a7466',
  V: '#2454bd',
  M: '#b81f66',
  t: '#8a5c00',
  v: '#6338b8',
  N: '#4a5d68',
  hot: '#ffd21f',
  size: 2.7,
  k: 0.245,
};
