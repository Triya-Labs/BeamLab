import { METHODS } from './checks/capacity';
import { OPT, blankModel } from './examples';
import { CASES, SUPPORTS } from './model';
import { SHAPES } from './section/shapes';
import type { BeamModel } from './types';

const NEEDS = {
  point: ['x', 'F', 'ang'],
  dist: ['x', 'x2', 'w1', 'w2'],
  moment: ['x', 'M'],
  temp: ['x', 'x2', 'dT', 'dG'],
};

/** Reads a saved project. Files can come from anywhere, so every value is checked and
    anything unreadable is refused or replaced by its default. */
export function parseProject(m: any): BeamModel {
  if (
    !m ||
    typeof m !== 'object' ||
    !(m.L > 0) ||
    !Array.isArray(m.segs) ||
    !m.segs.length ||
    !Array.isArray(m.secs) ||
    !m.secs.length
  ) {
    throw new Error('This file is not a Beam Lab project.');
  }
  const N = (o, ks) => {
    for (const k of ks) {
      if (o[k] != null) {
        o[k] = +o[k];
        if (!Number.isFinite(o[k])) {
          throw new Error(`The project has an unreadable value (${k}).`);
        }
      }
    }
  };
  const idOk = (s) =>
    String(s)
      .replace(/[^\w-]/g, '')
      .slice(0, 40);
  const b = blankModel();
  const out: any = {
    ...b,
    ...m,
    opts: {
      ...b.opts,
      ...(m.opts || {}),
    },
    info: m.info || {},
    combos: Array.isArray(m.combos) && m.combos.length ? m.combos : b.combos,
    train: (Array.isArray(m.train) ? m.train : [])
      .map((a) => ({ d: Math.max(0, +a?.d || 0), P: +a?.P || 0 }))
      .slice(0, 40)
      .sort((p, q) => p.d - q.d),
  };
  if (!out.train.length) {
    out.train = b.train;
  }
  // distances are measured from the first axle
  const d0 = out.train[0].d;
  out.train = out.train.map((a) => ({ ...a, d: a.d - d0 }));
  out.L = +m.L;
  out.name = String(m.name || 'Untitled beam').slice(0, 80);
  for (const c of ['mats', 'secs', 'segs', 'sups', 'loads', 'combos']) {
    out[c] = (out[c] || []).map((o) => ({
      ...o,
      id: idOk(o.id),
    }));
  }
  for (const s of out.segs) {
    s.sec = idOk(s.sec);
    s.sec2 = s.sec2 ? idOk(s.sec2) : null;
    s.mat = idOk(s.mat);
    N(s, ['to']);
    if (!out.secs.some((q) => q.id === s.sec)) {
      s.sec = out.secs[0].id;
    }
    if (!out.mats.some((q) => q.id === s.mat)) {
      if (!out.mats.length) {
        out.mats = b.mats;
      }
      s.mat = out.mats[0].id;
    }
  }
  out.sups = out.sups.filter((s) => SUPPORTS[s.type]);
  out.loads = out.loads.filter((l) => ['point', 'dist', 'moment', 'temp'].includes(l.type));
  for (const s of out.sups) {
    N(s, ['x', 'x2', 'ky', 'kr', 'kf', 'dy', 'dr']);
  }
  for (const l of out.loads) {
    N(l, ['x', 'x2', 'F', 'ang', 'M', 'w1', 'w2', 'dT', 'dG']);
    if (!CASES[l.case]) {
      l.case = 'D';
    }
    // a value left out counts as zero, not as an unreadable number
    for (const k of NEEDS[l.type]) {
      l[k] ??= k === 'ang' ? 90 : k === 'x2' ? out.L : 0;
    }
  }
  for (const s of out.mats) {
    N(s, ['E', 'nu', 'Fy', 'Fu', 'rho', 'alpha']);
    s.nu ??= 0.3;
    s.rho ??= 7.85e-9;
    s.alpha ??= 1.2e-5;
    s.Fu ??= s.Fy;
    if (!(s.E > 0) || !(s.Fy > 0)) {
      throw new Error(`The material “${s.name || s.id}” needs a stiffness and a yield strength above zero.`);
    }
  }
  for (const k in out.opts) {
    if (typeof OPT[k] === 'number') {
      out.opts[k] = +out.opts[k] > 0 ? +out.opts[k] : OPT[k];
    } else if (typeof OPT[k] === 'boolean') {
      out.opts[k] = !!out.opts[k];
    }
  }
  if (!METHODS[out.opts.method]) {
    out.opts.method = 'asd';
  }
  for (const s of out.secs) {
    if (s.src === 'cat' && !(s.cat?.A > 0)) {
      s.src = 'shape'; // no catalogue values in the file: compute them from the dimensions
    }
    if (s.src === 'draw') {
      s.prims = (s.prims || []).map((p) =>
        p.t === 'circ'
          ? {
              t: 'circ',
              x: +p.x,
              y: +p.y,
              r: +p.r,
              hole: !!p.hole,
            }
          : {
              t: 'poly',
              p: (p.p || []).map((v) => [+v[0], +v[1]]),
              hole: !!p.hole,
            },
      );
    } else if (!SHAPES[s.shape]) {
      throw new Error('The project uses a section shape this version does not know.');
    } else {
      for (const k in s.d) {
        s.d[k] = +s.d[k] || 0;
      }
    }
  }
  for (const c of out.combos) {
    c.name = String(c.name || 'Combination').slice(0, 80);
    c.f = { ...(c.f || {}) };
    for (const k in c.f) {
      c.f[k] = +c.f[k] || 0;
    }
    if (!['both', 'strength', 'service'].includes(c.kind)) {
      c.kind = 'both';
    }
  }
  return out;
}
