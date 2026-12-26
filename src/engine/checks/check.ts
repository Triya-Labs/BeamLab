import { axialCap, bendCap, localSlenderness, momentGradientFactor, shearCap, vmAt } from './capacity';
import { sig } from '../format';
import { propsAt, secById } from '../model';
import { secProps } from '../section/properties';
import { elementM, elementV, evalAt } from '../solver/results';
import { spans } from '../spans';
import { tx } from '../tex';
import { unit } from '../units';
import { lerp } from '../util';
import type { BeamModel, Place, Run } from '../types';

export interface CheckRow {
  key: string;
  title: string;
  /** Demand over limit; above 1 fails. */
  ratio: number;
  d: number;
  c: number;
  /** Unit kind of d and c. */
  k: string;
  ref: string;
  ok: boolean;
  x?: number | null;
  combo?: string;
  /** Train position behind this row. */
  place?: Place | null;
  tex: string[];
  [detail: string]: any;
}

/** Checks every run and keeps the worst result of each kind. */
export function check(m: BeamModel, runs: Run[]) {
  const o = m.opts;
  const rows: Record<string, any> = {};
  const L = m.L;
  const cache = new Map();
  const put = (k, r) => {
    if (!rows[k] || r.ratio > rows[k].ratio) {
      rows[k] = r;
    }
  };
  const str = runs.filter((r) => r.combo.kind !== 'service' && r.R.ok);
  const srv = runs.filter((r) => r.combo.kind !== 'strength' && r.R.ok);
  // a combination that cannot be solved has not been shown to be safe
  const unsolved = [...new Set(runs.filter((r) => !r.R.ok).map((r) => r.combo.name))];
  for (const [run, { combo, R, place }] of str.entries()) {
    const sp = spans(m, R.lifted);
    const spanAt = (x) => sp.find((s) => x >= s.a - 1e-6 && x <= s.b + 1e-6) || sp[0];
    const cbs = new Map();
    const info = (x) => {
      const s = spanAt(x);
      let c = cbs.get(s);
      if (!c) {
        const Lb = o.lbMode === 'cont' ? 0 : o.lbMode === 'val' ? Math.min(o.lb || s.b - s.a, L) : s.b - s.a;
        c = {
          Lb,
          Cb: o.cbAuto && o.lbMode === 'span' ? momentGradientFactor(R, s) : 1,
          len: s.b - s.a,
          // an overhang buckles over twice its length
          K: s.kind === 'cant' ? 2 : 1,
          i: sp.indexOf(s),
        };
        cbs.set(s, c);
      }
      return c;
    };
    // `mid` lies inside the element, so a support section is checked against the span on each side
    const one = (x, mid, V, M, N, at) => {
      const p = at.p;
      const mat = at.mat;
      const sc = info(mid);
      const sg = M >= 0 ? 1 : -1;
      const key = [run, at.s.id, at.taper ? x : 0, sc.i, sg].join('|');
      let c = cache.get(key);
      if (!c) {
        c = {
          b: bendCap(o, at.sec, p, mat, sc.Lb, sc.Cb, sg),
          v: shearCap(o, at.sec, p, mat),
        };
        cache.set(key, c);
      }
      const base = {
        x,
        combo: combo.name,
        place,
        sec: at.sec.name || secById(m, at.s.sec).name,
        seg: at.seg,
      };
      put('bend', {
        ...base,
        ratio: Math.abs(M) / c.b.Mc,
        d: M,
        c: c.b.Mc,
        k: 'moment',
        ref: c.b.ref,
        ltb: c.b.ltb,
        tex: [`|M| = ${tx.q(Math.abs(M), 'moment')}`, ...c.b.tex],
        sigma: Math.abs(M) / p.S,
        state: c.b.state,
      });
      put('shear', {
        ...base,
        ratio: Math.abs(V) / c.v.Vc,
        d: V,
        c: c.v.Vc,
        k: 'force',
        ref: c.v.ref,
        tex: [
          `|V| = ${tx.q(Math.abs(V), 'force')},\\quad \\tau_{max} = \\frac{VQ}{Ib} = ${tx.q(Math.abs(V) * p.tk, 'stress')}`,
          ...c.v.tex,
        ],
      });
      const w = vmAt(p, M, V, N);
      const Fa =
        o.method === 'asd'
          ? o.ke * mat.Fy
          : o.method === 'is800'
            ? mat.Fy / 1.1
            : o.method === 'aiscA'
              ? mat.Fy / 1.5
              : 0.9 * mat.Fy;
      put('vm', {
        ...base,
        ratio: w.s / Fa,
        d: w.s,
        c: Fa,
        k: 'stress',
        ref: 'von Mises at the worst fibre',
        tex: [
          `\\sigma = ${tx.q(w.sg, 'stress')},\\quad \\tau = ${tx.q(w.ta, 'stress')}\\quad\\text{at } y = ${tx.q(w.y, 'dim')}\\text{ from the centroid}`,
          `\\sigma_{e} = \\sqrt{\\sigma^2+3\\tau^2} = ${tx.q(w.s, 'stress')} \\;\\text{against}\\; ${tx.q(Fa, 'stress')}`,
        ],
      });
      if (Math.abs(N) > 0) {
        const a = axialCap(o, p, mat, N, sc.K * sc.len, (o.lbMode === 'span' ? sc.K : 1) * sc.Lb);
        const rn = Math.abs(N) / a.Nc;
        const rb = Math.abs(M) / c.b.Mc;
        const aisc = o.method.startsWith('aisc');
        const ratio = aisc ? (rn >= 0.2 ? rn + (8 / 9) * rb : rn / 2 + rb) : rn + rb;
        put('inter', {
          ...base,
          ratio,
          d: ratio,
          c: 1,
          k: 'num',
          ref: aisc ? 'AISC 360-16 H1-1' : 'Linear interaction',
          tex: [
            `N = ${tx.q(N, 'force')}\\;\\text{(${N > 0 ? 'tension' : 'compression'})}`,
            ...a.tex,
            aisc
              ? rn >= 0.2
                ? `\\frac{N}{N_c}+\\frac89\\frac{M}{M_c} = ${tx.r(ratio)}`
                : `\\frac{N}{2N_c}+\\frac{M}{M_c} = ${tx.r(ratio)}`
              : `\\frac{N}{N_c}+\\frac{M}{M_c} = ${tx.r(rn)}+${tx.r(rb)} = ${tx.r(ratio)}`,
          ],
        });
        if (N < 0) {
          const Pe = (Math.PI * Math.PI * mat.E * p.I) / (sc.K * sc.len) ** 2;
          put('euler', {
            ...base,
            ratio: Math.abs(N) / (Pe / (aisc || o.method === 'asd' ? 1.67 : 1.1)),
            d: Math.abs(N),
            c: Pe / (aisc || o.method === 'asd' ? 1.67 : 1.1),
            k: 'force',
            ref: 'Euler load in the plane of bending',
            tex: [`K = ${sc.K}`, `P_E = \\frac{\\pi^2EI}{(KL)^2} = ${tx.q(Pe, 'force')}`],
          });
        }
      }
    };
    for (const e of R.els) {
      const t = e.at.taper;
      const mid = e.x0 + e.h / 2;
      one(e.x0, mid, e.V0, e.M0, e.N, t ? propsAt(m, e.x0, 1) : e.at);
      one(e.x0 + e.h, mid, elementV(e, e.h), elementM(e, e.h), e.N, t ? propsAt(m, e.x0 + e.h) : e.at);
    }
    for (const x of [R.max.M.pos, R.max.M.neg]) {
      if (Number.isFinite(x.v)) {
        for (const s of [-1, 1]) {
          const q = evalAt(R, x.x, s);
          one(x.x, x.x + s * L * 1e-5, q.V, q.M, q.N, q.e.at.taper ? propsAt(m, x.x, s) : q.e.at);
        }
      }
    }
    // concentrated forces on the web
    const f = R.reac
      .filter((r) => r.Fy && !['fixed', 'sleeve', 'guide'].includes(m.sups.find((s) => s.id === r.id).type))
      .map((r) => ({
        x: r.x,
        F: r.Fy,
        what: 'reaction',
      }))
      .concat(
        R.act.P.map((p) => ({
          x: p.x,
          F: p.P,
          what: 'load',
        })),
      );
    for (const c of f) {
      const at = propsAt(m, c.x);
      const s = at.sec;
      const p = at.p;
      const d = s.d;
      if (p.weak || s.src === 'draw' || !['i', 'channel'].includes(s.shape) || !(o.bear > 0)) {
        continue;
      }
      const k = Math.max(d.k || 0, d.tf);
      const e = Math.min(c.x, L - c.x);
      const N = o.bear;
      const F = Math.abs(c.F);
      const Fy = at.mat.Fy;
      const E = at.mat.E;
      const end = e <= d.d;
      const near = e < d.d / 2;
      const lrfd = o.method === 'aiscL' || o.method === 'is800';
      const Ry = Fy * d.tw * ((end ? 2.5 : 5) * k + N);
      const q = (d.tw / d.tf) ** 1.5;
      const rt = Math.sqrt((E * Fy * d.tf) / d.tw);
      const Rc = near
        ? (N / d.d <= 0.2
            ? 0.4 * d.tw ** 2 * (1 + ((3 * N) / d.d) * q)
            : 0.4 * d.tw ** 2 * (1 + ((4 * N) / d.d - 0.2) * q)) * rt
        : 0.8 * d.tw ** 2 * (1 + ((3 * N) / d.d) * q) * rt;
      const cy = lrfd ? Ry : Ry / 1.5;
      const cc = lrfd ? 0.75 * Rc : Rc / 2;
      const b = {
        x: c.x,
        combo: combo.name,
        place,
        sec: s.name || secById(m, at.s.sec).name,
        seg: at.seg,
        k: 'force',
        d: F,
      };
      put('wy', {
        ...b,
        ratio: F / cy,
        c: cy,
        ref: 'AISC 360-16 J10.2',
        tex: [
          `R_n = F_{yw}t_w(${end ? 2.5 : 5}k+l_b) = ${tx.q(Ry, 'force')}\\quad (k=${tx.q(k, 'dim')},\\;l_b=${tx.q(N, 'dim')})`,
          lrfd ? `\\phi R_n = 1.0R_n = ${tx.q(cy, 'force')}` : `R_n/1.5 = ${tx.q(cy, 'force')}`,
        ],
      });
      put('wc', {
        ...b,
        ratio: F / cc,
        c: cc,
        ref: 'AISC 360-16 J10.3',
        tex: [
          `R_n = ${near ? '0.40' : '0.80'}t_w^2\\left[1+\\ldots\\right]\\sqrt{\\frac{EF_{yw}t_f}{t_w}} = ${tx.q(Rc, 'force')}`,
          lrfd ? `\\phi R_n = 0.75R_n = ${tx.q(cc, 'force')}` : `R_n/2 = ${tx.q(cc, 'force')}`,
        ],
      });
    }
  }
  // local slenderness, once per section used
  for (const s of m.segs) {
    for (const id of [s.sec, s.sec2]) {
      if (id) {
        const q = secById(m, id);
        const p = secProps(q);
        const mat = m.mats.find((z) => z.id === s.mat);
        if (!p) {
          continue;
        }
        for (const l of localSlenderness(q, p, mat.E, mat.Fy)) {
          put('lb' + l.part, {
            x: null,
            sec: q.name,
            ratio: l.l / l.lr,
            d: l.l,
            c: l.lr,
            k: 'num',
            ref: 'AISC 360-16 Table B4.1b',
            part: l.part,
            cls: l.l <= l.lp ? 'compact' : l.l <= l.lr ? 'non-compact' : 'slender',
            tex: [
              `${l.sym} = ${tx.r(l.l)},\\quad \\lambda_p = ${tx.r(l.lp)},\\quad \\lambda_r = ${tx.r(l.lr)}`,
            ],
          });
        }
      }
    }
  }
  // deflection per span
  const list: any[] = [];
  const hasFound = m.sups.some((s) => s.type === 'found');
  if (!hasFound) {
    for (const { combo, R, place } of srv) {
      spans(m, R.lifted).forEach((s, i) => {
        if (s.kind === 'free') {
          return;
        }
        const va = evalAt(R, s.a, 1).v;
        const vb = evalAt(R, s.b).v;
        const len = s.b - s.a;
        const rel = (x, v) =>
          s.kind === 'span' ? v - lerp(va, vb, (x - s.a) / len) : v - (s.root === s.a ? va : vb);
        let b = 0;
        let bx = s.a;
        const X = R.s.x;
        for (let j = 0; j < X.length; j++) {
          if (X[j] >= s.a - 1e-6 && X[j] <= s.b + 1e-6) {
            const d = rel(X[j], R.s.v[j]);
            if (Math.abs(d) > Math.abs(b)) {
              b = d;
              bx = X[j];
            }
          }
        }
        for (const e of [R.max.v.pos, R.max.v.neg]) {
          if (e.x > s.a && e.x < s.b) {
            const d = rel(e.x, e.v);
            if (Math.abs(d) > Math.abs(b)) {
              b = d;
              bx = e.x;
            }
          }
        }
        const lim = s.kind === 'cant' ? o.deflC : o.defl;
        const le = s.kind === 'half' ? 2 * len : len;
        const c = le / lim;
        const row = {
          x: bx,
          combo: combo.name,
          place,
          ratio: Math.abs(b) / c,
          d: Math.abs(b),
          c,
          k: 'defl',
          ref: `${s.kind === 'cant' ? 'Overhang' : 'Span'}/${lim}`,
          span: [s.a, s.b],
          over: Math.abs(b) > 1e-9 ? le / Math.abs(b) : Infinity,
          i,
          tex: [
            `\\delta = ${tx.q(Math.abs(b), 'defl')} = \\frac{L}{${Math.abs(b) > 1e-9 ? sig(le / Math.abs(b), 3) : '\\infty'}}`,
            `\\delta_{limit} = \\frac{${tx.n(le, 'len')}\\,\\text{${unit('len')}}}{${lim}} = ${tx.q(c, 'defl')}`,
          ],
        };
        list.push(row);
        put('defl', row);
      });
    }
  }
  const T = {
    bend: ['Bending', 'M'],
    shear: ['Shear', 'V'],
    vm: ['Combined stress', 'σe'],
    inter: ['Axial and bending together', ''],
    euler: ['In-plane buckling', 'N'],
    defl: ['Deflection', 'δ'],
    wy: ['Web yielding under point forces', 'R'],
    wc: ['Web crippling under point forces', 'R'],
    lbFlange: ['Flange slenderness', ''],
    lbWeb: ['Web slenderness', ''],
    lbWall: ['Wall slenderness', ''],
  };
  const out: CheckRow[] = Object.keys(T)
    .filter((k) => rows[k])
    .map((k) => ({
      key: k,
      title: T[k][0] + (k === 'bend' && rows[k].ltb ? ' with lateral buckling' : ''),
      sym: T[k][1],
      ...rows[k],
      ok: rows[k].ratio <= 1 + 1e-9,
    }));
  const util = out.reduce((a, r) => (r.key.startsWith('lb') && r.ratio <= 1 ? a : Math.max(a, r.ratio)), 0);
  const gov = out.find((r) => r.ratio === util);
  return {
    rows: out,
    util,
    gov,
    ok: util <= 1 + 1e-9 && !unsolved.length,
    unsolved,
    spans: spans(m),
    defl: list,
  };
}
