import { INF, isPoint, propsAt, spec } from '../model';
import { elementDeflection, elementM, elementV, evalAt } from './results';
import { GAUSS4 } from './stiffness';

/** Independent checks of a finished solution. */
export function proof(R) {
  const m = R.m;
  const act = R.act;
  const P = [];
  let Fy = 0;
  let Mz = 0;
  let sF = 0;
  let sM = 0;
  const L = m.L;
  const put = (f, x) => {
    Fy += f;
    Mz += f * x;
    sF += Math.abs(f);
    sM += Math.abs(f) * Math.max(x, L * 0.05);
  };
  for (const r of R.reac) {
    put(r.Fy, r.x);
    Mz += r.M;
    sM += Math.abs(r.M);
  }
  for (const p of act.P) {
    put(-p.P, p.x);
  }
  for (const c of act.M) {
    Mz += c.M;
    sM += Math.abs(c.M);
  }
  for (const q of act.q) {
    const l = q.b - q.a;
    put((-l * q.w1) / 2, q.a + l / 3);
    put((-l * q.w2) / 2, q.a + (2 * l) / 3);
  }
  let ff = 0;
  for (const e of R.els) {
    if (e.at) {
      const k = m.sups
        .filter((s) => s.type === 'found' && e.x0 + e.h / 2 > s.x && e.x0 + e.h / 2 < s.x2)
        .reduce((a, s) => a + s.kf, 0);
      if (k) {
        put((-k * e.h * (e.v0 + e.v1)) / 2, e.x0 + e.h / 2);
        ff++;
      }
    }
  }
  P.push({
    k: 'force',
    label: 'Vertical forces balance',
    eq: '\\Sigma F_y = 0',
    v: Fy,
    rel: Math.abs(Fy) / Math.max(sF, R.scaleF * 0.2),
    kind: 'force',
    tol: ff ? 2e-3 : 1e-5,
  });
  P.push({
    k: 'moment',
    label: 'Moments balance about the left end',
    eq: '\\Sigma M_0 = 0',
    v: Mz,
    rel: Math.abs(Mz) / Math.max(sM, R.scaleF * L * 0.2),
    kind: 'moment',
    tol: ff ? 2e-3 : 1e-5,
  });
  // energy: ½ΣPδ against ∫M²/2EI (loads only)
  const thermal = act.T.length || m.sups.some((s) => s.dy || s.dr);
  const axl = act.P.some((p) => Math.abs(p.H) > 1e-9 * Math.abs(p.P));
  if (!thermal) {
    let We = 0;
    let U = 0;
    for (const p of act.P) {
      We -= (p.P * evalAt(R, p.x).v) / 2;
    }
    for (const c of act.M) {
      We += (c.M * evalAt(R, c.x, c.x > L / 2 ? -1 : 1).t) / 2;
    }
    for (const e of R.els) {
      const G = e.at.mat.E / (2 * (1 + e.at.mat.nu));
      for (const [g, w] of GAUSS4) {
        const s = (e.h * (1 + g)) / 2;
        const W = (w * e.h) / 2;
        const q = e.at.taper ? propsAt(m, e.x0 + s).p : e.at.p;
        U += (W * elementM(e, s) ** 2) / (2 * e.at.mat.E * q.I);
        if (m.opts.shear) {
          U += (W * elementV(e, s) ** 2) / (2 * G * q.As);
        }
        let ql = 0;
        for (const z of act.q) {
          if (e.x0 + s > z.a && e.x0 + s < z.b) {
            ql += z.w1 + ((z.w2 - z.w1) * (e.x0 + s - z.a)) / (z.b - z.a);
          }
        }
        We -= (W * ql * elementDeflection(e, s)) / 2;
      }
    }
    for (const r of R.reac) {
      const s = m.sups.find((z) => z.id === r.id);
      const c = spec(s);
      if (c.y > 0 && c.y < INF) {
        U += r.Fy ** 2 / (2 * c.y);
      }
      if (c.r > 0 && c.r < INF) {
        U += r.M ** 2 / (2 * c.r);
      }
    }
    if (ff) {
      for (const e of R.els) {
        const k = m.sups
          .filter((s) => s.type === 'found' && e.x0 + e.h / 2 > s.x && e.x0 + e.h / 2 < s.x2)
          .reduce((a, s) => a + s.kf, 0);
        if (k) {
          for (const [g, w] of GAUSS4) {
            U += ((w * e.h) / 4) * k * elementDeflection(e, (e.h * (1 + g)) / 2) ** 2;
          }
        }
      }
    }
    P.push({
      k: 'energy',
      label: 'Work done by loads equals bending energy stored',
      eq: '\\tfrac12\\Sigma P\\delta = \\int \\frac{M^2}{2EI}\\,dx',
      a: We,
      b: U,
      rel:
        Math.max(We, U) > 0 && Math.abs(R.max.v.abs.v) > 1e-7 * L
          ? Math.abs(We - U) / Math.max(Math.abs(We), Math.abs(U))
          : 0,
      tol: 5e-3,
      note: axl ? 'bending part only' : '',
    });
  }
  // geometry: supports sit where they were told to sit
  let gap = 0;
  for (const s of m.sups) {
    if (isPoint(s) && spec(s).y === INF && !(R.lifted || []).includes(s.id)) {
      gap = Math.max(gap, Math.abs(evalAt(R, s.x).v + (s.dy || 0)));
    }
  }
  P.push({
    k: 'support',
    label: 'Beam passes through every rigid support',
    eq: 'v(x_i) = \\Delta_i',
    v: gap,
    rel: gap / Math.max(Math.abs(R.max.v.abs.v), 1e-9),
    kind: 'defl',
    tol: 1e-5,
  });
  for (const p of P) {
    p.ok = p.rel <= p.tol;
  }
  return P;
}
