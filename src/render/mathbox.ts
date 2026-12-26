/* Small TeX subset laid out as boxes, so report equations are real vector text.
   measure(font, str) returns the width for size 1. Fonts: main, math, sans, bold. */

const SYMBOLS = {
  Sigma: 'Σ',
  Delta: 'Δ',
  Omega: 'Ω',
  times: '×',
  cdot: '⋅',
  le: '≤',
  ge: '≥',
  approx: '≈',
  ne: '≠',
  pm: '±',
  Rightarrow: '⇒',
  to: '→',
  infty: '∞',
  langle: '⟨',
  rangle: '⟩',
  ldots: '...',
  int: '∫',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  phi: 'ϕ',
  varphi: 'φ',
  chi: 'χ',
  omega: 'ω',
  kappa: 'κ',
  epsilon: 'ϵ',
};

const OPERATORS = new Set(['×', '⋅', '+', '−', '=', '≤', '≥', '≈', '≠', '±', '⇒', '→', '<', '>']);

const GREEK_CHARS = /[α-ωϕϵ]/;

function lex(s) {
  const o = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
      o.push({
        c: m[1],
      });
      i += m[0].length;
      if (/^[a-zA-Z]+$/.test(m[1])) {
        while (s[i] === ' ') {
          i++;
        }
      }
    } else {
      o.push({
        t: c,
      });
      i++;
    }
  }
  return o;
}

