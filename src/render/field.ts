import { propsAt } from '../engine/model';
import { evalAt } from '../engine/solver/results';
import { unitFactor } from '../engine/units';
import { clamp, lerp } from '../engine/util';

/* ---------- photoelastic colours: real white-light interference integrated over the CIE observer ---------- */
const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) / (x < m ? a : b)) ** 2);

const colourMatch = (l) => [
  1.056 * lobe(l, 599.8, 37.9, 31) + 0.362 * lobe(l, 442, 16, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2),
  0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1),
  1.217 * lobe(l, 437, 11.8, 36) + 0.681 * lobe(l, 459, 26, 13.8),
];

let fringeTable = null;

export function fringeLut() {
  // [dark field, bright field], 0..5 orders at 575 nm
  if (fringeTable) {
    return fringeTable;
  }
  const N = 1280;
  const W = [0, 0, 0];
  const bands = [];
  for (let l = 390; l <= 710; l += 8) {
    const c = colourMatch(l);
    bands.push([l, c]);
    W[0] += c[0];
    W[1] += c[1];
    W[2] += c[2];
  }
  const g = (v) => {
    v = clamp(v, 0, 1);
    return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  };
  fringeTable = [0, 1].map((bright) => {
    const a = new Uint8Array(N * 3);
    for (let i = 0; i < N; i++) {
      const d = (i / (N - 1)) * 5 * 575;
      const X = [0, 0, 0];
      for (const [l, c] of bands) {
        const s = Math.sin((Math.PI * d) / l) ** 2;
        const t = bright ? 1 - s : s;
        for (let j = 0; j < 3; j++) {
          X[j] += c[j] * t;
        }
      }
      const x = (X[0] / W[0]) * 0.9505;
      const y = X[1] / W[1];
      const z = (X[2] / W[2]) * 1.089;
      a[i * 3] = g(3.2406 * x - 1.5372 * y - 0.4986 * z);
      a[i * 3 + 1] = g(-0.9689 * x + 1.8758 * y + 0.0415 * z);
      a[i * 3 + 2] = g(0.0557 * x - 0.204 * y + 1.057 * z);
    }
    return a;
  });
  fringeTable.N = N;
  return fringeTable;
}

const niceStep = (v) => {
  const e = 10 ** Math.floor(Math.log10(v));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
};

