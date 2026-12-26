/* Beam solver: direct stiffness method with force-based elements.
   Element flexibility is integrated along the real section (tapers included), so prismatic members are exact.
   Sign rules: y up, u right, θ and applied couples counter-clockwise positive; loads entered downward positive;
   internal V = dM/dx with sagging M positive. */

import { canTaper, secMix, secProps } from './section/properties';
import type { BeamModel, Combo, LoadCase, Support, SupportType } from './types';
import { clamp } from './util';

export const INF = Infinity;

export const CASES: Record<LoadCase, string> = {
  D: 'Dead',
  L: 'Live',
  W: 'Wind',
  E: 'Seismic',
  O: 'Other',
};

export const SUPPORTS: Record<SupportType, { label: string; help: string }> = {
  pin: {
    label: 'Pin',
    help: 'Holds the beam vertically and horizontally, lets it rotate',
  },
  roller: {
    label: 'Roller',
    help: 'Holds the beam vertically, lets it slide and rotate',
  },
  fixed: {
    label: 'Fixed',
    help: 'Holds the beam in every direction',
  },
  sleeve: {
    label: 'Sliding clamp',
    help: 'Stops rotation and vertical movement, lets it slide along the beam axis',
  },
  guide: {
    label: 'Guide',
    help: 'Stops rotation, lets it move vertically. Use it on a line of symmetry',
  },
  spring: {
    label: 'Spring',
    help: 'Elastic vertical support, with optional rotational stiffness',
  },
  semi: {
    label: 'Semi-rigid pin',
    help: 'Pin with rotational stiffness, such as a flexible end plate',
  },
  hinge: {
    label: 'Internal hinge',
    help: 'Releases bending moment inside the beam',
  },
  found: {
    label: 'Elastic foundation',
    help: 'Continuous Winkler springs between two points',
  },
};

/** Stiffness in x, y and rotation: 0 free, INF rigid. `rel` holds released reactions as "id:y" or "id:r". */
export function spec(s: Support, rel?: Set<string> | null) {
  let r;
  switch (s.type) {
    case 'pin':
      r = [1, INF, 0];
      break;
    case 'roller':
      r = [0, INF, 0];
      break;
    case 'fixed':
      r = [1, INF, INF];
      break;
    case 'sleeve':
      r = [0, INF, INF];
      break;
    case 'guide':
      r = [1, 0, INF];
      break;
    case 'spring':
      r = [0, s.ky || 0, s.kr || 0];
      break;
    case 'semi':
      r = [1, INF, s.kr || 0];
      break;
    default:
      r = [0, 0, 0];
  }
  if (rel) {
    if (rel.has(s.id + ':y')) {
      r[1] = 0;
    }
    if (rel.has(s.id + ':r')) {
      r[2] = 0;
    }
  }
  return {
    x: r[0],
    y: r[1],
    r: r[2],
  };
}

export const isPoint = (s: { type: string }) => s.type !== 'hinge' && s.type !== 'found';

