/* Strength, stability and serviceability checks, plus plain-language warnings.
   Each check keeps the numbers it used (tex) so the interface and the report can show the working. */

import { sig } from '../format';
import { evalAt } from '../solver/results';
import { tx } from '../tex';
import { clamp, lerp } from '../util';

export const METHODS = {
  asd: {
    label: 'Allowable stress',
    note: 'Permissible stresses you can edit. Lateral buckling to IS 800:1984 cl. 6.2.3',
  },
  aiscA: {
    label: 'AISC 360-16 ASD',
    note: 'Nominal strength divided by Ω. Use service-level combinations',
  },
  aiscL: {
    label: 'AISC 360-16 LRFD',
    note: 'Nominal strength times φ. Use factored combinations',
  },
  is800: {
    label: 'IS 800:2007 limit state',
    note: 'Design strength with γm0 = 1.10. Use factored combinations',
  },
};

export function momentGradientFactor(R, s) {
  // AISC F1-1 over the span
  if (s.kind !== 'span') {
    return 1;
  }
  const M = (t) => Math.abs(evalAt(R, lerp(s.a, s.b, t)).M);
  let mx = 0;
  for (let i = 0; i <= 40; i++) {
    mx = Math.max(mx, M(i / 40));
  }
  return mx > 0 ? Math.min(3, (12.5 * mx) / (2.5 * mx + 3 * M(0.25) + 4 * M(0.5) + 3 * M(0.75))) : 1;
}

export const canBuckleLaterally = (sec, p) =>
  !p.weak && ['i', 'channel', 'rect'].includes(sec.shape) && sec.src !== 'draw' && p.J > 0;

function criticalMoment(p, E, G, Lb, Cb) {
  return (
    ((Cb * Math.PI) / Lb) * Math.sqrt(E * p.Iy * G * p.J + ((Math.PI * E) / Lb) ** 2 * p.Iy * (p.Cw || 0))
  );
}

/** Width-to-thickness data (AISC 360-16 Table B4.1b). */
export function localSlenderness(sec, p, E, Fy) {
  const d = sec.d || {};
  const q = Math.sqrt(E / Fy);
  const o = [];
  if (sec.src === 'draw' || p.weak) {
    return o;
  }
  if (sec.shape === 'i' || sec.shape === 'channel') {
    const b = sec.shape === 'i' ? d.bf / 2 : d.bf;
    const h = d.d - 2 * Math.max(d.k || 0, d.tf);
    o.push(
      {
        part: 'Flange',
        sym: sec.shape === 'i' ? 'b_f/2t_f' : 'b_f/t_f',
        l: b / d.tf,
        lp: 0.38 * q,
        lr: q,
      },
      {
        part: 'Web',
        sym: 'h/t_w',
        l: h / d.tw,
        lp: 3.76 * q,
        lr: 5.7 * q,
      },
    );
  } else if (sec.shape === 'rhs' || sec.shape === 'box') {
    const tw = d.tw || d.t;
    const tf = d.tf || d.t;
    const b = d.b - (sec.shape === 'rhs' ? 3 * d.t : 2 * tw);
    const h = d.h - (sec.shape === 'rhs' ? 3 * d.t : 2 * tf);
    o.push(
      {
        part: 'Flange',
        sym: 'b/t',
        l: b / tf,
        lp: 1.12 * q,
        lr: 1.4 * q,
      },
      {
        part: 'Web',
        sym: 'h/t',
        l: h / tw,
        lp: 2.42 * q,
        lr: 5.7 * q,
      },
    );
  } else if (sec.shape === 'pipe' || sec.shape === 'shell') {
    const t = d.t - (d.ca || 0);
    const D = sec.shape === 'pipe' ? d.od : d.id + 2 * d.t;
    o.push({
      part: 'Wall',
      sym: 'D/t',
      l: D / t,
      lp: (0.07 * E) / Fy,
      lr: (0.31 * E) / Fy,
    });
  }
  return o;
}

