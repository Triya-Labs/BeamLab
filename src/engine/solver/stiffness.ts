import { INF, isPoint, propsAt, spec } from '../model';
import type { BeamModel } from '../types';
import { MERGE } from './snap';

export const GAUSS4 = [
  [-0.8611363115940526, 0.3478548451374538],
  [-0.3399810435848563, 0.6521451548625461],
  [0.3399810435848563, 0.6521451548625461],
  [0.8611363115940526, 0.3478548451374538],
];

export const BANDWIDTH = 4;

function mesh(m, n, extra = []) {
  const L = m.L;
  const k = [0, L];
  for (const s of m.sups) {
    k.push(s.x);
    if (s.type === 'found') {
      k.push(s.x2);
    }
  }
  for (const l of m.loads) {
    k.push(l.x);
    if (l.type === 'dist' || l.type === 'temp') {
      k.push(l.x2);
    }
  }
  for (const s of m.segs) {
    k.push(s.to);
  }
  // extra stations are only wanted for reading results, so they give way to real points
  for (const x of extra) {
    if (!k.some((a) => Math.abs(a - x) < L * MERGE)) {
      k.push(x);
    }
  }
  const e = k
    .filter((x) => x >= 0 && x <= L)
    .sort((a, b) => a - b)
    .filter((x, i, a) => !i || x - a[i - 1] > L * 1e-6);
  e[e.length - 1] = L;
  const xs = [0];
  for (let i = 1; i < e.length; i++) {
    const d = e[i] - e[i - 1];
    const c = Math.max(1, Math.ceil(d / (L / n) - 1e-9));
    for (let j = 1; j <= c; j++) {
      xs.push(j === c ? e[i] : e[i - 1] + (d * j) / c);
    }
  }
  return {
    xs,
    keys: e,
  };
}

/** Assemble stiffness once; loads are applied later. */
export function prepare(m: BeamModel, o: { n?: number; extra?: number[] } = {}) {
  const { xs, keys } = mesh(m, o.n || 200, o.extra);
  const N = xs.length;
  const L = m.L;
  const tol = L * 1e-6;
  const near = (x) => {
    let a = 0;
    let b = N - 1;
    while (b - a > 1) {
      const c = (a + b) >> 1;
      if (xs[c] <= x) {
        a = c;
      } else {
        b = c;
      }
    }
    return x - xs[a] < xs[b] - x ? a : b;
  };
  const hinge = new Uint8Array(N);
  for (const s of m.sups) {
    if (s.type === 'hinge' && s.x > tol && s.x < L - tol) {
      hinge[near(s.x)] = 1;
    }
  }
  const v = new Int32Array(N);
  const tL = new Int32Array(N);
  const tR = new Int32Array(N);
  let nd = 0;
  for (let i = 0; i < N; i++) {
    v[i] = nd++;
    tL[i] = nd++;
    tR[i] = hinge[i] ? nd++ : tL[i];
  }
  const K = new Float64Array(nd * (BANDWIDTH + 1));
  const add = (i, j, x) => {
    if (i > j) {
      [i, j] = [j, i];
    }
    K[i * (BANDWIDTH + 1) + j - i] += x;
  };
  const els = [];
  for (let e = 0; e < N - 1; e++) {
    const x0 = xs[e];
    const h = xs[e + 1] - x0;
    const mid = propsAt(m, x0 + h / 2);
    const G = mid.mat.E / (2 * (1 + mid.mat.nu));
    let a = 0;
    let b = 0;
    let c = 0;
    let ea = 0;
    const gp = [];
    for (const [g, w] of GAUSS4) {
      const s = (h * (1 + g)) / 2;
      const W = (w * h) / 2;
      const q = mid.taper ? propsAt(m, x0 + s).p : mid.p;
      const EI = mid.mat.E * q.I;
      const r = h - s;
      const sh = m.opts.shear ? 1 / (G * q.As) : 0;
      a += W * ((r * r) / EI + sh);
      b += (W * r) / EI;
      c += W / EI;
      ea += W / (mid.mat.E * q.A);
      gp.push({
        s,
        W,
        EI,
        sh,
        h: q.h,
      });
    }
    const D = a * c - b * b;
    const k11 = c / D;
    const k12 = -b / D;
    const k22 = a / D; // K = Bᵀ k B with B = [[-1,-h,1,0],[0,-1,0,1]]
    const B1 = [-1, -h, 1, 0];
    const B2 = [0, -1, 0, 1];
    const k = [];
    for (let i = 0; i < 4; i++) {
      k.push([]);
      for (let j = 0; j < 4; j++) {
        k[i].push(B1[i] * (k11 * B1[j] + k12 * B2[j]) + B2[i] * (k12 * B1[j] + k22 * B2[j]));
      }
    }
    const dof = [v[e], tR[e], v[e + 1], tL[e + 1]];
    let kf = 0;
    for (const s of m.sups) {
      if (s.type === 'found' && x0 + h / 2 > s.x && x0 + h / 2 < s.x2) {
        kf += s.kf || 0;
      }
    }
    let F = null;
    if (kf) {
      const q = (kf * h) / 420;
      F = [
        [156, 22 * h, 54, -13 * h],
        [22 * h, 4 * h * h, 13 * h, -3 * h * h],
        [54, 13 * h, 156, -22 * h],
        [-13 * h, -3 * h * h, -22 * h, 4 * h * h],
      ].map((r) => r.map((x) => x * q));
    }
    for (let i = 0; i < 4; i++) {
      for (let j = i; j < 4; j++) {
        add(dof[i], dof[j], k[i][j] + (F ? F[i][j] : 0));
      }
    }
    els.push({
      x0,
      h,
      k,
      F,
      kf,
      dof,
      gp,
      k11,
      k12,
      k22,
      ea,
      at: mid,
    });
  }
  return {
    m,
    xs,
    keys,
    N,
    v,
    tL,
    tR,
    nd,
    K,
    els,
    near,
    hinge,
  };
}

