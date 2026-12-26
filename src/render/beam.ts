import { fmt, num, sig } from '../engine/format';
import { isPoint, propsAt, secById, supName } from '../engine/model';
import { secProps } from '../engine/section/properties';
import { unit } from '../engine/units';
import { clamp, esc, lerp } from '../engine/util';
import { arrow, curl, drawSupport } from './symbols';

/** Vertical layout of load blocks so overlapping distributed loads stack. */
export function loadLayout(m, k = 1) {
  const ds = m.loads
    .filter((l) => !l.off && (l.type === 'dist' || l.type === 'temp'))
    .slice()
    .sort((a, b) => +(a.type === 'temp') - +(b.type === 'temp') || b.x2 - b.x - (a.x2 - a.x));
  const top = Math.max(1e-12, ...ds.map((l) => Math.max(Math.abs(l.w1 || 0), Math.abs(l.w2 || 0))));
  const lv = [];
  const out = new Map();
  for (const l of ds) {
    let i = 0;
    while (lv[i] && lv[i].some((q) => q.x < l.x2 - 1e-6 && l.x < q.x2 - 1e-6)) {
      i++;
    }
    (lv[i] = lv[i] || []).push(l);
    out.set(l.id, {
      i,
    });
  }
  let y = 5 * k;
  const base = lv.map((row) => {
    const b = y;
    const h = Math.max(
      ...row.map((l) =>
        l.type === 'temp' ? 9 * k : (12 + (26 * Math.max(Math.abs(l.w1), Math.abs(l.w2))) / top) * k,
      ),
    );
    y += h + 19 * k;
    return b;
  });
  for (const l of ds) {
    const q = out.get(l.id);
    q.b = base[q.i];
    q.f = 1 / top;
  }
  return {
    m: out,
    h: y,
    hq: (w) => (Math.abs(w) < 1e-12 ? 0 : (12 + (26 * Math.abs(w)) / top) * k),
  };
}

/** Loads, supports, reactions and dimensions around the beam body.
    o: {X(x)->px, yt(x), yb(x), yc(x), T, k, sel, reac, R, dims, names, hit} */