/** Paints the beam elevation. o: {W, H, X, yt, yb, mode, dark, dpr}. Returns legend data. */
export function field(ctx, m, R, o) {
  const { W, H, X, dpr = 1 } = o;
  const w = Math.round(W * dpr);
  const h = Math.round(H * dpr);
  const img = ctx.createImageData(w, h);
  const D = img.data;
  const ok = R && R.ok;
  const x0 = Math.max(0, Math.round(X(0) * dpr));
  const x1 = Math.min(w, Math.round(X(m.L) * dpr));
  if (x1 <= x0) {
    return {};
  }
  const cols = [];
  let peak = 0;
  const step = Math.max(1, Math.round(dpr));
  for (let i = x0; i < x1; i += step) {
    const x = ((i + 0.5 - x0) / (x1 - x0)) * m.L;
    const loc = ok ? evalAt(R, x, 1) : null;
    const at = loc && !loc.e.at.taper ? loc.e.at : propsAt(m, x, 1);
    const p = at.p;
    if (!p) {
      return {};
    }
    const c = {
      x,
      p,
      M: loc ? loc.M : 0,
      V: loc ? loc.V : 0,
      N: loc ? loc.N : 0,
      Fy: at.mat.Fy,
    };
    cols.push(c);
    peak = Math.max(peak, Math.abs(c.M) / p.S + Math.abs(c.N) / p.A, 2 * Math.abs(c.V) * p.tk);
  }
  const uS = unitFactor('stress');
  const fr = peak > 1e-9 ? niceStep(peak / 4.6 / uS) * uS : 1;
  const L = fringeLut();
  const lut = L[o.dark ? 0 : 1];
  const bg = o.plain || (o.dark ? [92, 97, 100] : [205, 210, 213]);
  const tauTab = (p) => {
    if (p._tt) {
      return p._tt;
    }
    const n = 48;
    const t = new Float64Array(n + 1);
    const g = p.geo;
    let j = 0;
    for (let i = 0; i <= n; i++) {
      const y = g.B.y0 + g.h * clamp(i / n, 0.002, 0.998);
      while (
        j < g.prof.length - 2 &&
        !(g.prof[j].y <= y && g.prof[j + 1].y >= y && g.prof[j + 1].y > g.prof[j].y)
      ) {
        j++;
      }
      const a = g.prof[j];
      const b = g.prof[j + 1];
      const f = b.y > a.y ? (y - a.y) / (b.y - a.y) : 0;
      const Q = lerp(a.Q, b.Q, f);
      const B = lerp(a.b, b.b, f);
      t[i] = B > 1e-6 ? Q / (g.I * B) : 0;
    }
    return (p._tt = t);
  };
  cols.forEach((c, n) => {
    const T0 = o.yt(c.x) * dpr;
    const B0 = o.yb(c.x) * dpr;
    const a = Math.max(0, Math.floor(T0));
    const b = Math.min(h, Math.ceil(B0));
    const g = c.p.geo;
    const tt = tauTab(c.p.near || c.p);
    const kM = ((c.M / c.p.I) * c.p.h) / g.h;
    const sN = c.N / c.p.A;
    for (let j = a; j < b; j++) {
      const f = clamp((B0 - j - 0.5) / (B0 - T0), 0, 1);
      const y = g.B.y0 + f * g.h;
      const s = sN - kM * (y - g.yc);
      const t = c.V * tt[Math.round(f * 48)];
      let r;
      let G;
      let B;
      if (o.mode === 'fringe' && ok) {
        const N = Math.sqrt(s * s + 4 * t * t) / fr;
        const q = Math.min(L.N - 1, Math.round((N / 5) * (L.N - 1))) * 3;
        r = lut[q];
        G = lut[q + 1];
        B = lut[q + 2];
      } else if (o.mode === 'sigma' && ok) {
        const z = clamp(s / (peak || 1), -1, 1);
        const e = Math.abs(z) ** 0.8;
        const m0 = o.dark ? [58, 60, 62] : [240, 241, 241];
        const m1 =
          z > 0 ? (o.dark ? [255, 110, 84] : [205, 48, 22]) : o.dark ? [104, 158, 255] : [32, 84, 196];
        r = m0[0] + (m1[0] - m0[0]) * e;
        G = m0[1] + (m1[1] - m0[1]) * e;
        B = m0[2] + (m1[2] - m0[2]) * e;
      } else if (o.mode === 'util' && ok) {
        const z = Math.sqrt(s * s + 3 * t * t) / c.Fy;
        const m0 = o.dark ? [52, 56, 58] : [232, 235, 236];
        const st: any[] =
          z < 0.33
            ? [m0, [20, 140, 125], z / 0.33]
            : z < 0.66
              ? [[20, 140, 125], [255, 206, 30], (z - 0.33) / 0.33]
              : [[255, 206, 30], [214, 40, 16], Math.min(1, (z - 0.66) / 0.34)];
        r = st[0][0] + (st[1][0] - st[0][0]) * st[2];
        G = st[0][1] + (st[1][1] - st[0][1]) * st[2];
        B = st[0][2] + (st[1][2] - st[0][2]) * st[2];
      } else {
        [r, G, B] = bg;
      }
      const al = j < T0 ? 255 * (1 - (T0 - j)) : j + 1 > B0 ? 255 * (1 - (j + 1 - B0)) : 255;
      for (let q = 0; q < step; q++) {
        const i = x0 + n * step + q;
        if (i >= x1) {
          break;
        }
        const z = (j * w + i) * 4;
        D[z] = r;
        D[z + 1] = G;
        D[z + 2] = B;
        D[z + 3] = al;
      }
    }
  });
  ctx.putImageData(img, 0, 0);
  return {
    fringe: fr,
    peak,
  };
}
