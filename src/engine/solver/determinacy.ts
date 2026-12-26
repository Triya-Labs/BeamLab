import { isPoint, spec } from '../model';
import type { BeamModel } from '../types';

/** Rigid-part test: finds mechanisms and the degree of static indeterminacy. */
export function determinacy(m: BeamModel, rel?: Set<string> | null, off?: Set<string> | null) {
  const L = m.L;
  const hs = m.sups
    .filter((s) => s.type === 'hinge' && s.x > 1e-6 * L && s.x < L * (1 - 1e-6))
    .map((s) => s.x)
    .sort((a, b) => a - b)
    .filter((x, i, a) => !i || x - a[i - 1] > 1e-7 * L);
  const n = 2 * (hs.length + 1);
  const rows = [];
  const part = (x) => {
    let i = 0;
    while (i < hs.length && x > hs[i] + 1e-9 * L) {
      i++;
    }
    return i;
  };
  let elastic = false;
  hs.forEach((x, i) => {
    const r = Array(n).fill(0);
    r[2 * i] = 1;
    r[2 * i + 1] = x / L;
    r[2 * i + 2] = -1;
    r[2 * i + 3] = -x / L;
    rows.push(r);
  });
  let re = 0;
  for (const s of m.sups) {
    if (s.type === 'found' && s.kf > 0) {
      elastic = true;
      for (const x of [s.x, s.x2]) {
        const p = part(x);
        const r = Array(n).fill(0);
        r[2 * p] = 1;
        r[2 * p + 1] = x / L;
        rows.push(r);
      }
      continue;
    }
    if (!isPoint(s) || (off && off.has(s.id))) {
      continue;
    }
    const c = spec(s, rel);
    const p = part(s.x);
    if (c.y > 0) {
      const r = Array(n).fill(0);
      r[2 * p] = 1;
      r[2 * p + 1] = s.x / L;
      rows.push(r);
      re++;
    }
    if (c.r > 0) {
      const r = Array(n).fill(0);
      r[2 * p + 1] = 1;
      rows.push(r);
      re++;
    }
  }
  let rank = 0;
  const A = rows.map((r) => r.slice());
  for (let c = 0; c < n && rank < A.length; c++) {
    let b = rank;
    for (let i = rank; i < A.length; i++) {
      if (Math.abs(A[i][c]) > Math.abs(A[b][c])) {
        b = i;
      }
    }
    if (Math.abs(A[b][c]) < 1e-9) {
      continue;
    }
    [A[rank], A[b]] = [A[b], A[rank]];
    for (let i = 0; i < A.length; i++) {
      if (i !== rank) {
        const f = A[i][c] / A[rank][c];
        if (f) {
          for (let k = c; k < n; k++) {
            A[i][k] -= f * A[rank][k];
          }
        }
      }
    }
    rank++;
  }
  return {
    n,
    reactions: re,
    hinges: hs,
    mech: n - rank,
    degree: re - 2 - hs.length,
    elastic,
    stable: rank === n,
  };
}
