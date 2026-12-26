/* Hand calculations written from first principles, independent of the stiffness solver:
   equilibrium (determinate), force method (indeterminate), section cuts, parts table, double integration.
   Output blocks: {h} heading, {p} text with $inline math$, {e} equation, {t: {head, rows}} table. */

import { tx } from '../tex';

export const plainNumber = (v, k, d = 4) => {
  const s = tx.n(v, k, d).replace(/^-?0$/, '0');
  return s;
};

export const signed = (first, v, body) => (v < 0 ? ' - ' : first ? '' : ' + ') + body;

export function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i; k < n; k++) {
      if (Math.abs(M[k][i]) > Math.abs(M[p][i])) {
        p = k;
      }
    }
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = 0; k < n; k++) {
      if (k !== i) {
        const f = M[k][i] / M[i][i];
        for (let j = i; j <= n; j++) {
          M[k][j] -= f * M[i][j];
        }
      }
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

export function rank(A) {
  const M = A.map((r) => r.slice());
  let k = 0;
  for (let c = 0; c < M[0].length && k < M.length; c++) {
    let p = k;
    for (let i = k; i < M.length; i++) {
      if (Math.abs(M[i][c]) > Math.abs(M[p][c])) {
        p = i;
      }
    }
    if (Math.abs(M[p][c]) < 1e-9) {
      continue;
    }
    [M[k], M[p]] = [M[p], M[k]];
    for (let i = k + 1; i < M.length; i++) {
      const f = M[i][c] / M[k][c];
      for (let j = c; j < M[0].length; j++) {
        M[i][j] -= f * M[k][j];
      }
    }
    k++;
  }
  return k;
}
