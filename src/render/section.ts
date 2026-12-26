import { num } from '../engine/format';
import { secProps } from '../engine/section/properties';

/** Cross-section outline scaled into a box; returns the mapping. */
export function drawSection(g, sec, bx, T, o: any = {}) {
  const p = o.p || secProps(sec);
  if (!p) {
    return null;
  }
  const G = p.geo;
  const B = G.B;
  const pad = (o.pad ?? 26) * T.k;
  const s = Math.min((bx.w - 2 * pad) / G.w, (bx.h - 2 * pad) / G.h);
  const cx = bx.x + bx.w / 2 - ((B.x0 + B.x1) / 2) * s;
  const cy = bx.y + bx.h / 2 + ((B.y0 + B.y1) / 2) * s;
  const X = (x) => cx + x * s;
  const Y = (y) => cy - y * s;
  const k = T.k;
  const shp = (q, st) => {
    if (q.t === 'circ') {
      g.circle(X(q.x), Y(q.y), q.r * s, st);
    } else {
      g.poly(
        q.p.map((v) => [X(v[0]), Y(v[1])]),
        st,
        true,
      );
    }
  };
  for (const q of p.prims) {
    if (!q.hole) {
      shp(q, {
        f: o.fill || T.steel,
        s: T.ink,
        w: 1.4 * k,
        j: 'round',
      });
    }
  }
  for (const q of p.prims) {
    if (q.hole) {
      shp(q, {
        f: o.bg || T.bg,
        s: T.ink,
        w: 1.4 * k,
        j: 'round',
      });
    }
  }
  if (o.axes !== false) {
    const d = `${7 * k} ${3 * k} ${1.5 * k} ${3 * k}`;
    g.line(X(B.x0) - 12 * k, Y(G.yc), X(B.x1) + 12 * k, Y(G.yc), {
      s: T.M,
      w: 1 * k,
      d,
    });
    g.line(X(G.xc), Y(B.y1) - 9 * k, X(G.xc), Y(B.y0) + 9 * k, {
      s: T.mute,
      w: 0.8 * k,
      d,
    });
    g.circle(X(G.xc), Y(G.yc), 2.8 * k, {
      f: T.M,
    });
  }
  if (o.dims) {
    const sz = T.size;
    const a = X(B.x0);
    const b = X(B.x1);
    const t = Y(B.y1);
    const u = Y(B.y0);
    const yb = u + 15 * k;
    const xl = a - 14 * k;
    g.line(a, yb, b, yb, {
      s: T.mute,
      w: 0.8 * k,
    });
    for (const q of [a, b]) {
      g.line(q, yb - 3 * k, q, yb + 3 * k, {
        s: T.mute,
        w: 0.8 * k,
      });
    }
    g.text((a + b) / 2, yb + 13 * k, num(G.w, 'dim'), {
      size: sz,
      a: 'middle',
      f: T.mute,
    });
    g.line(xl, t, xl, u, {
      s: T.mute,
      w: 0.8 * k,
    });
    for (const q of [t, u]) {
      g.line(xl - 3 * k, q, xl + 3 * k, q, {
        s: T.mute,
        w: 0.8 * k,
      });
    }
    g.text(xl - 4 * k, (t + u) / 2, num(G.h, 'dim'), {
      size: sz,
      a: 'middle',
      f: T.mute,
      rot: -90,
    });
  }
  return {
    X,
    Y,
    s,
    p,
  };
}
