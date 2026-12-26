import { actions } from '../model';
import { determinacy } from './determinacy';
import { factor, prepare, restrain } from './stiffness';
import { snapModel } from './snap';
import { clone } from '../util';

/** Lowest natural frequencies by inverse iteration with a consistent mass matrix. */
export function modes(m, count = 4, loadMass = false, fac = null) {
  const snapped = snapModel(m);
  if (snapped.clash) {
    return null;
  }
  m = snapped.m;
  const lin = clone(m);
  const det = determinacy(m);
  if (!det.stable) {
    return null;
  }
  const P = prepare(lin, {
    n: 70,
  });
  const { K, fixed } = restrain(P, null, null, true);
  const inv = factor(K, P.nd, fixed);
  if (!inv) {
    return null;
  }
  const act = loadMass
    ? actions(
        m,
        fac || {
          D: 1,
          L: 0,
        },
        {
          noSelf: true,
        },
      )
    : {
        P: [],
        q: [],
      };
  const g = 9806.65;
  const Me = P.els.map((e) => {
    const p = e.at.p;
    let mu = e.at.mat.rho * p.A;
    for (const q of act.q) {
      const x = e.x0 + e.h / 2;
      if (x > q.a && x < q.b) {
        mu += Math.max(0, q.w1 + ((q.w2 - q.w1) * (x - q.a)) / (q.b - q.a)) / g;
      }
    }
    const h = e.h;
    const k = (mu * h) / 420;
    return {
      d: e.dof,
      mass: mu * h,
      m: [
        [156, 22 * h, 54, -13 * h],
        [22 * h, 4 * h * h, 13 * h, -3 * h * h],
        [54, 13 * h, 156, -22 * h],
        [-13 * h, -3 * h * h, -22 * h, 4 * h * h],
      ].map((r) => r.map((x) => x * k)),
    };
  });
  const pm = act.P.map((p) => [P.v[P.near(p.x)], Math.max(0, p.P) / g]);
  const mul = (x) => {
    const y = new Float64Array(P.nd);
    for (const e of Me) {
      for (let i = 0; i < 4; i++) {
        let s = 0;
        for (let j = 0; j < 4; j++) {
          s += e.m[i][j] * x[e.d[j]];
        }
        y[e.d[i]] += s;
      }
    }
    for (const [i, q] of pm) {
      y[i] += q * x[i];
    }
    for (const c of fixed.keys()) {
      y[c] = 0;
    }
    return y;
  };
  const dot = (a, b) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) {
      s += a[i] * b[i];
    }
    return s;
  };
  const out = [];
  const MX = [];
  const free = P.nd - fixed.size;
  for (let k = 0; k < Math.min(count, free); k++) {
    let x = new Float64Array(P.nd);
    let w2 = 0;
    for (let i = 0; i < P.N; i++) {
      const z = P.xs[i] / m.L;
      x[P.v[i]] =
        Math.sin((k + 1) * Math.PI * z) + 0.3 * z ** (k + 1) + 0.17 * Math.cos((k + 0.5) * Math.PI * z);
    }
    for (const c of fixed.keys()) {
      x[c] = 0;
    }
    for (let it = 0; it < 300; it++) {
      for (let j = 0; j < out.length; j++) {
        const a = dot(x, MX[j]);
        for (let i = 0; i < x.length; i++) {
          x[i] -= a * out[j].x[i];
        }
      }
      const y = inv(mul(x));
      for (const c of fixed.keys()) {
        y[c] = 0;
      }
      for (let j = 0; j < out.length; j++) {
        const a = dot(y, MX[j]);
        for (let i = 0; i < y.length; i++) {
          y[i] -= a * out[j].x[i];
        }
      }
      const My = mul(y);
      const n = dot(y, My);
      const lam = dot(y, mul(x)) / n;
      for (let i = 0; i < y.length; i++) {
        y[i] /= Math.sqrt(n);
      }
      x = y;
      const d = Math.abs(lam - w2) / (Math.abs(lam) || 1);
      w2 = lam;
      if (d < 1e-11 && it > 3) {
        break;
      }
    }
    if (!(w2 > 0)) {
      break;
    }
    MX.push(mul(x));
    const vs = P.xs.map((_, i) => x[P.v[i]]);
    const top = Math.max(...vs.map(Math.abs)) || 1;
    out.push({
      f: Math.sqrt(w2) / (2 * Math.PI),
      x,
      xs: P.xs,
      v: vs.map((z) => z / top),
    });
  }
  return {
    modes: out,
    mass: Me.reduce((s, e) => s + e.mass, 0) + pm.reduce((s, q) => s + q[1], 0),
  };
}
