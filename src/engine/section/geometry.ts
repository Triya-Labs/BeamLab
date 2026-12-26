/** Solid x-intervals on the horizontal line at height y. */
function chords(prims, y) {
  let sol = [];
  let hol = [];
  for (const q of prims) {
    let iv = [];
    if (q.t === 'circ') {
      const dy = y - q.y;
      if (Math.abs(dy) < q.r) {
        const c = Math.sqrt(q.r * q.r - dy * dy);
        iv = [[q.x - c, q.x + c]];
      }
    } else {
      const xs = [];
      const p = q.p;
      for (let i = 0, n = p.length; i < n; i++) {
        const a = p[i];
        const b = p[(i + 1) % n];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
          xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
      }
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        iv.push([xs[i], xs[i + 1]]);
      }
    }
    (q.hole ? hol : sol).push(...iv);
  }
  const merge = (v) => {
    v.sort((a, b) => a[0] - b[0]);
    const o = [];
    for (const s of v) {
      const l = o[o.length - 1];
      if (l && s[0] <= l[1] + 1e-9) {
        l[1] = Math.max(l[1], s[1]);
      } else {
        o.push([...s]);
      }
    }
    return o;
  };
  sol = merge(sol);
  if (!hol.length) {
    return sol;
  }
  hol = merge(hol);
  const out = [];
  for (const s of sol) {
    let a = s[0];
    for (const h of hol) {
      if (h[1] <= a) {
        continue;
      }
      if (h[0] >= s[1]) {
        break;
      }
      if (h[0] > a) {
        out.push([a, h[0]]);
      }
      a = Math.max(a, h[1]);
    }
    if (a < s[1]) {
      out.push([a, s[1]]);
    }
  }
  return out;
}

export const rotatePrims = (prims, r) => {
  r = (((r || 0) % 360) + 360) % 360;
  if (!r) {
    return prims;
  }
  const f = r === 90 ? (x, y) => [-y, x] : r === 180 ? (x, y) => [-x, -y] : (x, y) => [y, -x];
  return prims.map((q) => {
    if (q.t === 'circ') {
      const [x, y] = f(q.x, q.y);
      return {
        ...q,
        x,
        y,
      };
    }
    return {
      ...q,
      p: q.p.map((v) => f(v[0], v[1])),
    };
  });
};