/** Bending capacity as a moment. sg = sign of M (sagging +). */
export function bendCap(o, sec, p, mat, Lb, Cb, sg) {
  const { E, Fy } = mat;
  const G = E / (2 * (1 + mat.nu));
  const Sc = sg > 0 ? p.St : p.Sb;
  const St = sg > 0 ? p.Sb : p.St;
  const tex = [];
  const lt = canBuckleLaterally(sec, p) && Lb > 0;
  const d = sec.d || {};
  const m = o.method;
  if (m === 'asd') {
    const Fbt = o.kb * Fy;
    let Fbc = Fbt;
    let ref = `${sig(o.kb)} Fy`;
    tex.push(`F_{bt} = ${o.kb}F_y = ${o.kb}\\times ${tx.n(Fy, 'stress')} = ${tx.q(Fbt, 'stress')}`);
    if (lt) {
      const Mc = criticalMoment(p, E, G, Lb, Cb);
      const f = Mc / Sc;
      Fbc = (o.kb * f * Fy) / (f ** 1.4 + Fy ** 1.4) ** (1 / 1.4);
      ref = 'IS 800:1984 cl. 6.2.3';
      tex.push(
        `M_{cr} = C_b\\frac{\\pi}{L_b}\\sqrt{E I_y G J + \\left(\\frac{\\pi E}{L_b}\\right)^2 I_y C_w} = ${tx.q(Mc, 'moment')}\\quad (L_b = ${tx.q(Lb, 'len')},\\; C_b = ${tx.r(Cb)})`,
        `f_{cb} = \\frac{M_{cr}}{S_c} = ${tx.q(f, 'stress')}`,
        `F_{bc} = ${o.kb}\\frac{f_{cb}F_y}{\\left(f_{cb}^{1.4}+F_y^{1.4}\\right)^{1/1.4}} = ${tx.q(Fbc, 'stress')}`,
      );
    }
    const Mc = Math.min(Fbt * St, Fbc * Sc);
    tex.push(`M_{allow} = \\min(F_{bt}S_t,\\; F_{bc}S_c) = ${tx.q(Mc, 'moment')}`);
    return {
      Mc,
      tex,
      ref,
      ltb: lt && Fbc < 0.97 * Fbt,
      F: Fbc * Sc < Fbt * St ? Fbc : Fbt,
    };
  }
  const loc = localSlenderness(sec, p, E, Fy);
  const My = Fy * p.S;
  const Mp = Fy * Math.min(p.Z, 1.6 * p.S);
  let Mn;
  let ref;
  let state = 'Yielding';
  const kf = m === 'aiscA' ? 1 / 1.67 : 0.9;
  if (m === 'is800') {
    const g0 = 1.1;
    const ep = Math.sqrt(250 / Fy);
    let cls = 3;
    const rolled = sec.src === 'cat';
    if (!p.weak && (sec.shape === 'i' || sec.shape === 'channel') && sec.src !== 'draw') {
      // Table 2: outstand limits for rolled and for welded flanges
      const [b1, b2, b3] = rolled ? [9.4, 10.5, 15.7] : [8.4, 9.4, 13.6];
      const b = sec.shape === 'i' ? d.bf / 2 / d.tf : d.bf / d.tf;
      const w = (d.d - 2 * Math.max(d.k || 0, d.tf)) / d.tw;
      cls =
        b <= b1 * ep && w <= 84 * ep
          ? 1
          : b <= b2 * ep && w <= 105 * ep
            ? 2
            : b <= b3 * ep && w <= 126 * ep
              ? 3
              : 4;
    } else if ((sec.shape === 'pipe' || sec.shape === 'shell') && loc[0]) {
      const l = loc[0].l;
      cls = l <= 42 * ep * ep ? 1 : l <= 52 * ep * ep ? 2 : l <= 146 * ep * ep ? 3 : 4;
    } else if (sec.shape === 'rhs' && !p.weak) {
      const l = loc[0].l;
      cls = l <= 29.3 * ep ? 1 : l <= 33.5 * ep ? 2 : l <= 42 * ep ? 3 : 4;
    } else if (sec.shape === 'rect' || sec.shape === 'round') {
      cls = 1;
    }
    const bb = cls <= 2 ? 1 : p.S / p.Z;
    const name = ['', 'plastic', 'compact', 'semi-compact', 'slender'][cls];
    let chi = 1;
    tex.push(`\\text{Section class: ${name}},\\quad \\beta_b = ${tx.r(bb)}`);
    if (lt) {
      const Mc = criticalMoment(p, E, G, Lb, 1) * Cb;
      const lam = Math.sqrt((bb * p.Z * Fy) / Mc);
      const al = rolled ? 0.21 : 0.49; // cl. 8.2.2: rolled or welded
      const ph = 0.5 * (1 + al * (lam - 0.2) + lam * lam);
      chi = lam <= 0.4 ? 1 : Math.min(1, 1 / (ph + Math.sqrt(ph * ph - lam * lam)));
      tex.push(
        `M_{cr} = ${tx.q(Mc, 'moment')}\\quad (L_{LT} = ${tx.q(Lb, 'len')},\\; C_1 = ${tx.r(Cb)})`,
        `\\lambda_{LT} = \\sqrt{\\frac{\\beta_b Z_p f_y}{M_{cr}}} = ${tx.r(lam)},\\quad \\chi_{LT} = ${tx.r(chi)}\\quad (\\alpha_{LT} = ${al})`,
      );
    }
    const Mc = Math.min((chi * bb * p.Z * Fy) / g0, (1.2 * p.S * Fy) / g0);
    tex.push(
      `M_d = \\chi_{LT}\\beta_b Z_p \\frac{f_y}{\\gamma_{m0}} \\le 1.2 Z_e\\frac{f_y}{\\gamma_{m0}} = ${tx.q(Mc, 'moment')}`,
    );
    return {
      Mc,
      tex,
      ref: 'IS 800:2007 cl. 8.2',
      ltb: chi < 0.97,
      slender: cls === 4,
    };
  }
  if (
    sec.src !== 'draw' &&
    !p.weak &&
    (sec.shape === 'i' || sec.shape === 'channel') &&
    p.Cw > 0 &&
    p.J > 0
  ) {
    const h0 = d.d - d.tf;
    const c = sec.shape === 'i' ? 1 : (h0 / 2) * Math.sqrt(p.Iy / p.Cw);
    const S = p.S;
    const rts = Math.sqrt(Math.sqrt(p.Iy * p.Cw) / S);
    const Lp = 1.76 * p.ry * Math.sqrt(E / Fy);
    const a = (p.J * c) / (S * h0);
    const Lr =
      ((1.95 * rts * E) / (0.7 * Fy)) * Math.sqrt(a + Math.sqrt(a * a + 6.76 * ((0.7 * Fy) / E) ** 2));
    const MP = Fy * p.Z;
    Mn = MP;
    ref = 'AISC 360-16 F2';
    tex.push(
      `M_p = F_y Z_x = ${tx.q(MP, 'moment')}`,
      `L_p = ${tx.q(Lp, 'len')},\\quad L_r = ${tx.q(Lr, 'len')},\\quad L_b = ${tx.q(Lb || 0, 'len')},\\quad C_b = ${tx.r(Cb)}`,
    );
    if (Lb > Lr) {
      const F = ((Cb * Math.PI * Math.PI * E) / (Lb / rts) ** 2) * Math.sqrt(1 + 0.078 * a * (Lb / rts) ** 2);
      Mn = Math.min(MP, F * S);
      state = 'Elastic lateral-torsional buckling';
      tex.push(
        `F_{cr} = \\frac{C_b\\pi^2E}{(L_b/r_{ts})^2}\\sqrt{1+0.078\\frac{Jc}{S_xh_0}\\left(\\frac{L_b}{r_{ts}}\\right)^2} = ${tx.q(F, 'stress')}`,
      );
    } else if (Lb > Lp) {
      Mn = Math.min(MP, Cb * (MP - ((MP - 0.7 * Fy * S) * (Lb - Lp)) / (Lr - Lp)));
      state = 'Inelastic lateral-torsional buckling';
      tex.push(`M_n = C_b\\left[M_p-(M_p-0.7F_yS_x)\\frac{L_b-L_p}{L_r-L_p}\\right] = ${tx.q(Mn, 'moment')}`);
    }
    const f = loc[0];
    if (f && f.l > f.lp) {
      const kc = clamp(4 / Math.sqrt(loc[1].l), 0.35, 0.76);
      const F =
        f.l <= f.lr
          ? MP - ((MP - 0.7 * Fy * S) * (f.l - f.lp)) / (f.lr - f.lp)
          : (0.9 * E * kc * S) / f.l ** 2;
      if (F < Mn) {
        Mn = F;
        state = 'Flange local buckling';
        ref = 'AISC 360-16 F3';
        tex.push(`M_n = ${tx.q(F, 'moment')}\\quad \\text{(flange local buckling, F3)}`);
      }
    }
  } else if ((sec.shape === 'rhs' || sec.shape === 'box') && sec.src !== 'draw' && !p.weak) {
    const MP = Fy * p.Z;
    const [f, w] = loc;
    Mn = MP;
    ref = 'AISC 360-16 F7';
    tex.push(`M_p = F_yZ = ${tx.q(MP, 'moment')}`);
    if (f.l > f.lp) {
      const F = f.l <= f.lr ? Math.min(MP, MP - (MP - My) * (3.57 * f.l * Math.sqrt(Fy / E) - 4)) : 0.85 * My;
      if (F < Mn) {
        Mn = F;
        state = 'Flange local buckling';
        tex.push(`M_n = ${tx.q(F, 'moment')}\\quad\\text{(flange local buckling)}`);
      }
    }
    if (w.l > w.lp) {
      const F = Math.min(MP, MP - (MP - My) * (0.305 * w.l * Math.sqrt(Fy / E) - 0.738));
      if (F < Mn) {
        Mn = F;
        state = 'Web local buckling';
        tex.push(`M_n = ${tx.q(F, 'moment')}\\quad\\text{(web local buckling)}`);
      }
    }
  } else if ((sec.shape === 'pipe' || sec.shape === 'shell') && loc[0]) {
    const w = loc[0];
    const MP = Fy * p.Z;
    Mn = MP;
    ref = 'AISC 360-16 F8';
    tex.push(`M_p = F_yZ = ${tx.q(MP, 'moment')},\\quad D/t = ${tx.r(w.l)}`);
    if (w.l > w.lp) {
      Mn = Math.min(MP, w.l <= w.lr ? ((0.021 * E) / w.l + Fy) * p.S : ((0.33 * E) / w.l) * p.S);
      state = 'Wall local buckling';
      tex.push(`M_n = ${tx.q(Mn, 'moment')}\\quad\\text{(wall local buckling)}`);
    }
  } else if (sec.shape === 'i' && p.weak) {
    Mn = Mp;
    ref = 'AISC 360-16 F6';
    tex.push(`M_n = \\min(F_yZ_y,\\,1.6F_yS_y) = ${tx.q(Mn, 'moment')}`);
  } else if (sec.shape === 'rect' && !p.weak) {
    const MP = Math.min(Fy * p.Z, 1.6 * My);
    Mn = MP;
    ref = 'AISC 360-16 F11';
    const q = (Lb * d.h) / d.b ** 2;
    if (q > (0.08 * E) / Fy) {
      Mn =
        q <= (1.9 * E) / Fy
          ? Math.min(MP, Cb * (1.52 - (0.274 * q * Fy) / E) * My)
          : Math.min(MP, ((1.9 * E * Cb) / q) * p.S);
      state = 'Lateral-torsional buckling';
    }
    tex.push(`M_n = ${tx.q(Mn, 'moment')},\\quad L_bd/t^2 = ${tx.r(q)}`);
  } else if (sec.shape === 'round') {
    Mn = Mp;
    ref = 'AISC 360-16 F11';
    tex.push(`M_n = \\min(F_yZ,\\,1.6F_yS) = ${tx.q(Mn, 'moment')}`);
  } else {
    Mn = My;
    ref = 'First yield';
    state = 'First yield (shape outside F2 to F11 as set up here)';
    tex.push(`M_n = F_yS_{min} = ${tx.q(My, 'moment')}`);
  }
  const Mc = Mn * kf;
  tex.push(
    m === 'aiscA'
      ? `M_{allow} = \\frac{M_n}{\\Omega} = \\frac{${tx.n(Mn, 'moment')}}{1.67} = ${tx.q(Mc, 'moment')}`
      : `\\phi M_n = 0.9\\times ${tx.n(Mn, 'moment')} = ${tx.q(Mc, 'moment')}`,
  );
  return {
    Mc,
    tex,
    ref,
    state,
    ltb: /torsional/.test(state),
    slender: loc.some((q) => q.l > q.lr),
  };
}

