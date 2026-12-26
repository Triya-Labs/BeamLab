import { INK } from '../render/svg';
import { fontRuns, measureText } from './fonts';

export class Recorder {
  // same interface as SvgG, records operations
  pages: any[][] = [[]];
  get o() {
    return this.pages[this.pages.length - 1];
  }
  add(o) {
    this.o.push(o);
  }
  col(c) {
    return c === 'ink' ? INK.ink : c;
  }
  line(a, b, c, d, s) {
    this.add({
      k: 'poly',
      p: [
        [a, b],
        [c, d],
      ],
      s,
    });
  }
  poly(p, s, z?: any) {
    this.add({
      k: 'poly',
      p,
      s,
      z,
    });
  }
  circle(x, y, r, s) {
    this.add({
      k: 'circ',
      x,
      y,
      r,
      s,
    });
  }
  rect(x, y, w, h, s) {
    this.add({
      k: 'poly',
      p: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      s,
      z: true,
    });
  }
  image(h, x, y, w, k) {
    this.add({
      k: 'img',
      h,
      x,
      y,
      w,
      v: k,
    });
  }
  open() {}
  close() {}
  raw() {}
  width(t: any, size: number, b?: any) {
    return fontRuns(t, b ? 'bold' : 'sans').reduce(
      (s, r) => s + measureText(r[0], r[1]) * size * (r[2] ? 0.66 : 1),
      0,
    );
  }
  text(x: number, y: number, t: any, s: any = {}) {
    const z = s.size || 3.1;
    if (s.font) {
      this.add({
        k: 'text',
        x,
        y,
        t,
        font: s.font,
        size: z,
        f: s.f || INK.ink,
      });
      return;
    }
    const R = fontRuns(t, s.b ? 'bold' : 'sans');
    const w = this.width(t, z, s.b);
    if (s.rot) {
      this.add({
        k: 'text',
        x,
        y,
        t: R.map((r) => r[1]).join(''),
        font: 'sans',
        size: z,
        f: s.f || INK.ink,
        rot: s.rot,
        w,
      });
      return;
    }
    let q = s.a === 'middle' ? x - w / 2 : s.a === 'end' ? x - w : x;
    if (s.halo) {
      this.add({
        k: 'poly',
        p: [
          [q - 0.3, y - z * 0.82],
          [q + w + 0.3, y - z * 0.82],
          [q + w + 0.3, y + z * 0.22],
          [q - 0.3, y + z * 0.22],
        ],
        s: {
          f: '#ffffff',
          o: 0.72,
        },
        z: true,
      });
    }
    for (const r of R) {
      const e = r[2] ? 0.66 : 1;
      this.add({
        k: 'text',
        x: q,
        y: r[2] ? y - z * 0.36 : y,
        t: r[1],
        font: r[0],
        size: z * e,
        f: s.f || INK.ink,
      });
      q += measureText(r[0], r[1]) * z * e;
    }
  }
}
