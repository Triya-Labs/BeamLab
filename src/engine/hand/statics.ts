import { plainNumber, signed, solveLinear } from './helpers';
import { isPoint, spec, supName } from '../model';
import { tx } from '../tex';

/** Elementary actions with names. */
export function named(R) {
  const a = R.act;
  let i = 0;
  let j = 0;
  let k = 0;
  const P = a.P.filter((p) => Math.abs(p.P) > 0)
    .sort((x, y) => x.x - y.x)
    .map((p) => ({
      ...p,
      n: `P_{${++i}}`,
    }));
  const M = a.M.map((c) => ({
    ...c,
    n: `M_{${++k}}`,
  }));
  const q = a.q.map((z) => ({
    ...z,
    n: z.self ? 'w_{sw}' : `w_{${++j}}`,
  }));
  return {
    P,
    M,
    q,
  };
}

/** Unknown reactions; known holds force-method results. */
export function unknowns(m, R, rel?: Set<string>) {
  const o = [];
  const off = new Set(R.lifted || []);
  for (const s of m.sups
    .filter(isPoint)
    .slice()
    .sort((a, b) => a.x - b.x)) {
    if (off.has(s.id)) {
      continue;
    }
    const c = spec(s, rel);
    const N = supName(m, s.id);
    if (c.y > 0) {
      o.push({
        k: 'y',
        s,
        x: s.x,
        n: `R_{${N}}`,
        id: s.id + ':y',
        c: c.y,
      });
    }
    if (c.r > 0) {
      o.push({
        k: 'r',
        s,
        x: s.x,
        n: `M_{${N}}`,
        id: s.id + ':r',
        c: c.r,
      });
    }
  }
  return o;
}

/** Builds one moment equation about xc over [a, b], or a force sum when xc is null. */
function equation(U, act, a, b, xc, edge?) {
  const co = U.map((u) => {
    if (u.x < a - 1e-6 || u.x > b + 1e-6) {
      return 0;
    }
    return xc == null ? (u.k === 'y' ? 1 : 0) : u.k === 'r' ? 1 : u.x - xc;
  });
  let c0 = 0;
  const t = [];
  const arm = (x) => plainNumber(Math.abs(x), 'len');
  const add = (v, latex) => {
    if (Math.abs(v) < 1e-9) {
      return;
    }
    c0 += v;
    t.push([v, latex]);
  };
  for (const p of act.P) {
    if (p.x < a - 1e-6 || p.x > b + 1e-6) {
      continue;
    }
    const v = xc == null ? -p.P : -p.P * (p.x - xc);
    add(
      v,
      xc == null
        ? plainNumber(Math.abs(p.P), 'force')
        : `${plainNumber(Math.abs(p.P), 'force')}(${arm(p.x - xc)})`,
    );
  }
  for (const q of act.q) {
    const l = Math.max(a, q.a);
    const r = Math.min(b, q.b);
    if (r <= l + 1e-6) {
      continue;
    }
    const g = (q.w2 - q.w1) / (q.b - q.a);
    const w1 = q.w1 + g * (l - q.a);
    const w2 = q.w1 + g * (r - q.a);
    const len = r - l;
    if (Math.abs(w1 - w2) < 1e-9 * Math.max(Math.abs(w1), Math.abs(w2))) {
      const W = w1 * len;
      const x = (l + r) / 2;
      add(
        xc == null ? -W : -W * (x - xc),
        `${plainNumber(Math.abs(w1), 'dist')}(${plainNumber(len, 'len')})` +
          (xc == null ? '' : `(${arm(x - xc)})`),
      );
    } else {
      for (const [w, x] of [
        [w1, l + len / 3],
        [w2, l + (2 * len) / 3],
      ]) {
        const W = (w * len) / 2;
        add(
          xc == null ? -W : -W * (x - xc),
          `\\tfrac12(${plainNumber(Math.abs(w), 'dist')})(${plainNumber(len, 'len')})` +
            (xc == null ? '' : `(${arm(x - xc)})`),
        );
      }
    }
  }
  // a couple exactly on a hinge acts on the side nearer mid-span, as in the solver
  if (xc != null) {
    for (const c of act.M) {
      if (
        c.x >= a - 1e-6 &&
        c.x <= b + 1e-6 &&
        !(edge && Math.abs(c.x - xc) < 1e-6 && (c.x > edge / 2 ? b !== xc : b === xc))
      ) {
        add(c.M, plainNumber(Math.abs(c.M), 'moment'));
      }
    }
  }
  return {
    co,
    c0,
    t,
    xc,
  };
}