export function factor(A, nd, fixed) {
  // LDLᵀ of the constrained band matrix
  const W = BANDWIDTH + 1;
  const F = Float64Array.from(A);
  for (const c of fixed.keys()) {
    for (let j = Math.max(0, c - BANDWIDTH); j < c; j++) {
      F[j * W + c - j] = 0;
    }
    for (let j = 1; j <= BANDWIDTH; j++) {
      F[c * W + j] = 0;
    }
    F[c * W] = 1;
  }
  const C = Float64Array.from(F);
  for (let j = 0; j < nd; j++) {
    const d = F[j * W];
    if (!(Math.abs(d) > 0)) {
      return null;
    }
    const e = Math.min(BANDWIDTH, nd - 1 - j);
    const l = [];
    for (let i = 1; i <= e; i++) {
      l.push(F[j * W + i] / d);
    }
    for (let i = 1; i <= e; i++) {
      for (let k = i; k <= e; k++) {
        F[(j + i) * W + k - i] -= l[i - 1] * F[j * W + k];
      }
    }
    for (let i = 1; i <= e; i++) {
      F[j * W + i] = l[i - 1];
    }
  }
  const back = (b) => {
    const x = Float64Array.from(b);
    for (let j = 0; j < nd; j++) {
      for (let i = 1; i <= BANDWIDTH && j + i < nd; i++) {
        x[j + i] -= F[j * W + i] * x[j];
      }
    }
    for (let j = 0; j < nd; j++) {
      x[j] /= F[j * W];
    }
    for (let j = nd - 1; j >= 0; j--) {
      for (let i = 1; i <= BANDWIDTH && j + i < nd; i++) {
        x[j] -= F[j * W + i] * x[j + i];
      }
    }
    return x;
  };
  const mul = (x) => {
    const y = new Float64Array(nd);
    for (let j = 0; j < nd; j++) {
      y[j] += C[j * W] * x[j];
      for (let i = 1; i <= BANDWIDTH && j + i < nd; i++) {
        const k = C[j * W + i];
        if (k) {
          y[j] += k * x[j + i];
          y[j + i] += k * x[j];
        }
      }
    }
    return y;
  };
  return (b) => {
    const x = back(b);
    for (let it = 0; it < 2; it++) {
      const r = mul(x);
      for (let i = 0; i < nd; i++) {
        r[i] = b[i] - r[i];
      }
      const d = back(r);
      for (let i = 0; i < nd; i++) {
        x[i] += d[i];
      }
    }
    return x;
  };
}

/** Supports -> springs on the diagonal and prescribed values. */
export function restrain(P, rel, off, zero) {
  const K = Float64Array.from(P.K);
  const fixed = new Map();
  const W = BANDWIDTH + 1;
  for (const s of P.m.sups) {
    if (!isPoint(s) || (off && off.has(s.id))) {
      continue;
    }
    const c = spec(s, rel);
    const n = P.near(s.x);
    const r = s.x > P.m.L / 2 ? P.tL[n] : P.tR[n];
    const dy = zero ? 0 : -(s.dy || 0);
    const dr = zero ? 0 : s.dr || 0; // settlement entered downward positive
    if (c.y === INF) {
      fixed.set(P.v[n], dy);
    } else if (c.y > 0) {
      K[P.v[n] * W] += c.y;
    }
    if (c.r === INF) {
      fixed.set(P.tL[n], dr);
      fixed.set(P.tR[n], dr);
    } else if (c.r > 0) {
      K[r * W] += c.r;
    }
  }
  return {
    K,
    fixed,
  };
}
