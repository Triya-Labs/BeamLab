import { fmt, num } from '../engine/format';
import { clamp } from '../engine/util';

/** One result diagram inside box {x0, x1, y, h}. */
export function drawDiagram(g, R, key, o) {
  const { X, y, h, T } = o;
  const c = T[key];
  const k = T.k;
  const s = R.s;
  const ys = s[key];
  const sg = o.flip ? -1 : 1;
  const kind = {
    V: 'force',
    M: 'moment',
    v: 'defl',
    t: 'slope',
    N: 'force',
  }[key];
  let hi = 0;
  let lo = 0;
  for (const v of ys) {
    hi = Math.max(hi, sg * v);
    lo = Math.min(lo, sg * v);
  }
  // band: {x, hi, lo}, an envelope shaded behind the curve
  const band = o.band;
  if (band) {
    for (let i = 0; i < band.x.length; i++) {
      hi = Math.max(hi, sg * band.hi[i], sg * band.lo[i]);
      lo = Math.min(lo, sg * band.hi[i], sg * band.lo[i]);
    }
  }
  if (R.max[key]) {
    hi = Math.max(hi, sg * R.max[key].pos.v, sg * R.max[key].neg.v);
    lo = Math.min(lo, sg * R.max[key].pos.v, sg * R.max[key].neg.v);
  }
  const rng = hi - lo;
  const pt = 17 * k;
  const z = rng > 1e-12 ? y + pt + ((h - 2 * pt) * hi) / rng : y + h / 2;
  const sc = rng > 1e-12 ? (h - 2 * pt) / rng : 0;
  const Y = (v) => z - sg * v * sc;
  if (band && sc) {
    const a = band.x.map((x, i) => [X(x), Y(band.hi[i])]);
    const b = band.x.map((x, i) => [X(x), Y(band.lo[i])]);
    g.poly([...a, ...b.slice().reverse()], { f: c, o: 0.1 }, true);
    for (const edge of [a, b]) {
      g.poly(edge, { s: c, w: 1.1 * k, d: `${4 * k} ${3 * k}`, o: 0.8 });
    }
  }
  const pts = [];
  for (let i = 0; i < s.x.length; i++) {
    const p = [X(s.x[i]), Y(ys[i])];
    const l = pts[pts.length - 1];
    if (l && Math.abs(l[0] - p[0]) < 0.05 * k && Math.abs(l[1] - p[1]) < 0.05 * k) {
      continue;
    }
    pts.push(p);
  }
  if (sc) {
    g.poly(
      [[X(0), z], ...pts, [X(R.m.L), z]],
      {
        f: c,
        o: 0.16,
      },
      true,
    );
  }
  g.line(X(0), z, X(R.m.L), z, {
    s: T.ink,
    w: 0.9 * k,
  });
  if (sc) {
    g.poly(pts, {
      s: c,
      w: 2.1 * k,
      j: 'round',
    });
  }
  // labelled peaks: the two extremes first, then local ones that fit
  const cand = [];
  const n = s.x.length;
  const top = Math.max(Math.abs(hi), Math.abs(lo));
  if (top > 0) {
    const E = R.max[key];
    for (const e of [E.pos, E.neg]) {
      if (Math.abs(e.v) > 1e-6 * top) {
        cand.push({
          x: e.x,
          v: e.v,
          main: 1,
        });
      }
    }
    for (let i = 0; i < n; i++) {
      const v = ys[i];
      if (Math.abs(v) < 0.05 * top) {
        continue;
      }
      const x = s.x[i];
      let a = i;
      let b = i;
      while (a > 0 && s.x[a] > x - R.m.L * 0.012) {
        a--;
      }
      while (b < n - 1 && s.x[b] < x + R.m.L * 0.012) {
        b++;
      }
      let pk = true;
      let eq = true;
      for (let j = a; j <= b; j++) {
        if (v > 0 ? ys[j] > v * (1 + 1e-6) : ys[j] < v * (1 + 1e-6)) {
          pk = false;
        }
        if (Math.abs(ys[j] - v) > 1e-4 * top) {
          eq = false;
        }
      }
      if (pk && !eq) {
        cand.push({
          x,
          v,
        });
      }
    }
    if (band) {
      const far = (list, sign) => {
        let j = 0;
        for (let i = 1; i < band.x.length; i++) {
          if (sign * list[i] > sign * list[j]) {
            j = i;
          }
        }
        return { x: band.x[j], v: list[j], band: 1 };
      };
      for (const e of [far(band.hi, 1), far(band.lo, -1)]) {
        const seen = e.v > 0 ? E.pos.v : E.neg.v;
        if (Math.abs(e.v) > 0.02 * top && Math.abs(e.v) > Math.abs(seen) * 1.002) {
          cand.unshift(e);
        }
      }
    }
    const used = [];
    let cnt = 0;
    for (const q of cand) {
      if (
        used.some((u) => Math.abs(u.x - q.x) < R.m.L * 0.004 && Math.abs(u.v - q.v) < 1e-4 * top) ||
        cnt > 12
      ) {
        continue;
      }
      const t = q.band
        ? `${q.v > 0 ? 'max' : 'min'} ${fmt(q.v, kind)}`
        : q.main
          ? fmt(q.v, kind)
          : num(q.v, kind);
      const w = g.width(t, T.size, q.main);
      const up = sg * q.v > 0;
      const yy = up ? Y(q.v) - 5 * k : Y(q.v) + 13 * k;
      const xx = clamp(X(q.x), o.x0 + w / 2, o.x1 - w / 2);
      if (
        used.some((u) => u.w && Math.abs(u.xx - xx) < (u.w + w) / 2 + 4 * k && Math.abs(u.yy - yy) < 13 * k)
      ) {
        continue;
      }
      g.circle(X(q.x), Y(q.v), 2.6 * k, q.band ? { f: T.bg, s: c, w: 1.4 * k } : { f: c });
      g.text(xx, yy, t, {
        size: T.size,
        a: 'middle',
        f: q.main ? T.ink : T.mute,
        b: q.main,
        halo: 1,
      });
      used.push({
        ...q,
        w,
        xx,
        yy,
      });
      cnt++;
    }
  }
  return {
    z,
    Y,
    sc,
  };
}