export function bounds(prims) {
  let x0 = 1e99;
  let x1 = -1e99;
  let y0 = 1e99;
  let y1 = -1e99;
  for (const q of prims) {
    if (!q.hole) {
      if (q.t === 'circ') {
        x0 = Math.min(x0, q.x - q.r);
        x1 = Math.max(x1, q.x + q.r);
        y0 = Math.min(y0, q.y - q.r);
        y1 = Math.max(y1, q.y + q.r);
      } else {
        for (const [x, y] of q.p) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
    }
  }
  return {
    x0,
    x1,
    y0,
    y1,
  };
}

const GAUSS3 = [
  [-0.7745966692414834, 5 / 9],
  [0, 8 / 9],
  [0.7745966692414834, 5 / 9],
];

/** All section properties from primitives by strip integration. */
export function scan(prims) {
  const B = bounds(prims);
  const H = B.y1 - B.y0;
  if (!(H > 0)) {
    return null;
  }
  let ys = [B.y0, B.y1];
  for (const q of prims) {
    if (q.t === 'circ') {
      for (let i = 0; i <= 72; i++) {
        ys.push(q.y - q.r * Math.cos((Math.PI * i) / 72));
      }
    } else {
      for (const v of q.p) {
        ys.push(v[1]);
      }
    }
  }
  // where edges of different primitives cross, the width changes slope: add those levels too
  const seg = [];
  for (const q of prims) {
    if (q.t === 'poly') {
      q.p.forEach((a, i) => seg.push([a, q.p[(i + 1) % q.p.length]]));
    }
  }
  if (prims.length > 1 && seg.length < 160) {
    for (let i = 0; i < seg.length; i++) {
      for (let j = i + 1; j < seg.length; j++) {
        const [a, b] = seg[i];
        const [c, d] = seg[j];
        const rx = b[0] - a[0];
        const ry = b[1] - a[1];
        const sx = d[0] - c[0];
        const sy = d[1] - c[1];
        const k = rx * sy - ry * sx;
        if (Math.abs(k) < 1e-9) {
          continue;
        }
        const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / k;
        const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / k;
        if (t > 0 && t < 1 && u > 0 && u < 1) {
          ys.push(a[1] + t * ry);
        }
      }
    }
  }
  for (let i = 1; i < 40; i++) {
    ys.push(B.y0 + (H * i) / 40);
  }
  ys = ys
    .filter((y) => y >= B.y0 - 1e-9 && y <= B.y1 + 1e-9)
    .sort((a, b) => a - b)
    .filter((y, i, a) => !i || y - a[i - 1] > H * 1e-7);
  let A = 0;
  let Sy = 0;
  let Sx = 0;
  let Iyy = 0;
  let Ixx = 0;
  let Ixy = 0;
  const st = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const a = ys[i];
    const b = ys[i + 1];
    const h = (b - a) / 2;
    const m = (a + b) / 2;
    let sA = 0;
    let sS = 0;
    for (const [g, w] of GAUSS3) {
      const y = m + g * h;
      let c0 = 0;
      let c1 = 0;
      let c2 = 0;
      for (const [l, r] of chords(prims, y)) {
        c0 += r - l;
        c1 += (r * r - l * l) / 2;
        c2 += (r ** 3 - l ** 3) / 3;
      }
      const W = w * h;
      sA += W * c0;
      sS += W * c0 * y;
      Ixx += W * c0 * y * y;
      Sx += W * c1;
      Iyy += W * c2;
      Ixy += W * c1 * y;
    }
    const width = (y) => chords(prims, y).reduce((s, c) => s + c[1] - c[0], 0);
    const e = (b - a) * 1e-6;
    st.push({
      a,
      b,
      A: sA,
      S: sS,
      ba: width(a + e),
      bb: width(b - e),
      bm: width(m),
    });
    A += sA;
    Sy += sS;
  }
  if (!(A > 0)) {
    return null;
  }
  const yc = Sy / A;
  const xc = Sx / A;
  Ixx -= A * yc * yc;
  Iyy -= A * xc * xc;
  Ixy -= A * xc * yc;
  // first moment Q of the area above y, and shear flow measures
  let Q = 0;
  let qb = 0;
  let e2 = 0;
  let yq = yc;
  const prof = [];
  for (const s of st) {
    const Q0 = Q;
    Q += -(s.S - yc * s.A); // Q rises from the bottom fibre; dQ/dy = −(y − yc)·b
    const Qm = (Q0 + Q) / 2 + ((s.b - s.a) / 8) * (-(s.a - yc) * s.ba + (s.b - yc) * s.bb);
    prof.push(
      {
        y: s.a,
        b: s.ba,
        Q: Q0,
      },
      {
        y: s.b,
        b: s.bb,
        Q,
      },
    );
    for (const [v, b, y] of [
      [Q0, s.ba, s.a],
      [Q, s.bb, s.b],
    ]) {
      if (b > 1e-9 && v / b > qb) {
        qb = v / b;
        yq = y;
      }
    }
    const q2 = (q, b) => (b > 1e-6 ? (q * q) / b : 0);
    e2 += ((s.b - s.a) / 6) * (q2(Q0, s.ba) + 4 * q2(Qm, s.bm) + q2(Q, s.bb));
  }
  // plastic modulus about the equal-area axis
  let acc = 0;
  let yp = yc;
  for (const s of st) {
    if (acc + s.A >= A / 2) {
      let lo = s.a;
      let hi = s.b;
      const f = (y) =>
        acc +
        ((y - s.a) * (s.ba + widthAt(prims, (s.a + y) / 2) * 4 + widthAt(prims, y - (y - s.a) * 1e-6))) / 6;
      for (let k = 0; k < 40; k++) {
        const m = (lo + hi) / 2;
        if (f(m) < A / 2) {
          lo = m;
        } else {
          hi = m;
        }
      }
      yp = (lo + hi) / 2;
      break;
    }
    acc += s.A;
  }
  let Zp = 0;
  for (const s of st) {
    if (s.b <= yp || s.a >= yp) {
      Zp += Math.abs(s.S - yp * s.A);
    } else {
      for (const [u, v] of [
        [s.a, yp],
        [yp, s.b],
      ]) {
        for (const [g, w] of GAUSS3) {
          const y = (u + v) / 2 + (g * (v - u)) / 2;
          Zp += ((w * (v - u)) / 2) * widthAt(prims, y) * Math.abs(y - yp);
        }
      }
    }
  }
  const ct = B.y1 - yc;
  const cb = yc - B.y0;
  const th = Math.abs(Ixy) < 1e-6 * Math.max(Ixx, Iyy) ? 0 : 0.5 * Math.atan2(-2 * Ixy, Ixx - Iyy);
  const R = Math.sqrt(((Ixx - Iyy) / 2) ** 2 + Ixy ** 2);
  return {
    A,
    xc,
    yc,
    I: Ixx,
    Iy: Iyy,
    Ixy,
    theta: th,
    Imax: (Ixx + Iyy) / 2 + R,
    Imin: (Ixx + Iyy) / 2 - R,
    ct,
    cb,
    cl: xc - B.x0,
    cr: B.x1 - xc,
    h: H,
    w: B.x1 - B.x0,
    B,
    St: Ixx / ct,
    Sb: Ixx / cb,
    S: Ixx / Math.max(ct, cb),
    Z: Zp,
    yp,
    qb,
    yq,
    As: e2 > 0 ? (Ixx * Ixx) / e2 : A,
    prof,
  };
}

export const widthAt = (prims, y) => chords(prims, y).reduce((s, c) => s + c[1] - c[0], 0);