/** Shear capacity as a force. */
export function shearCap(o, sec, p, mat) {
  const { E, Fy } = mat;
  const d = sec.d || {};
  const m = o.method;
  const tex = [];
  if (m === 'asd') {
    const F = o.kv * Fy;
    tex.push(
      `\\tau_{allow} = ${o.kv}F_y = ${tx.q(F, 'stress')}`,
      `V_{allow} = \\tau_{allow}\\frac{I\\,b}{Q} = ${tx.q(F / p.tk, 'force')}`,
    );
    return {
      Vc: F / p.tk,
      tex,
      ref: `${o.kv} Fy on peak VQ/Ib`,
    };
  }
  let Aw;
  let Cv = 1;
  let ref;
  let om = 1.67;
  let ph = 0.9;
  const std = sec.src !== 'draw';
  if (std && !p.weak && (sec.shape === 'i' || sec.shape === 'channel')) {
    Aw = d.d * d.tw;
    const h = (d.d - 2 * Math.max(d.k || 0, d.tf)) / d.tw;
    const q = Math.sqrt(E / Fy);
    if (sec.shape === 'i' && sec.src === 'cat' && h <= 2.24 * q) {
      om = 1.5;
      ph = 1;
    } else if (h > 1.1 * Math.sqrt(5.34) * q) {
      Cv = (1.1 * Math.sqrt(5.34) * q) / h;
    }
    ref = 'G2.1';
    tex.push(`A_w = d\\,t_w = ${tx.q(Aw, 'area')},\\quad h/t_w = ${tx.r(h)},\\quad C_{v1} = ${tx.r(Cv)}`);
  } else if (std && sec.shape === 'rhs' && !p.weak) {
    Aw = 2 * (d.h - 3 * d.t) * d.t;
    ref = 'G4';
    tex.push(`A_w = 2ht = ${tx.q(Aw, 'area')}`);
  } else if (std && (sec.shape === 'pipe' || sec.shape === 'shell')) {
    Aw = p.A / 2;
    ref = 'G5';
    tex.push(`A_g/2 = ${tx.q(Aw, 'area')}`);
  } else {
    Aw = 1 / p.tk;
    ref = 'peak VQ/Ib';
    tex.push(`\\frac{Ib}{Q} = ${tx.q(Aw, 'area')}`);
  }
  if (m === 'is800') {
    const Vc = (Aw * Cv * Fy) / (Math.sqrt(3) * 1.1);
    tex.push(`V_d = \\frac{A_v f_{yw}}{\\sqrt3\\,\\gamma_{m0}} = ${tx.q(Vc, 'force')}`);
    return {
      Vc,
      tex,
      ref: 'IS 800:2007 cl. 8.4',
    };
  }
  const Vn = 0.6 * Fy * Aw * Cv;
  const Vc = m === 'aiscA' ? Vn / om : ph * Vn;
  tex.push(
    `V_n = 0.6F_yA_wC_{v1} = ${tx.q(Vn, 'force')}`,
    m === 'aiscA'
      ? `V_{allow} = V_n/${om} = ${tx.q(Vc, 'force')}`
      : `\\phi V_n = ${ph}V_n = ${tx.q(Vc, 'force')}`,
  );
  return {
    Vc,
    tex,
    ref: 'AISC 360-16 ' + ref,
  };
}

