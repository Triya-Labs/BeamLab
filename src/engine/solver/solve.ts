import { INF, actions, isPoint, spec } from '../model';
import type { BeamModel, Combo, Solution } from '../types';
import { fmt } from '../format';
import { secProblem } from '../section/properties';
import { axial } from './axial';
import { determinacy } from './determinacy';
import { evalAt, summarize } from './results';
import { snapModel } from './snap';
import { BANDWIDTH, factor, prepare, restrain } from './stiffness';

interface SolveOptions {
  /** Released reactions, for the force method. */
  release?: Set<string> | null;
  /** Keep one-way supports in place even in tension. */
  linear?: boolean;
  noSelf?: boolean;
  noSettle?: boolean;
  n?: number;
  extra?: number[];
}

export function solve(m: BeamModel, fac: Combo['f'] | null, o: SolveOptions = {}): Solution {
  for (const s of m.secs) {
    const e = secProblem(s);
    if (e) {
      return {
        ok: false,
        err: `Section “${s.name}”: ${e}.`,
        code: 'section',
      };
    }
  }
  if (!(m.L > 0)) {
    return {
      ok: false,
      err: 'Beam length must be above zero.',
      code: 'length',
    };
  }
  const snapped = snapModel(m);
  if (snapped.clash) {
    const [a, b] = snapped.clash;
    return {
      ok: false,
      err: `Two supports or hinges near x = ${fmt(a, 'len')} are only ${fmt(Math.abs(a - b), 'dim')} apart, which is too close to solve. Put them at the same point, or at least ${fmt(m.L * 1e-4, 'dim')} apart.`,
      code: 'spacing',
    };
  }
  m = snapped.m;
  const off = new Set<string>();
  const one = m.sups.filter((s) => s.oneWay && isPoint(s));
  let r: Solution | null = null;
  let settled = !one.length || !!o.linear;
  // Changing every wrong support at once is quick but can go round in circles. After a few rounds
  // change one at a time, always the first wrong one, which cannot repeat itself.
  const TOGETHER = 10;
  const rounds = TOGETHER + Math.min(200, 2 ** one.length);
  for (let it = 0; it < rounds; it++) {
    const det = determinacy(m, o.release, off);
    if (!det.stable) {
      return {
        ok: false,
        err: mechanismText(m, off),
        code: 'mechanism',
        det,
      };
    }
    r = solveOnce(m, fac, o, off, det);
    if (!r.ok || settled) {
      break;
    }
    let chg = false; // compression-only supports: release those in tension, re-seat those penetrated
    for (const s of one) {
      if (chg && it >= TOGETHER) {
        break;
      }
      const q = r.reac.find((z) => z.id === s.id);
      if (!off.has(s.id) && q && q.Fy < -1e-6 * r.scaleF) {
        off.add(s.id);
        chg = true;
      } else if (off.has(s.id) && evalAt(r, s.x).v < -1e-6 - (s.dy || 0)) {
        off.delete(s.id);
        chg = true;
      }
    }
    if (!chg) {
      settled = true;
      break;
    }
  }
  if (r.ok && !settled) {
    return {
      ok: false,
      err: 'The one-way supports keep switching between contact and lift-off, so no steady answer was found. Hold one of them down or move a load.',
      code: 'contact',
    };
  }
  if (r.ok) {
    r.lifted = [...off];
  }
  return r;
}

function mechanismText(m, off) {
  if (off.size) {
    return 'With the loads as drawn the beam lifts off its one-way supports and nothing else holds it. Add a support that can pull down, or change the loads.';
  }
  const n = m.sups.filter(isPoint);
  if (!n.length && !m.sups.some((s) => s.type === 'found')) {
    return 'The beam has no supports yet. Add a pin and a roller, or one fixed support.';
  }
  if (n.length === 1) {
    return 'One support without rotational stiffness cannot hold the beam. Add a second support or make this one fixed.';
  }
  if (m.sups.some((s) => s.type === 'hinge')) {
    return 'The hinges turn this beam into a mechanism. Remove a hinge or add a support to the part that can swing.';
  }
  return 'The supports do not hold the beam still. Add a support or change one to fixed.';
}

