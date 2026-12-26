import { solveLinear } from './helpers';
import { macaulay, macaulayValue } from './macaulay';
import { named, statics, unknowns } from './statics';
import { determinacy } from '../solver/determinacy';
import { prepare } from '../solver/stiffness';
import { tx } from '../tex';
import { unit, unitFactor } from '../units';
import { clone } from '../util';

/** Force method: choose redundants, build flexibility matrix, close the gaps. */
export function forceMethod(m, R, fac, B, known) {
  const n = R.det.degree;
  const off = new Set<string>(R.lifted || []);
  const base = clone(m);
  base.sups = base.sups.filter((s) => !off.has(s.id));
  base.sups.forEach((s) => {
    s.oneWay = false;
  });
  const U = unknowns(m, R);
  const ends = (u) => u.x < 1e-6 * m.L || u.x > m.L * (1 - 1e-6);
  const rel = new Set<string>();
  const X = [];
  const order = [
    ...U.filter((u) => u.k === 'y' && !ends(u)),
    ...U.filter((u) => u.k === 'r').reverse(),
    ...U.filter((u) => u.k === 'y' && ends(u)).reverse(),
  ];
  for (const u of order) {
    if (X.length === n) {
      break;
    }
    rel.add(u.id);
    if (determinacy(base, rel).stable) {
      X.push(u);
    } else {
      rel.delete(u.id);
    }
  }
  if (X.length < n) {
    return null;
  }
  B.push(
    {
      h: 'Release the redundants',
    },
    {
      p: `The beam has ${n} more reaction${n > 1 ? 's' : ''} than equilibrium can find. Remove ${X.map((u) => `$${u.n}$`).join(', ')} to leave a statically determinate primary beam, then put ${n > 1 ? 'them' : 'it'} back with the force that closes the gap at each release.`,
    },
  );
  const uF = unitFactor('force');
  const uM = unitFactor('moment');
  const prep = prepare(base, {
    n: 200,
  });
  const un = (u) => (u.k === 'y' ? uF : uM);
  const P0 = primaryBeam(m, R, base, rel, named(R));
  const Pi = X.map((u) =>
    primaryBeam(m, R, base, rel, {
      P:
        u.k === 'y'
          ? [
              {
                x: u.x,
                P: -uF,
              },
            ]
          : [],
      M:
        u.k === 'r'
          ? [
              {
                x: u.x,
                M: uM,
              },
            ]
          : [],
      q: [],
    }),
  );
  if (!P0 || Pi.some((p) => !p)) {
    return null;
  }
  const heat = thermalCurvature(R, prep);
  const d0 = X.map((u, i) => (virtualWork(prep, P0, Pi[i], heat) + supportWork(P0, Pi[i])) / un(u));
  const F = X.map((u, i) =>
    Pi.map((p) => (virtualWork(prep, p, Pi[i], null) + supportWork(p, Pi[i], true)) / un(u)),
  );
  const K = F.map((r, i) =>
    r.map((v, j) => v + (i === j && X[i].c < Infinity ? (X[i].k === 'y' ? uF : uM) / X[i].c : 0)),
  );
  const tgt = X.map((u) => (u.c < Infinity ? 0 : u.k === 'y' ? -(u.s.dy || 0) : u.s.dr || 0));
  const x = solveLinear(
    K,
    d0.map((v, i) => tgt[i] - v),
  );
  const dk = (u) => (u.k === 'y' ? 'defl' : 'slope');
  B.push({
    p: 'Movement of the primary beam at each release, first under the real loads and then under a unit value of each redundant (up and counter-clockwise positive). $M_0$ is the moment diagram from the loads, $m_i$ the one from unit redundant $i$:',
  });
  B.push({
    e: '\\delta_{i0} = \\int_0^L \\frac{M_0 m_i}{EI}dx',
  });
  B.push({
    e: X.map((u, i) => `\\delta_{${i + 1}0} = ${tx.q(d0[i], dk(u))}`).join(',\\quad '),
  });
  B.push({
    e: `\\delta_{ij} = \\int_0^L \\frac{m_i m_j}{EI}dx \\;\\Rightarrow\\; [\\delta] = \\begin{bmatrix}${F.map((r, i) => r.map((v) => tx.n(v, dk(X[i]))).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`,
  });
  B.push({
    p: `Row units are ${[...new Set<string>(X.map((u) => unit(dk(u))))].join(' and ')} per ${[...new Set<string>(X.map((u) => unit(u.k === 'y' ? 'force' : 'moment')))].join(' or ')}.`,
  });
  const any = X.some((u) => u.c < Infinity);
  const set = tgt.some((v) => v);
  B.push(
    {
      h: 'Close the gaps',
    },
    {
      p:
        'Each release must return to where its support holds it' +
        (set ? ', including the settlement entered' : '') +
        (any ? '. An elastic support moves by its force over its stiffness' : '') +
        '.',
    },
  );
  B.push({
    e: `\\{\\delta_0\\} + [\\delta]\\{X\\} = ${any ? '-\\{X/k\\}' : set ? '\\{\\Delta\\}' : '\\{0\\}'}`,
  });
  B.push({
    e: X.map(
      (u, i) => `${u.n} = ${tx.q(x[i] * (u.k === 'y' ? uF : uM), u.k === 'y' ? 'force' : 'moment')}`,
    ).join(',\\quad '),
    key: 1,
  });
  X.forEach((u, i) => known.set(u.id, x[i] * (u.k === 'y' ? uF : uM)));
  return {
    X,
    U,
    rel,
  };
}

/** Statically determinate beam left after releasing `rel`, solved by equilibrium only. */
export function primaryBeam(m, R, base, rel, act) {
  const U = unknowns(m, R, rel);
  const kn = new Map();
  if (
    !statics(
      m,
      {
        det: determinacy(base, rel),
      },
      act,
      U,
      [],
      kn,
    )
  ) {
    return null;
  }
  const T = macaulay(U, kn, act, m.L);
  return {
    U,
    kn,
    T,
    Tv: T.filter((z) => z.n >= 1),
  };
}

export const thermalCurvature = (R, prep) =>
  prep.els.map((e) =>
    R.act.T.reduce(
      (s, t) => (e.x0 + e.h / 2 > t.a && e.x0 + e.h / 2 < t.b ? s + e.at.mat.alpha * t.dG : s),
      0,
    ),
  );

/** Virtual work: the integral of (M/EI + thermal curvature)·m, plus shear when it is switched on. */
export function virtualWork(prep, a, b, heat, x0 = -1, x1 = Infinity) {
  let s = 0;
  prep.els.forEach((e, i) => {
    const md = e.x0 + e.h / 2;
    if (md < x0 || md > x1) {
      return;
    }
    for (const g of e.gp) {
      const x = e.x0 + g.s;
      s +=
        g.W *
        ((macaulayValue(a.T, x) / g.EI + (heat ? heat[i] / g.h : 0)) * macaulayValue(b.T, x) +
          (g.sh ? g.sh * macaulayValue(a.Tv, x, -1) * macaulayValue(b.Tv, x, -1) : 0));
    }
  });
  return s;
}

/** Support movement: springs give by force over stiffness, rigid supports by the settlement entered. */
export const supportWork = (a, b, unit = false) =>
  b.U.reduce((s, u) => {
    const r = b.kn.get(u.id) || 0;
    const q = a.kn.get(u.id) || 0;
    return (
      s + (u.c < Infinity ? (r * q) / u.c : unit ? 0 : u.k === 'y' ? r * (u.s.dy || 0) : -r * (u.s.dr || 0))
    );
  }, 0);