export function mathbox(tex, size, measure) {
  const T = lex(tex);
  let i = 0;
  const g = (f, ch, s) => ({
    w: measure(f, ch) * s,
    a: 0.7 * s,
    d: /[()\[\]⟨⟩|∫yjgpqμρβφχ,]/.test(ch) ? 0.22 * s : 0,
    dr: (G, x, y) =>
      G.text(x, y, ch, {
        font: f,
        size: s,
      }),
  });
  const sp = (w) => ({
    w,
    a: 0,
    d: 0,
    dr() {},
  });
  const row = (l) => {
    const w = l.reduce((s, b) => s + b.w, 0);
    return {
      w,
      a: Math.max(0, ...l.map((b) => b.a)),
      d: Math.max(0, ...l.map((b) => b.d)),
      dr(G, x, y) {
        for (const b of l) {
          b.dr(G, x, y);
          x += b.w;
        }
      },
    };
  };
  const raw = () => {
    let n = 0;
    let s = '';
    i++;
    while (i < T.length) {
      const t = T[i++];
      if (t.t === '{') {
        n++;
        continue;
      }
      if (t.t === '}') {
        if (!n) {
          break;
        }
        n--;
        continue;
      }
      s += t.t ?? (t.c === ' ' || t.c === ',' ? ' ' : t.c === '%' ? '%' : '');
    }
    return s;
  };
  const arg = (s) => {
    while (T[i] && T[i].t === ' ') {
      i++;
    }
    if (T[i] && T[i].t === '{') {
      i++;
      const b = list(s, (t) => t.t === '}');
      i++;
      return b;
    }
    return atom(s) || sp(0);
  };
  const paren = (kind, h, d, s) => {
    const w = 0.4 * s;
    const H = h + d;
    return {
      w,
      a: h,
      d,
      dr(G, x, y) {
        const t = y - h;
        const b = y + d;
        const lw = 0.055 * s;
        if (kind === '(' || kind === ')') {
          const q = kind === '(' ? 1 : -1;
          const x0 = kind === '(' ? x + w * 0.74 : x + w * 0.26;
          const p = [];
          for (let k = 0; k <= 14; k++) {
            const u = k / 14;
            const z = 4 * u * (1 - u);
            p.push([x0 - q * w * 0.56 * z ** 0.8, t + H * u]);
          }
          G.poly(p, {
            s: 'ink',
            w: lw * 1.15,
          });
        } else if (kind === '[' || kind === ']') {
          const x0 = kind === '[' ? x + w * 0.3 : x + w * 0.7;
          const x1 = kind === '[' ? x + w * 0.85 : x + w * 0.15;
          G.poly(
            [
              [x1, t],
              [x0, t],
              [x0, b],
              [x1, b],
            ],
            {
              s: 'ink',
              w: lw,
            },
          );
        } else if (kind === '|') {
          G.line(x + w / 2, t, x + w / 2, b, {
            s: 'ink',
            w: lw,
          });
        }
      },
    };
  };
  function atom(s) {
    const t = T[i++];
    if (!t) {
      return null;
    }
    if (t.t != null) {
      const c = t.t;
      if (c === ' ') {
        return sp(0);
      }
      if (c === '{') {
        const b = list(s, (q) => q.t === '}');
        i++;
        return b;
      }
      if (c === '~') {
        return sp(0.28 * s);
      }
      if (c === "'") {
        return g('main', '′', s);
      }
      if (/[a-zA-Z]/.test(c)) {
        return g('math', c, s);
      }
      if (GREEK_CHARS.test(c)) {
        return g('math', c, s);
      }
      const ch = c === '-' ? '−' : c;
      const b = g('main', ch, s);
      return OPERATORS.has(ch)
        ? {
            ...b,
            op: 1,
          }
        : c === ','
          ? row([b, sp(0.12 * s)])
          : b;
    }
    const c = t.c;
    if (c === ',' || c === ':') {
      return sp(0.17 * s);
    }
    if (c === ';') {
      return sp(0.28 * s);
    }
    if (c === '!') {
      return sp(-0.15 * s);
    }
    if (c === 'quad') {
      return sp(s);
    }
    if (c === 'qquad') {
      return sp(2 * s);
    }
    if (c === '%') {
      return g('main', '%', s);
    }
    if (c === '{' || c === '}') {
      return g('main', c, s);
    }
    if (c === 'text' || c === 'mathrm') {
      while (T[i] && T[i].t === ' ') {
        i++;
      }
      const str = raw();
      const parts = str.split(/(⁴|⁶|²|³)/);
      return row(
        parts
          .filter(Boolean)
          .map((p) => p.replace(/·/g, '⋅'))
          .map((p) =>
            /[⁴⁶²³]/.test(p)
              ? ((b) => ({
                  ...b,
                  a: 0.9 * s,
                  dr: (G, x, y) => b.dr(G, x, y - 0.36 * s),
                }))(
                  g(
                    'main',
                    {
                      '²': '2',
                      '³': '3',
                      '⁴': '4',
                      '⁶': '6',
                    }[p],
                    s * 0.68,
                  ),
                )
              : g('main', p, s),
          ),
      );
    }
    if (c === 'frac' || c === 'dfrac' || c === 'tfrac') {
      const z = c === 'tfrac' ? s * 0.7 : s * 0.92;
      const n = arg(z);
      const d = arg(z);
      const w = Math.max(n.w, d.w) + 0.22 * s;
      const ax = 0.25 * s;
      const gp = 0.16 * s;
      return {
        w: w + 0.1 * s,
        a: ax + gp + n.d + n.a,
        d: gp + d.a + d.d - ax,
        dr(G, x, y) {
          x += 0.05 * s;
          n.dr(G, x + (w - n.w) / 2, y - ax - gp - n.d);
          d.dr(G, x + (w - d.w) / 2, y - ax + gp + d.a);
          G.line(x, y - ax, x + w, y - ax, {
            s: 'ink',
            w: 0.05 * s,
          });
        },
      };
    }
    if (c === 'sqrt') {
      const b = arg(s);
      const h = b.a + 0.12 * s;
      const d = b.d + 0.05 * s;
      const q = 0.55 * s;
      return {
        w: b.w + q + 0.1 * s,
        a: h + 0.05 * s,
        d,
        dr(G, x, y) {
          G.poly(
            [
              [x + 0.05 * s, y - 0.28 * s],
              [x + 0.17 * s, y - 0.34 * s],
              [x + 0.32 * s, y + d],
              [x + q, y - h],
              [x + q + b.w + 0.06 * s, y - h],
            ],
            {
              s: 'ink',
              w: 0.055 * s,
            },
          );
          b.dr(G, x + q + 0.02 * s, y);
        },
      };
    }
    if (c === 'left') {
      const o = T[i++];
      const k = o.t ?? (o.c === 'langle' ? '(' : '.');
      const b = list(s, (q) => q.c === 'right');
      i++;
      const e = T[i++];
      const k2 = e.t ?? '.';
      const h = Math.max(b.a, 0.72 * s) + 0.06 * s;
      const d = Math.max(b.d, 0.2 * s) + 0.06 * s;
      return row([k === '.' ? sp(0) : paren(k, h, d, s), b, k2 === '.' ? sp(0) : paren(k2, h, d, s)]);
    }
    if (c === 'begin') {
      while (T[i].t !== '}') {
        i++;
      }
      i++;
      const R = [[]];
      for (;;) {
        const b = list(s * 0.95, (q) => q.t === '&' || q.c === '\\' || q.c === 'end');
        R[R.length - 1].push(b);
        const e = T[i++];
        if (!e || e.c === 'end') {
          while (T[i] && T[i].t !== '}') {
            i++;
          }
          i++;
          break;
        }
        if (e.c === '\\') {
          R.push([]);
        }
      }
      const n = Math.max(...R.map((r) => r.length));
      const W = Array.from(
        {
          length: n,
        },
        (_, k) => Math.max(...R.map((r) => (r[k] ? r[k].w : 0))),
      );
      const lh = 1.25 * s;
      const H = R.length * lh;
      const w = W.reduce((a, b) => a + b, 0) + (n - 1) * 0.9 * s;
      const h = H / 2 + 0.25 * s;
      const d = H / 2 - 0.25 * s;
      const m = {
        w,
        a: h,
        d,
        dr(G, x, y) {
          R.forEach((r, a) => {
            let q = x;
            r.forEach((b, k) => {
              b.dr(G, q + (W[k] - b.w) / 2, y - h + lh * a + 0.9 * s);
              q += W[k] + 0.9 * s;
            });
          });
        },
      };
      return row([paren('[', h, d, s), sp(0.1 * s), m, sp(0.1 * s), paren(']', h, d, s)]);
    }
    if (c === 'bar') {
      const b = arg(s);
      return {
        ...b,
        a: b.a + 0.1 * s,
        dr(G, x, y) {
          b.dr(G, x, y);
          G.line(x + 0.08 * s, y - 0.6 * s, x + b.w, y - 0.6 * s, {
            s: 'ink',
            w: 0.05 * s,
          });
        },
      };
    }
    if (['max', 'min', 'sin', 'cos'].includes(c)) {
      return g('main', c, s);
    }
    if (SYMBOLS[c]) {
      const ch = SYMBOLS[c];
      if (ch === '∫') {
        const z = s * 1.5;
        const b = g('main', ch, z);
        return {
          ...b,
          w: b.w + 0.08 * s,
          a: 0.95 * s,
          d: 0.5 * s,
          big: 1,
          dr: (G, x, y) =>
            G.text(x, y + 0.16 * s, ch, {
              font: 'main',
              size: z,
            }),
        };
      }
      const b = g(GREEK_CHARS.test(ch) ? 'math' : 'main', ch, s);
      return OPERATORS.has(ch)
        ? {
            ...b,
            op: 1,
          }
        : b;
    }
    return sp(0);
  }
  function list(s, stop) {
    const o = [];
    while (i < T.length && !stop(T[i])) {
      let b = atom(s);
      if (!b) {
        break;
      }
      let up = null;
      let dn = null;
      for (;;) {
        const n = T[i];
        if (n && n.t === "'") {
          let c = 0;
          while (T[i] && T[i].t === "'") {
            i++;
            c++;
          }
          up = row(
            Array.from(
              {
                length: c,
              },
              () => g('main', '′', s * 0.72),
            ),
          );
          up.a = 0.5 * s;
        } else if (n && n.t === '^') {
          i++;
          up = arg(s * 0.7);
        } else if (n && n.t === '_') {
          i++;
          dn = arg(s * 0.7);
        } else {
          break;
        }
      }
      if (up || dn) {
        const q = b;
        const u = q.big ? 0.75 * s : Math.max(0.38 * s, q.a - 0.42 * s);
        const l = q.big ? 0.42 * s : Math.max(0.2 * s, q.d + 0.02 * s);
        const w = Math.max(up ? up.w : 0, dn ? dn.w : 0) + 0.04 * s;
        b = {
          w: q.w + w,
          a: Math.max(q.a, up ? u + up.a : 0),
          d: Math.max(q.d, dn ? l + dn.d : 0),
          dr(G, x, y) {
            q.dr(G, x, y);
            if (up) {
              up.dr(G, x + q.w + 0.02 * s, y - u);
            }
            if (dn) {
              dn.dr(G, x + q.w + 0.02 * s, y + l);
            }
          },
        };
      }
      if (b.op) {
        const f = !o.length || o[o.length - 1].op2;
        o.push(
          f
            ? {
                ...b,
                op2: 1,
              }
            : {
                ...row([sp(0.22 * s), b, sp(0.22 * s)]),
                op2: 1,
              },
        );
      } else if (b.w || b.a) {
        o.push(b);
      }
    }
    return row(o);
  }
  return list(size, () => false);
}
