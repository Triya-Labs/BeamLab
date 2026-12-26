import { INF } from '../model';
import { clamp } from '../util';

export const elementV = (e, s) => e.V0 + e.q1 * s + ((e.q2 - e.q1) * s * s) / (2 * e.h);

export const elementM = (e, s) => e.M0 + e.V0 * s + (e.q1 * s * s) / 2 + ((e.q2 - e.q1) * s ** 3) / (6 * e.h);

export const elementDeflection = (e, s) => {
  const z = s / e.h;
  const z2 = z * z;
  const z3 = z2 * z;
  return (
    e.v0 * (1 - 3 * z2 + 2 * z3) +
    e.t0 * e.h * (z - 2 * z2 + z3) +
    e.v1 * (3 * z2 - 2 * z3) +
    e.t1 * e.h * (z3 - z2)
  );
};

const elementSlope = (e, s) => {
  const z = s / e.h;
  const z2 = z * z;
  return ((e.v1 - e.v0) / e.h) * (6 * z - 6 * z2) + e.t0 * (1 - 4 * z + 3 * z2) + e.t1 * (3 * z2 - 2 * z);
};

/** Values at x. side −1: just left of x, +1: just right. */
export function evalAt(R, x, side = -1) {
  const E = R.els;
  let a = 0;
  let b = E.length - 1;
  x = clamp(x, 0, R.m.L);
  const tol = R.m.L * 1e-7;
  while (a < b) {
    const c = (a + b) >> 1;
    if (side < 0 ? E[c].x0 + E[c].h >= x - tol : E[c].x0 + E[c].h > x + tol) {
      b = c;
    } else {
      a = c + 1;
    }
  }
  const e = E[a];
  const s = clamp(x - e.x0, 0, e.h);
  const z = R.z;
  const c = (v, t) => (z && Math.abs(v) < t ? 0 : v); // rounding noise reads as zero
  return {
    x,
    V: c(elementV(e, s), z && z.V),
    M: c(elementM(e, s), z && z.M),
    N: e.N,
    v: c(elementDeflection(e, s), z && z.v),
    t: c(elementSlope(e, s), z && z.t),
    w: -(e.q1 + ((e.q2 - e.q1) * s) / e.h),
    e,
  };
}

export function summarize(R) {
  const X = [];
  const V = [];
  const M = [];
  const T = [];
  const D = [];
  const N = [];
  const ex = {
    M: [
      {
        v: -INF,
        x: 0,
      },
      {
        v: INF,
        x: 0,
      },
    ],
    V: [
      {
        v: -INF,
        x: 0,
      },
      {
        v: INF,
        x: 0,
      },
    ],
    v: [
      {
        v: -INF,
        x: 0,
      },
      {
        v: INF,
        x: 0,
      },
    ],
    t: [
      {
        v: -INF,
        x: 0,
      },
      {
        v: INF,
        x: 0,
      },
    ],
    N: [
      {
        v: -INF,
        x: 0,
      },
      {
        v: INF,
        x: 0,
      },
    ],
  };
  const hit = (k, v, x) => {
    const e = ex[k];
    if (v > e[0].v + 1e-9 * Math.abs(v)) {
      e[0] = {
        v,
        x,
      };
    }
    if (v < e[1].v - 1e-9 * Math.abs(v)) {
      e[1] = {
        v,
        x,
      };
    }
  };
  let mS = 0;
  let mM = 0;
  for (const e of R.els) {
    for (const s of [0, e.h]) {
      const x = e.x0 + s;
      const a = elementV(e, s);
      const b = elementM(e, s);
      const t = s ? e.t1 : e.t0;
      const d = s ? e.v1 : e.v0;
      X.push(x);
      V.push(a);
      M.push(b);
      T.push(t);
      D.push(d);
      N.push(e.N);
      mS = Math.max(mS, Math.abs(a));
      mM = Math.max(mM, Math.abs(b));
    }
  }
  const zV = 1e-7 * Math.max(mS, R.scaleF * 0.1);
  const zM = 1e-7 * Math.max(mM, R.scaleF * R.m.L * 0.1);
  for (let i = 0; i < X.length; i++) {
    if (Math.abs(V[i]) < zV) {
      V[i] = 0;
    }
    if (Math.abs(M[i]) < zM) {
      M[i] = 0;
    }
    hit('V', V[i], X[i]);
    hit('M', M[i], X[i]);
    hit('t', T[i], X[i]);
    hit('v', D[i], X[i]);
    hit('N', N[i], X[i]);
  }
  for (const e of R.els) {
    // interior extremes
    const a = e.V0;
    const b = elementV(e, e.h);
    if (a * b < 0) {
      let l = 0;
      let h = e.h;
      for (let i = 0; i < 50; i++) {
        const c = (l + h) / 2;
        if (elementV(e, c) * a > 0) {
          l = c;
        } else {
          h = c;
        }
      }
      hit('M', elementM(e, l), e.x0 + l);
    }
    if (e.t0 * e.t1 < 0) {
      let l = 0;
      let h = e.h;
      for (let i = 0; i < 50; i++) {
        const c = (l + h) / 2;
        if (elementSlope(e, c) * e.t0 > 0) {
          l = c;
        } else {
          h = c;
        }
      }
      hit('v', elementDeflection(e, l), e.x0 + l);
    }
  }
  R.s = {
    x: X,
    V,
    M,
    t: T,
    v: D,
    N,
  };
  R.z = {
    V: zV,
    M: zM,
    v: 1e-9 * Math.max(ex.v[0].v, -ex.v[1].v),
    t: 1e-9 * Math.max(ex.t[0].v, -ex.t[1].v),
  };
  R.max = {};
  for (const k in ex) {
    const [a, b] = ex[k];
    R.max[k] = {
      pos: a,
      neg: b,
      abs: Math.abs(a.v) >= Math.abs(b.v) ? a : b,
    };
  }
}