/** Loads of one combination, factored and split into elementary actions. */
export function actions(m: BeamModel, fac: Combo['f'] | null, o: { noSelf?: boolean } = {}) {
  const a = {
    P: [],
    M: [],
    q: [],
    T: [],
  };
  const f = (c) => (fac ? (fac[c] ?? 0) : 1);
  for (const l of m.loads) {
    const k = f(l.case || 'D');
    if (!k || l.off) {
      continue;
    }
    if (l.type === 'point') {
      const t = ((l.ang ?? 90) * Math.PI) / 180;
      a.P.push({
        x: l.x,
        P: k * l.F * Math.sin(t),
        H: k * l.F * Math.cos(t),
        id: l.id,
      });
    } else if (l.type === 'moment') {
      a.M.push({
        x: l.x,
        M: k * l.M,
        id: l.id,
      });
    } else if (l.type === 'dist') {
      if (l.x2 > l.x) {
        a.q.push({
          a: l.x,
          b: l.x2,
          w1: k * l.w1,
          w2: k * l.w2,
          id: l.id,
        });
      }
    } else if (l.type === 'temp') {
      a.T.push({
        a: l.x,
        b: l.x2,
        dT: k * (l.dT || 0),
        dG: k * (l.dG || 0),
        id: l.id,
      });
    }
  }
  if (m.opts.self && !o.noSelf && f('D')) {
    let x0 = 0;
    const k = f('D');
    for (const s of m.segs) {
      const S = secAt(m, s);
      const g = m.mats.find((z) => z.id === s.mat).rho * 9806.65;
      const w = (t) => {
        const p = secProps(S(t));
        return p ? p.A * g : 0;
      };
      const n = s.sec2 && s.sec2 !== s.sec && Math.abs(w(0.5) / ((w(0) + w(1)) / 2 || 1) - 1) > 1e-3 ? 12 : 1; // one trapezium when the area varies linearly
      for (let i = 0; i < n; i++) {
        a.q.push({
          a: x0 + ((s.to - x0) * i) / n,
          b: x0 + ((s.to - x0) * (i + 1)) / n,
          w1: k * w(i / n),
          w2: k * w((i + 1) / n),
          id: 'self',
          self: 1,
        });
      }
      x0 = s.to;
    }
  }
  return a;
}

export const secById = (m: BeamModel, id: string) => m.secs.find((s) => s.id === id) || m.secs[0];

/** t (0..1 within the segment) -> section */
function secAt(m, s) {
  const a = secById(m, s.sec);
  const b = s.sec2 ? secById(m, s.sec2) : null;
  return b && canTaper(a, b) ? (t) => secMix(a, b, t) : () => a;
}

const SCALAR_PROPS = ['A', 'I', 'Iy', 'St', 'Sb', 'S', 'Z', 'As', 'J', 'Cw', 'tk', 'r', 'ry', 'h'];

function interpolateProps(a, b, f) {
  const n = f < 0.5 ? a : b;
  const o = {
    ...n,
    near: n,
  };
  for (const k of SCALAR_PROPS) {
    if (a[k] != null && b[k] != null) {
      o[k] = a[k] + (b[k] - a[k]) * f;
    }
  }
  return o;
}

/** Section, properties, material at any x. */
export function propsAt(m: BeamModel, x: number, side = -1) {
  let x0 = 0;
  let i = 0;
  for (; i < m.segs.length - 1; i++) {
    if (side < 0 ? x <= m.segs[i].to + 1e-9 : x < m.segs[i].to - 1e-9) {
      break;
    }
    x0 = m.segs[i].to;
  }
  const s = m.segs[i];
  const t = s.to > x0 ? clamp((x - x0) / (s.to - x0), 0, 1) : 0; // tapers are tabulated at 1/48 steps and interpolated, so repeated look-ups stay cheap and smooth
  const a = secById(m, s.sec);
  const b = s.sec2 ? secById(m, s.sec2) : null;
  const tp = b && a.id !== b.id && canTaper(a, b);
  let sec = a;
  let p;
  if (tp) {
    const u = t * 48;
    const k = Math.min(47, Math.floor(u));
    const f = u - k;
    const p0 = secProps(secMix(a, b, k / 48));
    const p1 = secProps(secMix(a, b, (k + 1) / 48));
    sec = secMix(a, b, t);
    p = p0 && p1 ? interpolateProps(p0, p1, f) : null;
  } else {
    p = secProps(a);
  }
  return {
    seg: i,
    s,
    t,
    x0,
    sec,
    p,
    mat: m.mats.find((z) => z.id === s.mat) || m.mats[0],
    taper: tp,
  };
}

/** Letters for supports, left to right. */
export const supName = (m: BeamModel, id: string) => {
  const l = m.sups
    .filter(isPoint)
    .slice()
    .sort((a, b) => a.x - b.x);
  const i = l.findIndex((s) => s.id === id);
  return i < 0 ? '' : String.fromCharCode(65 + (i % 26)) + (i > 25 ? Math.floor(i / 26) : '');
};