export function axialCap(o, p, mat, N, Kx, Ky) {
  const { E, Fy } = mat;
  const lam = Math.max(Kx / p.r, (Ky || 0) / p.ry);
  const Fe = (Math.PI * Math.PI * E) / lam ** 2;
  let F;
  let tex = [];
  if (N >= 0) {
    const k = {
      asd: o.ka,
      aiscA: 1 / 1.67,
      aiscL: 0.9,
      is800: 1 / 1.1,
    }[o.method];
    return {
      Nc: k * Fy * p.A,
      tex: [`N_{t} = ${tx.r(k)}F_yA = ${tx.q(k * Fy * p.A, 'force')}`],
      lam,
    };
  }
  if (o.method === 'asd') {
    F = (o.ka * Fe * Fy) / (Fe ** 1.4 + Fy ** 1.4) ** (1 / 1.4);
  } else if (o.method === 'is800') {
    const l = Math.sqrt(Fy / Fe);
    const ph = 0.5 * (1 + 0.49 * (l - 0.2) + l * l);
    F = (Math.min(1, 1 / (ph + Math.sqrt(ph * ph - l * l))) * Fy) / 1.1;
  } else {
    F =
      (Fy / Fe <= 2.25 ? 0.658 ** (Fy / Fe) : (0.877 * Fe) / Fy) *
      Fy *
      (o.method === 'aiscA' ? 1 / 1.67 : 0.9);
  }
  tex.push(
    `KL/r = ${tx.r(lam)},\\quad F_e = \\frac{\\pi^2E}{(KL/r)^2} = ${tx.q(Fe, 'stress')}`,
    `N_c = ${tx.q(F, 'stress')}\\times A = ${tx.q(F * p.A, 'force')}`,
  );
  return {
    Nc: F * p.A,
    tex,
    lam,
  };
}

/** Peak von Mises stress through the depth at one station. */
export function vmAt(p, M, V, N) {
  let b = 0;
  let y = 0;
  let sg = 0;
  let ta = 0;
  const g = p.geo;
  const a = N / p.A;
  const kM = p.near ? (M * p.near.S) / p.near.I / p.S : M / p.I; // interpolated tapers borrow the nearest tabulated profile
  for (const q of g.prof) {
    if (q.b < 1e-6) {
      const s = Math.abs(a - kM * (q.y - g.yc));
      if (s > b) {
        b = s;
        y = q.y;
        sg = a - kM * (q.y - g.yc);
        ta = 0;
      }
      continue;
    }
    const s = a - kM * (q.y - g.yc);
    const t = (V * q.Q) / (g.I * q.b);
    const e = Math.sqrt(s * s + 3 * t * t);
    if (e > b) {
      b = e;
      y = q.y;
      sg = s;
      ta = t;
    }
  }
  return {
    s: b,
    y: y - g.yc,
    sg,
    ta,
  };
}
