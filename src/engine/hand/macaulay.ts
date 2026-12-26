import { plainNumber, signed } from './helpers';
import { tx } from '../tex';
import { unitFactor } from '../units';

/** M(x) as Macaulay terms: {c, a, n, tex} meaning c·<x−a>^n/n! with n = 0, 1, 2, 3 */
export function macaulay(U, known, act, L) {
  const t = [];
  for (const u of U) {
    const v = known.get(u.id);
    if (!v || u.x > L * (1 - 1e-6)) {
      continue;
    }
    t.push(
      u.k === 'y'
        ? {
            c: v,
            a: u.x,
            n: 1,
          }
        : {
            c: -v,
            a: u.x,
            n: 0,
          },
    );
  }
  for (const p of act.P) {
    if (p.x < L * (1 - 1e-6)) {
      t.push({
        c: -p.P,
        a: p.x,
        n: 1,
      });
    }
  }
  for (const c of act.M) {
    if (c.x < L * (1 - 1e-6)) {
      t.push({
        c: -c.M,
        a: c.x,
        n: 0,
      });
    }
  }
  for (const q of act.q) {
    const g = (q.w2 - q.w1) / (q.b - q.a);
    t.push({
      c: -q.w1,
      a: q.a,
      n: 2,
    });
    if (Math.abs(g) > 1e-15) {
      t.push({
        c: -g,
        a: q.a,
        n: 3,
      });
    }
    if (q.b < L * (1 - 1e-6)) {
      t.push({
        c: q.w2,
        a: q.b,
        n: 2,
      });
      if (Math.abs(g) > 1e-15) {
        t.push({
          c: g,
          a: q.b,
          n: 3,
        });
      }
    }
  }
  const o = [];
  for (const z of t) {
    const h = o.find((k) => k.n === z.n && Math.abs(k.a - z.a) < 1e-6);
    if (h) {
      h.c += z.c;
    } else {
      o.push({
        ...z,
      });
    }
  }
  const big = {};
  for (const z of t) {
    big[z.n] = Math.max(big[z.n] || 0, Math.abs(z.c));
  }
  return o.filter((z) => Math.abs(z.c) > 1e-9 * big[z.n]).sort((p, q) => p.a - q.a || p.n - q.n);
}

export const FACTORIAL = [1, 1, 2, 6, 24, 120, 720];

export const macaulayValue = (t, x, add = 0) =>
  t.reduce((s, z) => {
    const n = z.n + add;
    if (n < 0) {
      return s;
    }
    const d = x - z.a;
    return d < -1e-9 || (n === 0 && d < 0) ? s : s + (z.c * Math.max(0, d) ** n) / FACTORIAL[n];
  }, 0);

export function macaulayTex(t, add) {
  // coefficients in display units with n! divided out
  let s = '';
  let first = true;
  const lf = unitFactor('len');
  const Mf = unitFactor('moment');
  for (const z of t) {
    const n = z.n + add;
    const c = (z.c * lf ** z.n) / Mf / FACTORIAL[n];
    const br = z.a < 1e-9 ? 'x' : `\\langle x - ${plainNumber(z.a, 'len')}\\rangle`;
    const pw = n === 0 ? (z.a < 1e-9 ? '' : br + '^0') : br + (n > 1 ? `^${n}` : '');
    s += signed(first, c, tx.r(Math.abs(c), 4) + pw);
    first = false;
  }
  return s || '0';
}