export function drawBeam(g, m, o) {
  const T = o.T;
  const k = o.k;
  const { X } = o;
  const lay = loadLayout(m, k);
  const sz = T.size;
  const R = o.R && o.R.ok ? o.R : null;
  const hit = o.hit;
  const tag = (id, part, cls = '') => {
    if (hit) {
      g.open(`data-id="${esc(id)}" data-part="${part}" class="it ${cls}${o.sel === id ? ' on' : ''}"`);
    }
  };
  const end = () => {
    if (hit) {
      g.close();
    }
  };
  const labs = [];
  const put = (x, y, t, st, pad = 3 * k) => {
    const w = g.width(t, st.size || sz, st.b);
    const h = (st.size || sz) * 1.1;
    let x0 = st.a === 'middle' ? x - w / 2 : st.a === 'end' ? x - w : x;
    const dx = clamp(x0, o.x0 ?? -1e9, (o.x1 ?? 1e9) - w) - x0;
    x0 += dx;
    let n = 0;
    while (n++ < 5 && labs.some((q) => x0 < q[2] + pad && q[0] < x0 + w + pad && y - h < q[3] && q[1] < y)) {
      y -= h + 1 * k;
    }
    labs.push([x0, y - h, x0 + w, y]);
    if (cur) {
      tag(cur, 'body');
    }
    g.text(x + dx, y, t, {
      ...st,
      size: st.size || sz,
      halo: 1,
    });
    if (cur) {
      end();
    }
    return y;
  };
  // loads whose case has no factor in the shown combination are drawn faint
  const fade = (l) => (hit && o.factors && !o.factors[l.case || 'D'] ? 'opacity=".35"' : '');
  let cur = null;
  // foundation
  for (const s of m.sups) {
    if (s.type === 'found') {
      tag(s.id, 'body');
      const a = X(s.x);
      const b = X(s.x2);
      const n = Math.max(2, Math.round((b - a) / (22 * k)));
      const yy = [];
      for (let i = 0; i <= n; i++) {
        yy.push(o.yb(s.x + ((s.x2 - s.x) * i) / n));
      }
      const Y = Math.max(...yy) + 14 * k; // flat ground, springs stretch or shorten to reach it
      yy.forEach((y, i) => {
        const x = a + ((b - a) * i) / n;
        const z = (Y - y) / 7;
        const p = [
          [x, y],
          [x, y + z],
        ];
        for (let j = 0; j < 5; j++) {
          p.push([x + (j % 2 ? 3 : -3) * k, y + z * (1.5 + j)]);
        }
        p.push([x, y + z * 6], [x, Y]);
        g.poly(p, {
          s: T.react,
          w: 1.1 * k,
        });
      });
      g.line(a - 4 * k, Y, b + 4 * k, Y, {
        s: T.ink,
        w: 1.5 * k,
      });
      if (hit) {
        g.raw(`<rect class="hit" x="${a}" y="${o.yb0}" width="${b - a}" height="30"/>`);
      }
      end();
      if (hit) {
        for (const [p, x] of [
          ['x', a],
          ['x2', b],
        ]) {
          g.raw(
            `<rect class="hnd${o.sel === s.id ? ' on' : ''}" data-id="${s.id}" data-part="${p}" x="${x - 5}" y="${Y - 6}" width="10" height="12" rx="3"/>`,
          );
        }
      }
      g.text((a + b) / 2, Y + 14 * k, `k = ${fmt(s.kf, 'kf')}`, {
        size: sz,
        a: 'middle',
        f: T.mute,
        halo: 1,
      });
    }
  }
  // distributed and temperature loads
  for (const l of m.loads) {
    if (!l.off && (l.type === 'dist' || l.type === 'temp')) {
      const q = lay.m.get(l.id);
      const a = X(l.x);
      const b = X(l.x2);
      const y0 = o.yt0 - q.b;
      cur = l.id;
      g.open(fade(l));
      tag(l.id, 'body');
      if (l.type === 'temp') {
        g.rect(a, y0 - 7 * k, b - a, 7 * k, {
          f: T.load,
          o: 0.22,
        });
        g.line(a, y0 - 7 * k, b, y0 - 7 * k, {
          s: T.load,
          w: 1.2 * k,
          d: `${4 * k} ${3 * k}`,
        });
      } else {
        const h1 = lay.hq(l.w1);
        const h2 = lay.hq(l.w2);
        g.poly(
          [
            [a, y0],
            [a, y0 - h1],
            [b, y0 - h2],
            [b, y0],
          ],
          {
            f: T.load,
            o: 0.13,
          },
          true,
        );
        g.line(a, y0 - h1, b, y0 - h2, {
          s: T.load,
          w: 1.6 * k,
        });
        g.line(a, y0, b, y0, {
          s: T.load,
          w: 0.7 * k,
          o: 0.5,
        });
        const n = Math.max(2, Math.round((b - a) / (18 * k)));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const w = lerp(l.w1, l.w2, t);
          const h = h1 + (h2 - h1) * t;
          const x = a + (b - a) * t;
          if (h > 5 * k) {
            if (w >= 0) {
              arrow(g, x, y0 - h, x, y0, T.load, 1.05 * k, 5.5 * k);
            } else {
              arrow(g, x, y0, x, y0 - h, T.load, 1.05 * k, 5.5 * k);
            }
          }
        }
      }
      if (hit) {
        g.raw(`<rect class="hit" x="${a}" y="${y0 - 40}" width="${Math.max(1, b - a)}" height="42"/>`);
      }
      end();
      if (hit) {
        const h1 = lay.hq(l.w1) || 7;
        const h2 = lay.hq(l.w2) || 7;
        for (const [p, x, h] of [
          ['x', a, h1],
          ['x2', b, h2],
        ]) {
          g.raw(
            `<rect class="hnd${o.sel === l.id ? ' on' : ''}" data-id="${l.id}" data-part="${p}" x="${x - 5}" y="${y0 - h - 6}" width="10" height="12" rx="3"/>`,
          );
        }
      }
      const same =
        l.type === 'dist' && Math.abs(l.w1 - l.w2) < 1e-9 * Math.max(Math.abs(l.w1), Math.abs(l.w2), 1e-9);
      const u = unit('dist');
      if (l.type === 'temp') {
        put(
          (a + b) / 2,
          y0 - 10 * k,
          [l.dT ? `ΔT ${fmt(l.dT, 'temp', 3)}` : '', l.dG ? `gradient ${fmt(l.dG, 'temp', 3)}` : '']
            .filter(Boolean)
            .join(', ') || 'ΔT 0',
          {
            a: 'middle',
            f: T.load,
          },
        );
      } else if (same) {
        put((a + b) / 2, y0 - lay.hq(l.w1) - 4 * k, fmt(l.w1, 'dist'), {
          a: 'middle',
          f: T.load,
          b: 1,
        });
      } else {
        if (l.w1) {
          put(a, y0 - lay.hq(l.w1) - 4 * k, num(l.w1, 'dist') + (l.w2 ? '' : ' ' + u), {
            a: l.w2 ? 'start' : 'start',
            f: T.load,
            b: 1,
          });
        }
        if (l.w2) {
          put(b, y0 - lay.hq(l.w2) - 4 * k, fmt(l.w2, 'dist'), {
            a: 'end',
            f: T.load,
            b: 1,
          });
        }
      }
      g.close();
    }
  }
  cur = null;
  const drawWheel = (l, x, y) => {
    // an axle of the moving load: it follows the train, so it cannot be picked up
    const r = 6.5 * k;
    const ay = y - 2 * r - 26 * k;
    arrow(g, x, ay, x, y - 2 * r, T.load, 2.3 * k, 9 * k);
    g.circle(x, y - r, r, { f: T.bg, s: T.load, w: 2.2 * k });
    g.circle(x, y - r, 1.6 * k, { f: T.load });
    put(x, ay - 5 * k, fmt(l.F, 'force'), { a: 'middle', f: T.load, b: 1 });
  };
  // point loads and couples
  const pm = Math.max(
    1e-12,
    ...m.loads.filter((l) => l.type === 'point' && !l.off && !l.axle).map((l) => Math.abs(l.F)),
  );
  for (const l of m.loads) {
    if (!l.off && (l.type === 'point' || l.type === 'moment')) {
      const x = X(l.x);
      const y = o.yt(l.x) - 1.5 * k;
      g.open(fade(l));
      if (l.axle) {
        drawWheel(l, x, y);
        g.close();
        continue;
      }
      cur = l.id;
      tag(l.id, 'body');
      if (l.type === 'point') {
        const n =
          Math.max(34, 30 + (lay.m.size ? Math.min(lay.h, 74 * k) / k - 22 : 0)) * k +
          (22 * k * Math.abs(l.F)) / pm;
        const t = ((l.ang ?? 90) * Math.PI) / 180;
        const up = l.F < 0;
        const dx = -Math.cos(t) * n * 0.95;
        const dy = -Math.sin(t) * n;
        const big = 2.3 * k;
        const ax = x + dx;
        const ay = y + dy;
        if (up) {
          arrow(g, x, y, ax, ay, T.load, big, 11 * k);
        } else {
          arrow(g, ax, ay, x, y, T.load, big, 11 * k);
        }
        if (hit) {
          g.raw(`<line class="hitl" x1="${x}" y1="${y}" x2="${ax}" y2="${ay}"/>`);
        }
        end();
        if (hit) {
          g.raw(
            `<circle class="hnd${o.sel === l.id ? ' on' : ''}" data-id="${l.id}" data-part="tail" cx="${ax}" cy="${ay}" r="6"/>`,
          );
        }
        put(
          ax,
          ay - 7 * k,
          fmt(Math.abs(l.F), 'force') + (l.ang != null && l.ang !== 90 ? ` at ${sig(l.ang, 3)}°` : ''),
          {
            a: 'middle',
            f: T.load,
            b: 1,
          },
        );
      } else {
        const yc = o.yc(l.x);
        const r = 21 * k;
        curl(g, x, yc, r, l.M > 0, T.load, 2.3 * k, 10 * k);
        g.circle(x, yc, 2.4 * k, {
          f: T.load,
        });
        if (hit) {
          g.raw(`<circle class="hit" cx="${x}" cy="${yc}" r="27"/>`);
        }
        end();
        put(x, yc - r - 6 * k, fmt(Math.abs(l.M), 'moment'), {
          a: 'middle',
          f: T.load,
          b: 1,
        });
      }
      g.close();
    }
  }
  cur = null;
  // supports and reactions
  for (const s of m.sups) {
    if (s.type !== 'found') {
      const x = X(s.x);
      const y = o.yb(s.x);
      const dir = s.x > m.L * 0.5 ? -1 : 1;
      const h = (o.yb0 - o.yt0) / k;
      tag(s.id, 'body', 'sup');
      const off = R && (R.lifted || []).includes(s.id);
      if (off && hit) {
        g.open('opacity=".4"');
      }
      drawSupport(
        g,
        s.type,
        x,
        s.type === 'fixed' || s.type === 'sleeve' || s.type === 'guide' ? y : off ? o.yb0 : y,
        T,
        k,
        dir,
        {
          h,
          cy: o.yc(s.x),
          oneWay: s.oneWay,
        },
      );
      if (off && hit) {
        g.close();
      }
      if (hit) {
        g.raw(
          `<rect class="hit" x="${x - 17}" y="${s.type === 'hinge' ? o.yc(s.x) - 13 : y - 2}" width="34" height="${s.type === 'hinge' ? 26 : 30}"/>`,
        );
        if (s.type === 'fixed' || s.type === 'sleeve' || s.type === 'guide') {
          g.raw(
            `<rect class="hit" x="${x - 14}" y="${o.yc(s.x) - h / 2 - 10}" width="28" height="${h + 20}"/>`,
          );
        }
      }
      end();
    }
  }
  if (R && o.reac) {
    const top = Math.max(...R.reac.map((r) => Math.abs(r.Fy)), 1e-9);
    const rl = [];
    R.reac.forEach((r) => {
      const x = X(r.x);
      const y0 = Math.max(o.yb0 + 29 * k, o.yb(r.x) + 31 * k);
      const n = Math.min(18 * k + (16 * k * Math.abs(r.Fy)) / top, o.yb0 + 68 * k - y0);
      let ty = o.yb0 + 79 * k;
      const nm = supName(o.names || m, r.id);
      if (Math.abs(r.Fy) > 1e-9) {
        if (r.Fy > 0) {
          arrow(g, x, y0 + n, x, y0, T.react, 2.1 * k, 9 * k);
        } else {
          arrow(g, x, y0, x, y0 + n, T.react, 2.1 * k, 9 * k);
        }
      }
      if (Math.abs(r.Fx) > 1e-9) {
        const d = r.Fx > 0 ? 1 : -1;
        arrow(g, x - d * 40 * k, o.yc(r.x), x - d * 15 * k, o.yc(r.x), T.react, 2 * k, 8 * k);
      }
      const t = [`${nm}  ${fmt(r.Fy, 'force')}`];
      if (Math.abs(r.M) > 1e-6) {
        t.push(`${fmt(Math.abs(r.M), 'moment')} ${r.M > 0 ? '↺' : '↻'}`);
      }
      if (Math.abs(r.Fx) > 1e-9) {
        t.push(`H ${fmt(r.Fx, 'force')}`);
      }
      const w = Math.max(...t.map((q) => g.width(q, sz, 1)));
      let a = clamp(x, (o.x0 ?? -1e9) + w / 2, (o.x1 ?? 1e9) - w / 2);
      let lev = 0;
      while (rl.some((q) => q.l === lev && Math.abs(q.x - a) < (q.w + w) / 2 + 6 * k)) {
        lev++;
      }
      rl.push({
        x: a,
        w,
        l: lev,
      });
      ty += lev * 15 * k;
      t.forEach((q, i) =>
        g.text(a, ty + i * sz * 1.15, q, {
          size: sz,
          a: 'middle',
          f: T.react,
          b: 1,
          halo: 1,
        }),
      );
    });
  }
  if (o.dims != null) {
    const xs = [
      ...new Set(
        [
          0,
          ...m.sups.flatMap((s) => (s.type === 'found' ? [s.x, s.x2] : [s.x])),
          ...m.loads.filter((l) => !l.off && !l.axle).flatMap((l) => (l.x2 != null ? [l.x, l.x2] : [l.x])),
          m.L,
        ].map((x) => +x.toFixed(4)),
      ),
    ].sort((a, b) => a - b);
    const sp = [...new Set([0, ...m.sups.filter(isPoint).map((s) => +s.x.toFixed(4)), m.L])].sort(
      (a, b) => a - b,
    );
    const row = (xs, y, main = 0) => {
      g.line(X(0), y, X(m.L), y, {
        s: T.mute,
        w: 0.8 * k,
      });
      for (const x of xs) {
        g.line(X(x), y - 4 * k, X(x), y + 4 * k, {
          s: T.mute,
          w: 0.8 * k,
        });
        g.line(X(x) - 3 * k, y + 3 * k, X(x) + 3 * k, y - 3 * k, {
          s: T.ink,
          w: 1.2 * k,
        });
      }
      for (let i = 1; i < xs.length; i++) {
        const t = num(xs[i] - xs[i - 1], 'len') + (main ? ' ' + unit('len') : '');
        const w = X(xs[i]) - X(xs[i - 1]);
        if (g.width(t, sz) < w - 2 * k) {
          if (hit && main) {
            g.open(
              `class="dim" data-a="${xs[i - 1]}" data-b="${xs[i]}" tabindex="0" role="button" aria-label="Edit span ${t}"`,
            );
          }
          g.text((X(xs[i]) + X(xs[i - 1])) / 2, y - 4 * k, t, {
            size: sz,
            a: 'middle',
            f: main ? T.ink : T.mute,
            halo: 1,
          });
          if (hit && main) {
            g.close();
          }
        }
      }
    };
    if (xs.length > sp.length) {
      row(xs, o.dims - 19 * k);
    }
    row(sp, o.dims, 1);
  }
}

/** Beam depth profile in pixels: thickness proportional to section depth. */
export function profile(m, maxPx, minPx) {
  let top = 0;
  for (const s of m.segs) {
    for (const id of [s.sec, s.sec2]) {
      if (id) {
        const p = secProps(secById(m, id));
        if (p) {
          top = Math.max(top, p.h);
        }
      }
    }
  }
  return (x) => {
    const p = propsAt(m, x, 1).p;
    return p && top ? Math.max(minPx, (maxPx * p.h) / top) : maxPx;
  };
}
