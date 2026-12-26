import { isPoint, spec } from '../model';

export function axial(m, P, act, eq, off, rel) {
  const N = P.N;
  const f = new Float64Array(N);
  const kx = new Uint8Array(N);
  let any = false;
  let heat = false;
  const R = {};
  for (const p of act.P) {
    if (Math.abs(p.H) > 1e-9 * Math.abs(p.P || p.H)) {
      f[P.near(p.x)] += p.H;
      any = true;
    }
  }
  eq.forEach((e) => {
    if (e.eT) {
      heat = true;
    }
  });
  const held = m.sups.filter((s) => isPoint(s) && spec(s, rel).x && !(off && off.has(s.id)));
  held.forEach((s) => {
    kx[P.near(s.x)] = 1;
  });
  if (!any && !(heat && held.length > 1)) {
    return {
      ok: true,
      N: new Float64Array(N - 1),
      R,
    };
  }
  if (!held.length) {
    return {
      ok: false,
      err: 'An inclined load pushes the beam sideways and nothing holds it. Change one roller to a pin.',
    };
  }
  // tridiagonal solve
  const k = P.els.map((e) => 1 / e.ea);
  const al = P.els.map((e, i) => e.at.mat.alpha * eq[i].eT * e.h);
  const d = new Float64Array(N);
  const u = new Float64Array(N);
  const l = new Float64Array(N);
  for (let i = 0; i < N - 1; i++) {
    d[i] += k[i];
    d[i + 1] += k[i];
    f[i] -= k[i] * al[i];
    f[i + 1] += k[i] * al[i];
  }
  const D = Float64Array.from(d);
  const b = Float64Array.from(f);
  for (let i = 0; i < N; i++) {
    if (kx[i]) {
      D[i] = 1;
      b[i] = 0;
    }
  }
  const c = (i) => (kx[i] || kx[i + 1] ? 0 : -k[i]);
  for (let i = 1; i < N; i++) {
    l[i] = c(i - 1) / D[i - 1];
    D[i] -= l[i] * c(i - 1);
    b[i] -= l[i] * b[i - 1];
  }
  u[N - 1] = b[N - 1] / D[N - 1];
  for (let i = N - 2; i >= 0; i--) {
    u[i] = (b[i] - c(i) * u[i + 1]) / D[i];
  }
  const Nf = P.els.map((e, i) => {
    const v = k[i] * (u[i + 1] - u[i] - al[i]);
    return v;
  });
  const top = Math.max(...Nf.map(Math.abs), 1e-9);
  for (const s of held) {
    const n = P.near(s.x);
    let r = 0;
    if (n > 0) {
      r += Nf[n - 1];
    }
    if (n < N - 1) {
      r -= Nf[n];
    }
    for (const p of act.P) {
      if (P.near(p.x) === n) {
        r -= p.H;
      }
    }
    R[s.id] = r;
  }
  return {
    ok: true,
    N: Nf.map((x) => (Math.abs(x) < 1e-9 * top ? 0 : x)),
    R,
  };
}