function eqTex(U, e, known) {
  let s = '';
  let first = true;
  U.forEach((u, i) => {
    const c = e.co[i];
    if (Math.abs(c) < 1e-9) {
      return;
    }
    const val = known.has(u.id)
      ? plainNumber(Math.abs(known.get(u.id)), u.k === 'y' ? 'force' : 'moment')
      : u.n;
    const neg = known.has(u.id) && known.get(u.id) < 0 ? -1 : 1;
    s += signed(
      first,
      c * neg,
      e.xc == null || u.k === 'r' ? val : `${val}(${plainNumber(Math.abs(c), 'len')})`,
    );
    first = false;
  });
  for (const [v, l] of e.t) {
    s += signed(first, v, l);
    first = false;
  }
  return (s || '0') + ' = 0';
}

/** Solves reactions by picking, again and again, an equation with a single unknown left. */
export function statics(m, R, act, U, B, known) {
  const L = m.L;
  const hs = R.det.hinges;
  const E = [];
  for (const h of hs) {
    E.push({
      ...equation(U, act, 0, h, h, L),
      txt: `Moments about the hinge at $x = ${tx.q(h, 'len')}$ for the part on its left. A hinge carries no moment.`,
      sym: '\\Sigma M_{\\text{hinge}}^{\\text{left}} = 0',
    });
    E.push({
      ...equation(U, act, h, L, h, L),
      txt: `Moments about the hinge at $x = ${tx.q(h, 'len')}$ for the part on its right. A hinge carries no moment.`,
      sym: '\\Sigma M_{\\text{hinge}}^{\\text{right}} = 0',
    });
  }
  // a support exactly at a hinge has zero arm in both, which is correct
  const sx = [...new Set(U.filter((u) => u.k === 'y').map((u) => u.x))];
  const all = sx.length ? sx : [0];
  for (const x of all) {
    const u = U.find((q) => q.x === x);
    E.push({
      ...equation(U, act, 0, L, x),
      txt: `Moments of the whole beam about support ${u ? supName(m, u.s.id) : 'A'}, counter-clockwise positive.`,
      sym: `\\Sigma M_{${u ? supName(m, u.s.id) : 'A'}} = 0`,
    });
  }
  E.push({
    ...equation(U, act, 0, L, null),
    txt: 'Vertical forces on the whole beam, upward positive.',
    sym: '\\Sigma F_y = 0',
  });
  let left = U.filter((u) => !known.has(u.id));
  let guard = 0;
  while (left.length && guard++ < 20) {
    let hit = null; // of all equations with one unknown left, take the shortest
    for (const e of E) {
      const un = left.filter((u) => Math.abs(e.co[U.indexOf(u)]) > 1e-6 * (e.xc == null ? 1 : L));
      const len = e.t.length + e.co.filter((c) => Math.abs(c) > 1e-6).length;
      if (un.length === 1 && (!hit || len < hit.len)) {
        hit = {
          e,
          u: un[0],
          len,
        };
      }
    }
    if (hit) {
      const { e, u } = hit;
      const i = U.indexOf(u);
      let rhs = -e.c0;
      U.forEach((q, j) => {
        if (j !== i && known.has(q.id)) {
          rhs -= e.co[j] * known.get(q.id);
        }
      });
      const v = rhs / e.co[i];
      B.push(
        {
          p: e.txt,
        },
        {
          e: `${e.sym}:\\quad ${eqTex(U, e, known)}`,
        },
        {
          e: `${u.n} = ${tx.q(v, u.k === 'y' ? 'force' : 'moment')}`,
          key: 1,
        },
      );
      known.set(u.id, v);
      left = left.filter((q) => q !== u);
    } else {
      // simultaneous set
      const n = left.length;
      const pick = [];
      const M = [];
      for (const e of E) {
        const row = left.map((u) => e.co[U.indexOf(u)] / (e.xc == null ? 1 : L));
        let r = row.slice();
        for (const q of M) {
          const f = r[q.p] / q.r[q.p];
          r = r.map((z, i) => z - f * q.r[i]);
        }
        const p = r.findIndex((z) => Math.abs(z) > 1e-7);
        if (p >= 0) {
          M.push({
            r,
            p,
          });
          pick.push(e);
          if (pick.length === n) {
            break;
          }
        }
      }
      if (pick.length < n) {
        return false;
      }
      B.push({
        p: 'No single equation isolates one unknown, so solve these together:',
      });
      const A = [];
      const b = [];
      for (const e of pick) {
        B.push({
          e: `${e.sym}:\\quad ${eqTex(U, e, known)}`,
        });
        let c = -e.c0;
        U.forEach((q, j) => {
          if (known.has(q.id)) {
            c -= e.co[j] * known.get(q.id);
          }
        });
        A.push(left.map((u) => e.co[U.indexOf(u)]));
        b.push(c);
      }
      const x = solveLinear(A, b);
      B.push({
        e: left.map((u, i) => `${u.n} = ${tx.q(x[i], u.k === 'y' ? 'force' : 'moment')}`).join(',\\quad '),
        key: 1,
      });
      left.forEach((u, i) => known.set(u.id, x[i]));
      left = [];
    }
  }
  return true;
}