function solveOnce(m, fac, o, off, det): Solution {
  const P = prepare(m, o);
  const { K, fixed } = restrain(P, o.release, off, o.noSettle);
  const inv = factor(K, P.nd, fixed);
  if (!inv) {
    return {
      ok: false,
      err: 'The stiffness matrix is singular. Check the supports.',
      code: 'singular',
      det,
    };
  }
  return recover(m, P, K, fixed, inv, actions(m, fac, o), off, det, o);
}

function loadVector(P, act) {
  const f = new Float64Array(P.nd);
  const eq = [];
  for (const p of act.P) {
    f[P.v[P.near(p.x)]] -= p.P;
  }
  for (const c of act.M) {
    const n = P.near(c.x);
    f[c.x > P.m.L / 2 ? P.tL[n] : P.tR[n]] += c.M;
  }
  P.els.forEach((e) => {
    let q1 = 0;
    let q2 = 0;
    let kT = 0;
    let eT = 0;
    const x1 = e.x0 + e.h;
    const md = e.x0 + e.h / 2;
    for (const q of act.q) {
      if (md > q.a && md < q.b) {
        const g = (q.w2 - q.w1) / (q.b - q.a);
        q1 -= q.w1 + g * (e.x0 - q.a);
        q2 -= q.w1 + g * (x1 - q.a);
      }
    }
    for (const t of act.T) {
      if (md > t.a && md < t.b) {
        kT += t.dG;
        eT += t.dT;
      }
    } // dG: bottom minus top
    let dv = 0;
    let dt = 0;
    if (q1 || q2 || kT) {
      for (const g of e.gp) {
        const r = e.h - g.s;
        const qs = q1 + ((q2 - q1) * g.s) / e.h;
        const M = (qs * r * r) / 2 + ((q2 - qs) * r * r) / 3;
        const V = (r * (qs + q2)) / 2;
        const kap = M / g.EI + (e.at.mat.alpha * kT) / g.h;
        dv += g.W * (kap * r + V * g.sh);
        dt += g.W * kap;
      }
    }
    const p3 = e.k11 * dv + e.k12 * dt;
    const p4 = e.k12 * dv + e.k22 * dt;
    const h = e.h;
    const tot = (h * (q1 + q2)) / 2;
    const mo = h * h * (q1 / 6 + q2 / 3);
    const F = [-p3 + tot, -h * p3 - p4 + mo, p3, p4];
    for (let i = 0; i < 4; i++) {
      f[e.dof[i]] += F[i];
    }
    eq.push({
      q1,
      q2,
      F,
      eT,
      kT,
    });
  });
  return {
    f,
    eq,
  };
}

