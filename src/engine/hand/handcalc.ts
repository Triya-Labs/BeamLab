import { fmt, num } from '../format';
import { forceMethod, primaryBeam, supportWork, thermalCurvature, virtualWork } from './force-method';
import { plainNumber, rank, signed, solveLinear } from './helpers';
import { FACTORIAL, macaulay, macaulayTex, macaulayValue } from './macaulay';
import { secHand } from './section-blocks';
import { named, statics, unknowns } from './statics';
import { isPoint, propsAt, secById, supName } from '../model';
import { evalAt } from '../solver/results';
import { prepare } from '../solver/stiffness';
import { tx } from '../tex';
import { unit, unitFactor } from '../units';
import { clone } from '../util';

/** Full worked solution for one combination. */
export function handcalc(m, R, fac, ck) {
  m = R.m; // the positions the solver used
  const B = [];
  const act = named(R);
  const known = new Map();
  const det = R.det;
  const L = m.L;
  const EI0 = (() => {
    const a = propsAt(m, 0, 1);
    return a.p.I * a.mat.E;
  })();
  const names = m.sups
    .filter(isPoint)
    .slice()
    .sort((a, b) => a.x - b.x);
  // 1. determinacy
  B.push({
    h: 'Can equilibrium solve it?',
  });
  if (det.elastic) {
    const f = m.sups.find((s) => s.type === 'found' && s.kf > 0);
    const be = (f.kf / (4 * EI0)) ** 0.25;
    const bl = be * (f.x2 - f.x);
    B.push(
      {
        p: 'An elastic foundation pushes back at every point, so there are infinitely many unknown reactions. The governing equation is the beam on elastic foundation:',
      },
      {
        e: `EI\\frac{d^4v}{dx^4} + k\\,v = -w(x)`,
      },
      {
        e: `\\beta = \\left(\\frac{k}{4EI}\\right)^{1/4} = ${tx.r(be * unitFactor('len'))}\\,\\text{${unit('len')}}^{-1},\\qquad \\beta L = ${tx.r(bl)}`,
      },
      {
        p:
          bl < Math.PI / 4
            ? 'With $\\beta L < \\pi/4$ the beam is short: it moves almost as a rigid body.'
            : bl > Math.PI
              ? 'With $\\beta L > \\pi$ the beam is long: a load at one end is hardly felt at the other.'
              : 'With $\\beta L$ between $\\pi/4$ and $\\pi$ the beam is of intermediate length: both ends interact.',
      },
      {
        p: 'Beam Lab solves this numerically with consistent foundation stiffness. The equilibrium and energy checks below confirm the result.',
      },
    );
    return {
      blocks: B,
      method: 'foundation',
    };
  }
  const r = det.reactions;
  const h = det.hinges.length;
  const n = det.degree;
  B.push(
    {
      p: `Unknown reactions (vertical forces and moments): $r = ${r}$. Equations: $\\Sigma F_y$, $\\Sigma M$${h ? (h > 1 ? `, plus one at each of the ${h} internal hinges` : ', plus one at the internal hinge') : ''}.`,
    },
    {
      e: `n = r - (2 + h) = ${r} - (2 + ${h}) = ${n}`,
    },
    {
      p:
        n === 0
          ? 'The beam is statically determinate. Equilibrium alone gives every reaction, whatever the section.'
          : `The beam is statically indeterminate to degree ${n}. Stiffness decides how the load is shared, so compatibility equations are needed.`,
    },
  );
  if ((R.lifted || []).length) {
    B.push({
      p: `Support ${R.lifted.map((i) => supName(m, i)).join(', ')} has lifted off and is left out.`,
    });
  }
  // loads used
  if (act.q.length || act.P.length || act.M.length) {
    const rows = [];
    for (const p of act.P) {
      rows.push([p.n, `${fmt(p.P, 'force')} at x = ${fmt(p.x, 'len')}`, fmt(p.P, 'force'), fmt(p.x, 'len')]);
    }
    for (const q of act.q) {
      const W = ((q.w1 + q.w2) / 2) * (q.b - q.a);
      const xb =
        Math.abs(q.w1 + q.w2) < 1e-12
          ? (q.a + q.b) / 2
          : q.a + ((q.b - q.a) * (q.w1 + 2 * q.w2)) / (3 * (q.w1 + q.w2));
      rows.push([
        q.n,
        Math.abs(q.w1 - q.w2) < 1e-9 * Math.max(Math.abs(q.w1), Math.abs(q.w2), 1e-9)
          ? `${fmt(q.w1, 'dist')} from ${num(q.a, 'len')} to ${fmt(q.b, 'len')}`
          : `${num(q.w1, 'dist')} to ${fmt(q.w2, 'dist')}, x = ${num(q.a, 'len')} to ${fmt(q.b, 'len')}`,
        fmt(W, 'force'),
        fmt(xb, 'len'),
      ]);
    }
    for (const c of act.M) {
      rows.push([
        c.n,
        `${fmt(Math.abs(c.M), 'moment')} ${c.M > 0 ? 'counter-clockwise' : 'clockwise'}`,
        '',
        fmt(c.x, 'len'),
      ]);
    }
    if (rows.length <= 16) {
      B.push(
        {
          h: 'Loads and their resultants',
        },
        {
          t: {
            head: ['Load', 'As applied', 'Resultant (down)', 'Acts at x'],
            rows,
            math0: true,
          },
        },
      );
    }
  }
  let U = unknowns(m, R);
  let ok = true;
  let rel = new Set<string>();
  if (n > 0) {
    const f = forceMethod(m, R, fac, B, known);
    if (!f) {
      B.push({
        p: 'This arrangement could not be reduced to a primary beam automatically. See the stiffness results.',
      });
      return {
        blocks: B,
        method: 'none',
      };
    }
    rel = f.rel;
  }
  B.push({
    h: n > 0 ? 'Remaining reactions from equilibrium' : 'Reactions from equilibrium',
  });
  ok = statics(m, R, act, U, B, known);
  if (!ok) {
    B.push({
      p: 'The equilibrium equations are not independent for this layout.',
    });
    return {
      blocks: B,
      method: 'none',
    };
  }
  // shear and moment expression
  const T = macaulay(U, known, act, L);
  B.push(
    {
      h: 'Shear force and bending moment',
    },
    {
      p: 'Cut the beam at $x$ and keep the left part. A bracket $\\langle x-a\\rangle$ counts only when $x > a$.',
    },
  );
  B.push({
    e: `V(x) = ${(() => {
      let s = '';
      let first = true;
      const lf = unitFactor('len');
      const Vf = unitFactor('force');
      for (const z of T) {
        if (z.n < 1) {
          continue;
        }
        const k = z.n - 1;
        const c = (z.c * lf ** k) / Vf / FACTORIAL[k];
        const br = z.a < 1e-9 ? 'x' : `\\langle x - ${plainNumber(z.a, 'len')}\\rangle`;
        s += signed(
          first,
          c,
          tx.r(Math.abs(c), 4) + (k ? br + (k > 1 ? `^${k}` : '') : z.a < 1e-9 ? '' : br + '^0'),
        );
        first = false;
      }
      return s || '0';
    })()}\\quad\\text{${unit('force')}}`,
  });
  B.push({
    e: `M(x) = ${macaulayTex(T, 0)}\\quad\\text{${unit('moment')}}`,
  });
  const keys = [
    ...new Set(
      [
        0,
        ...names.map((s) => s.x),
        ...act.P.map((p) => p.x),
        ...act.M.map((c) => c.x),
        ...act.q.flatMap((q) => (q.self ? [] : [q.a, q.b])),
        ...det.hinges,
        L,
      ].map((x) => +x.toFixed(6)),
    ),
  ].sort((a, b) => a - b);
  const rowK = keys.map((x) => {
    const a = evalAt(R, x, -1);
    const b = evalAt(R, x, 1);
    const z = (v, k) => (Math.abs(v) < 1e-7 * R.scaleF * (k === 'moment' ? L : 1) ? 0 : v);
    const j = (p0, q0, k, p = z(p0, k), q = z(q0, k)) =>
      Math.abs(p - q) > 1e-6 * R.scaleF * (k === 'moment' ? L : 1) && x > 0 && x < L
        ? `${num(p, k)} / ${num(q, k)}`
        : num(x <= 0 ? q : p, k);
    return [num(x, 'len'), j(a.V, b.V, 'force'), j(a.M, b.M, 'moment')];
  });
  if (rowK.length <= 26) {
    B.push({
      t: {
        head: [`x, ${unit('len')}`, `V left / right, ${unit('force')}`, `M left / right, ${unit('moment')}`],
        rows: rowK,
      },
    });
  }
  const mx = R.max.M.abs;
  const Mh = [macaulayValue(T, Math.min(mx.x, L) - 1e-6), macaulayValue(T, Math.min(mx.x, L - 1e-9))].reduce(
    (a, b) => (Math.abs(b - mx.v) < Math.abs(a - mx.v) ? b : a),
  ); // both sides of a jump
  const vz = evalAt(R, mx.x, -1).V * evalAt(R, mx.x, 1).V;
  B.push(
    {
      p:
        (vz <= 1e-6 * R.scaleF ** 2 && mx.x > 0 && mx.x < L
          ? 'The largest moment is where the shear passes through zero, at'
          : 'The largest moment is at') + ` $x = ${tx.q(mx.x, 'len')}$:`,
    },
    {
      e: `M_{max} = ${tx.q(mx.v, 'moment')}`,
      key: 1,
    },
  );
  // stresses
  const at = propsAt(m, mx.x);
  B.push(
    ...secHand(
      at.taper || !at.sec.name
        ? {
            ...at.sec,
            name: `${secById(m, at.s.sec).name} at x = ${fmt(mx.x, 'len')}`,
          }
        : at.sec,
    ),
  );
  const vx = R.max.V.abs;
  const av = propsAt(m, vx.x);
  const g = av.p.geo;
  B.push(
    {
      h: 'Stresses',
    },
    {
      e: `\\sigma = \\frac{M}{S} = \\frac{${tx.q(Math.abs(mx.v), 'moment')}}{${tx.q(at.p.S, 'S')}} = ${tx.q(Math.abs(mx.v) / at.p.S, 'stress')}\\;\\text{(${at.p.Sb <= at.p.St ? 'bottom' : 'top'} fibre, ${at.p.Sb <= at.p.St === mx.v > 0 ? 'tension' : 'compression'})}`,
      key: 1,
    },
  );
  B.push({
    e: `\\tau_{max} = \\frac{V}{I}\\left(\\frac{Q}{b}\\right)_{max} = \\frac{${tx.q(Math.abs(vx.v), 'force')}}{${tx.q(g.I, 'I')}}\\times ${tx.q(g.qb, 'area')} = ${tx.q(Math.abs(vx.v) * av.p.tk, 'stress')}`,
  });
  // deflection
  B.push({
    h: 'Deflection',
  });
  const v = R.max.v.abs;
  const uniform = m.segs.every(
    (s) =>
      !propsAt(m, s.to, -1).taper &&
      Math.abs((propsAt(m, s.to, -1).p.I * propsAt(m, s.to, -1).mat.E) / EI0 - 1) < 1e-9,
  );
  const heat = R.act.T.some((t) => t.dG);
  let hv = null;
  if (uniform && !heat && L > 0) {
    const p0 = propsAt(m, 0, 1);
    const sh = m.opts.shear ? EI0 / ((p0.mat.E / (2 * (1 + p0.mat.nu))) * p0.p.As) : 0;
    const Tv = T.filter((z) => z.n >= 1);
    const I2 = (x) => macaulayValue(T, x, 2) - (sh ? sh * macaulayValue(Tv, x, 0) : 0);
    const hs = det.hinges;
    const nC = 2 + hs.length;
    const rows = [];
    const rhs = [];
    const bc = [];
    for (const u of [...U.filter((q) => q.c === Infinity), ...U.filter((q) => q.c < Infinity)]) {
      if (rows.length === nC) {
        break;
      }
      const V = known.get(u.id);
      const row =
        u.k === 'y'
          ? [u.x / L, 1, ...hs.map((q) => Math.max(0, u.x - q) / L)]
          : [1, 0, ...hs.map((q) => (u.x > q ? 1 : 0))];
      const f =
        u.k === 'y'
          ? (u.c < Infinity ? -V / u.c : -(u.s.dy || 0)) * EI0 - I2(u.x)
          : ((u.c < Infinity ? -V / u.c : u.s.dr || 0) * EI0 - macaulayValue(T, u.x, 1)) * L;
      const A = [...rows, row];
      if (rank(A) === A.length) {
        rows.push(row);
        rhs.push(f);
        bc.push(u);
      }
    }
    if (rows.length === nC) {
      const c = solveLinear(rows, rhs);
      const C1 = c[0] / L;
      const C2 = c[1];
      const ph = c.slice(2).map((z) => z / L);
      const lf = unitFactor('len');
      const Mf = unitFactor('moment');
      B.push({
        p:
          "The curvature equation $EI\\,v'' = M(x)$ is integrated twice." +
          (hs.length ? ' Each hinge adds an unknown kink $\\varphi_i$.' : ''),
      });
      const kink = (p) =>
        ph
          .map(
            (z, i) => ` + \\varphi_{${i + 1}}\\langle x-${plainNumber(hs[i], 'len')}\\rangle${p ? '' : '^0'}`,
          )
          .join('');
      if (sh) {
        B.push({
          p: `Shear deformation adds $-\\frac{EI}{GA_s}\\int V\\,dx$ to the deflection, with $GA_s = ${tx.q(EI0 / sh, 'force')}$. It is included in the constants and the result below.`,
        });
      }
      B.push(
        {
          e: `EI\\,v' = ${macaulayTex(T, 1)} + C_1${kink(0)}`,
        },
        {
          e: `EI\\,v = ${macaulayTex(T, 2)} + C_1x + C_2${kink(1)}`,
        },
      );
      B.push(
        {
          p:
            'Conditions at the supports: ' +
            bc
              .map((u) =>
                u.k === 'y'
                  ? `$v(${plainNumber(u.x, 'len')}) = ${u.c < Infinity ? `-${u.n}/k` : u.s.dy ? tx.q(-u.s.dy, 'defl') : 0}$`
                  : `$v'(${plainNumber(u.x, 'len')}) = ${u.c < Infinity ? `-${u.n}/k_\\theta` : u.s.dr ? tx.r(u.s.dr) : 0}$`,
              )
              .join(', ') +
            '. They give',
        },
        {
          e:
            `C_1 = ${tx.r(C1 / Mf / lf)}\\,\\text{${unit('ei')}}`.replace('²', '').replace('}', '}') +
            `^2,\\qquad C_2 = ${tx.r(C2 / Mf / lf ** 2)}\\,\\text{${unit('ei').replace('²', '')}}^3` +
            (ph.length
              ? ',\\qquad ' + ph.map((z, i) => `\\varphi_{${i + 1}} = ${tx.r(z / Mf / lf)}`).join(',\\;')
              : ''),
        },
      );
      const vf = (x) =>
        (I2(x) + C1 * x + C2 + ph.reduce((s, z, i) => s + z * Math.max(0, x - hs[i]), 0)) / EI0;
      hv = vf(v.x);
      B.push(
        {
          p: `The slope is zero, or the beam ends, at $x = ${tx.q(v.x, 'len')}$. With $EI = ${tx.q(EI0, 'ei')}$:`,
        },
        {
          e: `\\delta_{max} = ${tx.q(hv, 'defl')}`,
          key: 1,
        },
      );
    }
  }
  if (hv == null) {
    const rows = [];
    let tot = 0;
    let x0 = 0;
    const mb = clone(m);
    const off = new Set(R.lifted || []);
    mb.sups = mb.sups.filter((s) => !off.has(s.id));
    const prep = prepare(mb, {
      n: 240,
      extra: [v.x],
    });
    const unit__ = primaryBeam(m, R, mb, rel, {
      P: [
        {
          x: v.x,
          P: 1,
        },
      ],
      M: [],
      q: [],
    });
    const real = {
      T,
      Tv: T.filter((z) => z.n >= 1),
      kn: known,
    };
    const ht = thermalCurvature(R, prep);
    if (unit__) {
      for (const s of m.segs) {
        const a = virtualWork(prep, real, unit__, ht, x0, s.to);
        tot += a;
        rows.push([
          `${num(x0, 'len')} to ${num(s.to, 'len')}`,
          secById(m, s.sec).name + (s.sec2 && s.sec2 !== s.sec ? ' to ' + secById(m, s.sec2).name : ''),
          num(a, 'defl'),
        ]);
        x0 = s.to;
      }
      const sup = supportWork(real, unit__);
      B.push(
        {
          p: `Stiffness ${heat ? 'or temperature curvature ' : ''}varies along the beam, so the unit load method is used. Put a unit force at $x = ${tx.q(v.x, 'len')}$ ${n > 0 ? 'on the primary beam ' : ''}and call its moment diagram $m(x)$:`,
        },
        {
          e:
            `\\delta = \\int_0^L \\frac{M\\,m}{EI}\\,dx` +
            (m.opts.shear ? ' + \\int_0^L \\frac{V\\,\\bar v}{GA_s}\\,dx' : '') +
            (heat ? ' + \\int_0^L \\frac{\\alpha\\Delta T_g}{h}m\\,dx' : ''),
        },
        {
          t: {
            head: [`x range, ${unit('len')}`, 'Section', `Contribution, ${unit('defl')}`],
            rows,
          },
        },
      );
      hv = -(tot + sup);
      if (Math.abs(sup) > 1e-9) {
        B.push({
          p: `Support movement adds $${tx.q(sup, 'defl')}$.`,
        });
      }
      B.push({
        e: `\\delta_{max} = ${tx.q(hv, 'defl')}`,
        key: 1,
      });
    }
  }
  // agreement with the stiffness solver
  const cmp = [];
  let ref = R.scaleF * 0.01;
  let refM = R.scaleF * L * 0.01;
  for (const c of act.M) {
    ref = Math.max(ref, Math.abs(c.M) / L);
  }
  for (const p of act.P) {
    ref = Math.max(ref, Math.abs(p.P));
  }
  for (const e of [R.max.M.pos, R.max.M.neg]) {
    refM = Math.max(refM, Math.abs(e.v), ref * L * 1e-3);
  }
  for (const q of R.reac) {
    ref = Math.max(ref, Math.abs(q.Fy));
  }
  for (const u of U) {
    const q = R.reac.find((z) => z.id === u.s.id);
    const s = u.k === 'y' ? q.Fy : q.M;
    refM = Math.max(refM, Math.abs(q.M));
    cmp.push([
      u.n,
      fmt(
        Math.abs(known.get(u.id)) < 1e-7 * (u.k === 'y' ? ref : refM) ? 0 : known.get(u.id),
        u.k === 'y' ? 'force' : 'moment',
        5,
      ),
      fmt(s, u.k === 'y' ? 'force' : 'moment', 5),
      Math.abs(known.get(u.id) - s) / (u.k === 'y' ? ref : refM),
    ]);
  }
  cmp.push(['M_{max}', fmt(Mh, 'moment', 5), fmt(mx.v, 'moment', 5), Math.abs(Mh - mx.v) / refM]);
  if (hv != null) {
    cmp.push([
      '\\delta_{max}',
      fmt(hv, 'defl', 5),
      fmt(v.v, 'defl', 5),
      Math.abs(hv - v.v) / Math.max(Math.abs(v.v), L * 1e-7),
    ]);
  }
  return {
    blocks: B,
    method: n > 0 ? 'force' : 'statics',
    cmp,
    known,
    Mh,
    hv,
  };
}
