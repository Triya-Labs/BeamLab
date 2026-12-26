/* ---------- DXF outlines ---------- */
export function parseDxf(t) {
  const L = t.split(/\r?\n/);
  const pr = [];
  for (let i = 0; i + 1 < L.length; i += 2) {
    pr.push([+L[i].trim(), L[i + 1].trim()]);
  }
  let i = pr.findIndex((p, k) => p[0] === 2 && p[1] === 'ENTITIES' && k);
  if (i < 0) {
    i = 0;
  }
  const E = [];
  let e = null;
  for (; i < pr.length; i++) {
    const [c, v] = pr[i];
    if (c === 0) {
      if (v === 'ENDSEC' || v === 'EOF') {
        break;
      }
      e = {
        k: v,
        g: [],
      };
      E.push(e);
    } else if (e) {
      e.g.push([c, v]);
    }
  }
  const iu = pr.findIndex((p) => p[1] === '$INSUNITS');
  const un = iu >= 0 ? +pr[iu + 1][1] : 4;
  const f =
    {
      1: 25.4,
      2: 304.8,
      5: 10,
      6: 1000,
    }[un] || 1;
  const val = (e, c, d = 0) => {
    const q = e.g.find((z) => z[0] === c);
    return q ? +q[1] : d;
  };
  const out = [];
  const segs = [];
  const arc = (cx, cy, r, a0, a1) => {
    const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 36)));
    const o = [];
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n;
      o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return o;
  };
  for (const e of E) {
    if (e.k === 'CIRCLE') {
      out.push({
        t: 'circ',
        x: val(e, 10) * f,
        y: val(e, 20) * f,
        r: val(e, 40) * f,
      });
    } else if (e.k === 'LINE') {
      segs.push([
        [val(e, 10) * f, val(e, 20) * f],
        [val(e, 11) * f, val(e, 21) * f],
      ]);
    } else if (e.k === 'ARC') {
      let a0 = (val(e, 50) * Math.PI) / 180;
      let a1 = (val(e, 51) * Math.PI) / 180;
      if (a1 < a0) {
        a1 += 2 * Math.PI;
      }
      segs.push(arc(val(e, 10) * f, val(e, 20) * f, val(e, 40) * f, a0, a1));
    } else if (e.k === 'LWPOLYLINE') {
      const v = [];
      for (const [c, x] of e.g) {
        if (c === 10) {
          v.push([+x * f, 0, 0]);
        } else if (c === 20 && v.length) {
          v[v.length - 1][1] = +x * f;
        } else if (c === 42 && v.length) {
          v[v.length - 1][2] = +x;
        }
      }
      const cl = val(e, 70) & 1;
      const p = [];
      for (let k = 0; k < v.length; k++) {
        const a = v[k];
        const b = v[(k + 1) % v.length];
        p.push([a[0], a[1]]);
        if (a[2] && (cl || k < v.length - 1)) {
          const th = 4 * Math.atan(a[2]);
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const ch = Math.hypot(dx, dy);
          const h = ch / 2 / Math.tan(th / 2);
          const cx = (a[0] + b[0]) / 2 - (dy / ch) * h;
          const cy = (a[1] + b[1]) / 2 + (dx / ch) * h;
          const a0 = Math.atan2(a[1] - cy, a[0] - cx);
          p.push(...arc(cx, cy, Math.hypot(a[0] - cx, a[1] - cy), a0, a0 + th).slice(1, -1));
        }
      }
      if (
        cl ||
        (p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1e-3)
      ) {
        out.push({
          t: 'poly',
          p,
        });
      } else {
        segs.push(p);
      }
    }
  }
  while (segs.length) {
    let c = segs.pop().slice();
    let ok = true;
    while (ok) {
      ok = false;
      const e = c[c.length - 1];
      for (let k = 0; k < segs.length; k++) {
        const s = segs[k];
        const a = s[0];
        const b = s[s.length - 1];
        if (Math.hypot(a[0] - e[0], a[1] - e[1]) < 1e-2) {
          c.push(...s.slice(1));
          segs.splice(k, 1);
          ok = true;
          break;
        }
        if (Math.hypot(b[0] - e[0], b[1] - e[1]) < 1e-2) {
          c.push(...s.slice().reverse().slice(1));
          segs.splice(k, 1);
          ok = true;
          break;
        }
      }
    }
    if (c.length > 3 && Math.hypot(c[0][0] - c[c.length - 1][0], c[0][1] - c[c.length - 1][1]) < 1e-2) {
      c.pop();
      out.push({
        t: 'poly',
        p: c,
      });
    }
  }
  // a loop inside an odd number of other loops is a hole
  const pt = (q) => (q.t === 'circ' ? [q.x + q.r * 0.999, q.y] : [q.p[0][0], q.p[0][1]]);
  const ins = (q, [x, y]: number[]) => {
    if (q.t === 'circ') {
      return Math.hypot(x - q.x, y - q.y) < q.r;
    }
    let c = false;
    for (let k = 0, j = q.p.length - 1; k < q.p.length; j = k++) {
      const a = q.p[k];
      const b = q.p[j];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
        c = !c;
      }
    }
    return c;
  };
  return out.map((q) => ({
    ...q,
    hole: out.filter((z) => z !== q && ins(z, pt(q))).length % 2 === 1,
  }));
}