/** Turns loads into displacements, then into internal actions and reactions. */
export function recover(m: BeamModel, P, K, fixed, inv, act, off, det, o): Solution {
  const { f, eq } = loadVector(P, act);
  const b = Float64Array.from(f);
  const W = BANDWIDTH + 1;
  const get = (i, j) => {
    if (i > j) {
      [i, j] = [j, i];
    }
    return j - i > BANDWIDTH ? 0 : K[i * W + j - i];
  };
  for (const [c, g] of fixed) {
    if (g) {
      for (let j = Math.max(0, c - BANDWIDTH); j <= Math.min(P.nd - 1, c + BANDWIDTH); j++) {
        if (j !== c) {
          b[j] -= get(c, j) * g;
        }
      }
    }
  }
  for (const [c, g] of fixed) {
    b[c] = g;
  }
  const u = inv(b);
  // end forces, then internal actions by statics inside each element
  const node = new Float64Array(P.nd);
  const els = P.els.map((e, i) => {
    const d = e.dof.map((j) => u[j]);
    const p = [0, 1, 2, 3].map((a) => {
      let s = -eq[i].F[a];
      for (let c = 0; c < 4; c++) {
        s += (e.k[a][c] + (e.F ? e.F[a][c] : 0)) * d[c];
      }
      return s;
    });
    e.dof.forEach((j, a) => {
      node[j] += p[a];
    });
    const q1 = eq[i].q1 - e.kf * d[0];
    const q2 = eq[i].q2 - e.kf * d[2];
    return {
      x0: e.x0,
      h: e.h,
      V0: p[0],
      M0: -p[1],
      q1,
      q2,
      v0: d[0],
      t0: d[1],
      v1: d[2],
      t1: d[3],
      N: 0,
      at: e.at,
      kT: eq[i].kT,
    };
  }); // axial line: independent of bending in linear theory
  const ax = axial(m, P, act, eq, off, o.release);
  if (!ax.ok) {
    return {
      ok: false,
      err: ax.err,
      code: 'axial',
      det,
    };
  }
  els.forEach((e, i) => {
    e.N = ax.N[i];
  });
  let scaleF = 1e-9;
  for (const p of act.P) {
    scaleF = Math.max(scaleF, Math.abs(p.P));
  }
  for (const q of act.q) {
    scaleF = Math.max(scaleF, Math.max(Math.abs(q.w1), Math.abs(q.w2)) * (q.b - q.a));
  }
  for (const c of act.M) {
    scaleF = Math.max(scaleF, Math.abs(c.M) / m.L);
  }
  for (const e of els) {
    scaleF = Math.max(scaleF, Math.abs(e.V0) * 1e-3);
  }
  {
    const a = P.els[0].at;
    const EI = a.mat.E * a.p.I;
    for (const t of act.T) {
      scaleF = Math.max(scaleF, (EI * a.mat.alpha * Math.abs(t.dG)) / a.p.h / m.L);
    }
    for (const s of m.sups) {
      scaleF = Math.max(scaleF, (EI * Math.abs(s.dy || 0)) / m.L ** 3, (EI * Math.abs(s.dr || 0)) / m.L ** 2);
    }
  }
  const reac = [];
  for (const s of m.sups) {
    if (!isPoint(s)) {
      continue;
    }
    const n = P.near(s.x);
    const c = spec(s, o.release);
    const out = off && off.has(s.id);
    let Fy = 0;
    let Mz = 0;
    if (!out && c.y > 0) {
      Fy = c.y === INF ? node[P.v[n]] - appliedAt(act, P, n) : -c.y * u[P.v[n]];
    }
    if (!out && c.r > 0) {
      Mz = c.r === INF ? sumRot(P, node, act, n) : -c.r * u[s.x > m.L / 2 ? P.tL[n] : P.tR[n]];
    }
    // rigid supports in one place share what the node carries
    const here = m.sups.filter((z) => isPoint(z) && P.near(z.x) === n && !(off && off.has(z.id)));
    if (c.y === INF) {
      Fy /= Math.max(1, here.filter((z) => spec(z, o.release).y === INF).length);
    }
    if (c.r === INF) {
      Mz /= Math.max(1, here.filter((z) => spec(z, o.release).r === INF).length);
    }
    reac.push({
      id: s.id,
      x: s.x,
      Fy: snap(Fy, scaleF),
      M: snap(Mz, scaleF * m.L),
      Fx: snap(ax.R[s.id] || 0, scaleF),
      v: u[P.v[n]],
      shared: here.length > 1,
      off: out,
    });
  }
  const R: Solution = {
    ok: true,
    m,
    xs: P.xs,
    keys: P.keys,
    els,
    reac,
    act,
    det,
    scaleF,
    u,
    P,
  };
  summarize(R);
  return R;
}

const snap = (x, s) => (Math.abs(x) < 1e-7 * s ? 0 : x);

const appliedAt = (act, P, n) => act.P.reduce((s, p) => (P.near(p.x) === n ? s - p.P : s), 0);

function sumRot(P, node, act, n) {
  let r = node[P.tL[n]];
  if (P.tR[n] !== P.tL[n]) {
    r += node[P.tR[n]];
  }
  for (const c of act.M) {
    if (P.near(c.x) === n) {
      r -= c.M;
    }
  }
  return r;
}
