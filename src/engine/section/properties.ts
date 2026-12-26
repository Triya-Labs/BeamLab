import { rotatePrims, scan } from './geometry';
import { SHAPES } from './shapes';
import { lerp } from '../util';

const propsCache = new Map();

export const secPrims = (s) => rotatePrims(s.src === 'draw' ? s.prims : SHAPES[s.shape].make(s.d), s.rot);

export const secProblem = (s) => {
  if (s.src === 'draw') {
    return s.prims && s.prims.some((p) => !p.hole) ? '' : 'Draw at least one solid shape';
  }
  const S = SHAPES[s.shape];
  for (const [k, l] of S.f) {
    if (!(s.d[k] > 0) && !(S.zero || []).includes(k) && !(s.shape === 'angle2' && k === 'g')) {
      return l + ' must be above zero';
    }
  }
  return S.bad ? S.bad(s.d) : '';
};

/** Full property set used by the solver and the checks. */
export function secProps(s) {
  const key = JSON.stringify([s.src, s.shape, s.d, s.rot, s.prims, s.geo, s.cat]);
  let p = propsCache.get(key);
  if (p) {
    return p;
  }
  if (secProblem(s)) {
    return null;
  }
  const pr = secPrims(s);
  const g = scan(pr);
  if (!g) {
    return null;
  }
  const S = SHAPES[s.shape];
  const tor =
    s.src !== 'draw' && S && S.tor
      ? S.tor(s.d)
      : {
          J: null,
          Cw: null,
        };
  p = {
    ...g,
    J: tor.J,
    Cw: tor.Cw,
    prims: pr,
    geo: g,
    source: 'geometry',
  };
  const weak = (s.rot || 0) % 180 !== 0;
  if (s.src === 'cat' && !s.geo) {
    const c = s.cat;
    p.source = 'catalogue';
    p.A = c.A;
    p.I = (weak ? c.Iy : c.Ix) || g.I;
    p.Iy = (weak ? c.Ix : c.Iy) || g.Iy;
    p.St = p.I / g.ct;
    p.Sb = p.I / g.cb;
    p.S = Math.min(p.St, p.Sb);
    p.Z = (weak ? c.Zy : c.Zx) || (g.Z * p.I) / g.I;
    if (c.J) {
      p.J = c.J;
    }
    if (c.Cw != null) {
      p.Cw = c.Cw;
    }
  }
  p.weak = weak;
  p.tk = g.qb / g.I; // τmax = V·tk
  p.r = Math.sqrt(p.I / p.A);
  p.ry = Math.sqrt(p.Iy / p.A);
  p.asym = Math.abs(g.Ixy) > 0.02 * Math.max(g.I, g.Iy); // bending plane is not a principal plane
  if (propsCache.size > 900) {
    propsCache.clear();
  }
  propsCache.set(key, p);
  return p;
}

export const canTaper = (a, b) =>
  a && b && a.src !== 'draw' && b.src !== 'draw' && a.shape === b.shape && a.rot % 180 === b.rot % 180;

/** Section between a and b at fraction t (dimensions vary linearly). */
export function secMix(a, b, t) {
  if (t <= 0) {
    return a;
  }
  if (t >= 1) {
    return b;
  }
  const d: Record<string, number> = {};
  for (const [k] of SHAPES[a.shape].f) {
    d[k] = lerp(a.d[k] || 0, b.d[k] || 0, t);
  }
  if (a.d.k && b.d.k) {
    d.k = lerp(a.d.k, b.d.k, t);
  }
  return {
    src: 'shape',
    shape: a.shape,
    d,
    rot: a.rot,
  };
}
