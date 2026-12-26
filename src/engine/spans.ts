import { isPoint, spec } from './model';
import type { BeamModel } from './types';

export interface Span {
  a: number;
  b: number;
  /** free: no support at all. half: runs to a line of symmetry. cant: overhang from `root`. */
  kind: 'span' | 'cant' | 'half' | 'free';
  root?: number;
}

/** Splits the beam at its vertical supports. Supports the beam has lifted off do not count. */
export function spans(m: BeamModel, lifted: string[] = []): Span[] {
  const xs = [
    ...new Set(m.sups.filter((s) => isPoint(s) && spec(s).y > 0 && !lifted.includes(s.id)).map((s) => s.x)),
  ].sort((a, b) => a - b);
  const L = m.L;
  const o: Span[] = [];
  const tol = 1e-6 * L;
  if (!xs.length) {
    return [
      {
        a: 0,
        b: L,
        kind: 'free',
      },
    ];
  }
  const g = (x) => m.sups.some((s) => s.type === 'guide' && Math.abs(s.x - x) < tol);
  if (xs[0] > tol) {
    o.push({
      a: 0,
      b: xs[0],
      kind: g(0) ? 'half' : 'cant',
      root: xs[0],
    });
  }
  for (let i = 1; i < xs.length; i++) {
    o.push({
      a: xs[i - 1],
      b: xs[i],
      kind: 'span',
    });
  }
  if (xs[xs.length - 1] < L - tol) {
    o.push({
      a: xs[xs.length - 1],
      b: L,
      kind: g(L) ? 'half' : 'cant',
      root: xs[xs.length - 1],
    });
  }
  return o;
}
