/* PDF report. The layout is recorded once as primitives in millimetres on A4, then replayed as an SVG preview
   and as vector PDF, so what you see is what you save. */

import { METHODS } from '../engine/checks/capacity';
import { fmt, num, sig } from '../engine/format';
import { handcalc } from '../engine/hand/handcalc';
import { CASES, SUPPORTS, isPoint, secById, supName } from '../engine/model';
import { REGION, ROW, catalogueStatus } from '../engine/section/catalogue';
import { secProps } from '../engine/section/properties';
import { placeText } from '../engine/solver/moving';
import { proof } from '../engine/solver/proof';
import { evalAt } from '../engine/solver/results';
import type { Peak, Place } from '../engine/types';
import { unit } from '../engine/units';
import { drawBeam, loadLayout, profile } from '../render/beam';
import { drawDiagram } from '../render/diagram';
import { field } from '../render/field';
import { mathbox } from '../render/mathbox';
import { drawSection } from '../render/section';
import { INK } from '../render/svg';
import { measureText } from './fonts';
import { Recorder } from './recorder';
import { bandFor, combinedEnvelope } from '../ui/compute';
import { app } from '../ui/state';

export const reportParts = {
  on: {
    input: 1,
    diagrams: 1,
    table: 1,
    checks: 1,
    hand: 1,
    proof: 1,
  } as Record<string, any>,
};

export function compose() {
  const m = app.live;
  const R = app.R;
  const ck = app.ck;
  const g = new Recorder();
  const ML = 16;
  const MR = 194;
  const TOP = 27;
  const BOT = 280;
  const W = MR - ML;
  const I = m.info || {};
  let y = TOP;
  const page = () => {
    g.pages.push([]);
    y = TOP;
  };
  const need = (h) => {
    if (y + h > BOT) {
      page();
    }
  };
  const MU = INK.mute;
  const body = 3.25;
  const H = (t, keep = 24) => {
    need(keep);
    y += 5;
    g.text(ML, y + 3, t, {
      size: 5,
      b: 1,
    });
    y += 5.4;
    g.line(ML, y, MR, y, {
      s: INK.ink,
      w: 0.35,
    });
    y += 4.2;
  };
  const h2 = (t, keep = 18) => {
    need(keep);
    y += 2.6;
    inline(t, body * 1.12, 1);
    y += 1.2;
  };
  function inline(t, sz = body, bold = 0, f?: string) {
    // words and $maths$, wrapped
    const it = [];
    String(t)
      .split(/(\$[^$]+\$)/)
      .forEach((p) => {
        if (/^\$/.test(p)) {
          const b = mathbox(p.slice(1, -1), sz * 1.05, measureText);
          it.push({
            w: b.w,
            b,
          });
        } else {
          p.split(/(\s+)/).forEach((w) => {
            if (!w) {
              return;
            }
            it.push(
              /^\s+$/.test(w)
                ? {
                    sp: 1,
                    w: sz * 0.26,
                  }
                : {
                    w: g.width(w, sz, bold),
                    t: w,
                  },
            );
          });
        }
      });
    let x = ML;
    need(sz * 1.5);
    y += sz * 0.95;
    for (let i = 0; i < it.length; i++) {
      const q = it[i];
      if (q.sp) {
        x += q.w;
        continue;
      }
      const nx = it[i + 1];
      const tail = nx && !nx.sp ? nx.w : 0;
      if (x + q.w + (tail < 6 ? tail : 0) > MR + 0.5 && x > ML) {
        y += sz * 1.5;
        if (y > BOT) {
          page();
          y += sz;
        }
        x = ML;
      }
      if (q.b) {
        q.b.dr(g, x, y);
      } else {
        g.text(x, y, q.t, {
          size: sz,
          b: bold,
          f,
        });
      }
      x += q.w;
    }
    y += sz * 0.55;
  }
  const eq = (t, key?) => {
    let s = 3.5;
    let b = mathbox(t, s, measureText);
    const mw = W - 10;
    if (b.w > mw) {
      const parts = t.split(/\\q?quad/);
      if (parts.length > 1 && !/\\frac\{[^}]*\\quad/.test(t)) {
        let cur = '';
        const out = [];
        for (const p of parts) {
          const n = cur ? cur + '\\quad ' + p : p;
          if (mathbox(n, s, measureText).w > mw && cur) {
            out.push(cur);
            cur = p;
          } else {
            cur = n;
          }
        }
        out.push(cur);
        if (out.length > 1) {
          out.forEach((q) => eq(q, key));
          return;
        }
      }
      s = Math.max(2.3, (s * mw) / b.w);
      b = mathbox(t, s, measureText);
    }
    const h = b.a + b.d + 2.2;
    need(h);
    if (key) {
      g.rect(ML + 3, y, b.w + 5, h, {
        f: '#fff3b8',
      });
    }
    b.dr(g, ML + 5.5, y + 1.1 + b.a);
    y += h + 0.5;
  };
  const table = (head: string[], rows: any[][], o: any = {}) => {
    const off = (i) => (o.al && i && !o.al[i] && o.al[i - 1] ? 2.6 : 0);
    const sz = o.size || 2.95;
    const cw =
      o.w ||
      head.map(
        (h, i) =>
          Math.max(
            g.width(h, sz, 0),
            ...rows.map((r) => (o.math0 && !i ? 12 : g.width(r[i] ?? '', sz, o.total))),
          ) + 4,
      );
    const tot = cw.reduce((a, b) => a + b, 0);
    const f = o.full || tot > W ? W / tot : 1;
    const w = cw.map((v) => v * f);
    const rh = sz * 1.62;
    const hd = () => {
      let x = ML;
      head.forEach((h, i) => {
        g.text((o.al && !o.al[i]) || !i ? x + off(i) : x + w[i] - 1.5, y + sz, h, {
          size: sz,
          f: MU,
          a: (o.al && !o.al[i]) || !i ? 'start' : 'end',
        });
        x += w[i];
      });
      y += rh * 0.95;
      g.line(ML, y, ML + w.reduce((a, b) => a + b, 0), y, {
        s: INK.ink,
        w: 0.25,
      });
      y += 1;
    };
    need(rh * Math.min(4, rows.length + 1));
    y += 1;
    hd();
    rows.forEach((r, j) => {
      if (y + rh > BOT) {
        page();
        hd();
      }
      let x = ML;
      const z = sz * Math.min(1, f < 1 ? f * 1.02 : 1);
      r.forEach((c, i) => {
        if (o.math0 && !i) {
          mathbox(c, sz * 1.05, measureText).dr(g, x, y + sz * 0.95);
        } else {
          g.text((o.al && !o.al[i]) || !i ? x + off(i) : x + w[i] - 1.5, y + sz * 0.95, String(c), {
            size: z,
            a: (o.al && !o.al[i]) || !i ? 'start' : 'end',
            b: (o.total && j === rows.length - 1) || (o.b0 && !i),
            f: o.col && o.col(j, i),
          });
        }
        x += w[i];
      });
      y += rh * 0.88;
      g.line(ML, y, ML + w.reduce((a, b) => a + b, 0), y, {
        s: INK.line,
        w: 0.15,
      });
      y += rh * 0.12 + 0.15;
    });
    y += 1.6;
  };

  // title
  y = 24;
  g.text(ML, y + 5, m.name, {
    size: Math.min(8, (8 * W) / Math.max(W, g.width(m.name, 8, 1))),
    b: 1,
  });
  y += 9.5;
  const L = [
    ['Project', I.project],
    ['Client', I.client],
    ['Document', I.doc],
    ['Revision', I.rev],
    ['Prepared by', I.by],
    ['Checked by', I.chk],
    [
      'Date',
      I.date ||
        new Date().toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
    ],
    ['Combination shown', app.cur.combo.name],
    ['Moving load shown', app.cur.place ? placeText(app.cur.place, m).split(',')[0] : ''],
  ].filter((q) => q[1]);
  L.forEach((q, i) => {
    const c = i % 4;
    const x = ML + (c * W) / 4;
    const yy = y + Math.floor(i / 4) * 9.4;
    g.text(x, yy + 3, q[0], {
      size: 2.7,
      f: MU,
    });
    let v = String(q[1]);
    while (g.width(v, 3.3, 1) > W / 4 - 3 && v.length > 4) {
      v = v.slice(0, -2) + '…';
    }
    g.text(x, yy + 7, v, {
      size: 3.3,
      b: 1,
    });
  });
  y += Math.ceil(L.length / 4) * 9.4 + 2.5;
  if (!R.ok) {
    g.text(ML, y + 5, 'This beam cannot be solved yet: ' + R.err, {
      size: 3.4,
      f: INK.load,
    });
    return addPageFrames(g);
  }
  // verdict band
  const u = ck ? ck.util : 0;
  const bad = u > 1 + 1e-9;
  g.rect(ML, y, W, 21, {
    f: INK.ink,
  });
  g.rect(ML, y, W * 0.34, 21, {
    f: bad ? INK.load : u > 0.9 ? '#ffd21f' : INK.react,
  });
  const wh = '#ffffff';
  const c0 = !bad && u > 0.9 ? INK.ink : wh;
  const dl = ck && ck.defl.length ? ck.defl.reduce((a, b) => (b.ratio > a.ratio ? b : a)) : null;
  g.text(
    ML + 3,
    y + 5,
    `${bad ? 'Fails' : 'Passes'}${ck && ck.gov ? ', governed by ' + ck.gov.title.toLowerCase() : ''}`,
    {
      size: Math.min(
        2.75,
        (2.75 * (W * 0.34 - 5)) /
          g.width(
            `${bad ? 'Fails' : 'Passes'}${ck && ck.gov ? ', governed by ' + ck.gov.title.toLowerCase() : ''}`,
            2.75,
          ),
      ),
      f: c0,
    },
  );
  g.text(ML + 3, y + 13, `${sig(u * 100, 3)}%`, {
    size: 7.6,
    b: 1,
    f: c0,
  });
  g.text(ML + 3, y + 18, METHODS[m.opts.method].label, {
    size: 2.75,
    f: c0,
  });
  const env = app.cur.place ? combinedEnvelope() : null;
  // with a moving load the band shows the worst position
  const far = (k: 'M' | 'V' | 'v') =>
    env && Math.abs(env.worst[k].v) > Math.abs(R.max[k].abs.v) ? env.worst[k] : R.max[k].abs;
  const figures: [string, Peak, string][] = [
    ['Largest moment', far('M'), 'moment'],
    ['Largest shear', far('V'), 'force'],
    ['Largest deflection', far('v'), 'defl'],
  ];
  figures.forEach(([t, e, k], i) => {
    const x = ML + W * (0.34 + 0.22 * i) + 3;
    g.text(x, y + 5, t, {
      size: 2.75,
      f: '#c4c8ca',
    });
    const v = num(e.v, k);
    const z = Math.min(6, (6 * 33) / Math.max(33, g.width(v, 6, 1) + g.width(' ' + unit(k), 3.1)));
    g.text(x, y + 13, v, {
      size: z,
      b: 1,
      f: wh,
    });
    g.text(x + g.width(v, z, 1) + 1.2, y + 13, unit(k), {
      size: 3.1,
      f: wh,
    });
    g.text(
      x,
      y + 18,
      i === 2 && dl && Number.isFinite(dl.over)
        ? `span/${sig(dl.over, 3)}, limit span/${dl.ref.split('/')[1]}`
        : `at x = ${fmt(e.x, 'len')}`,
      {
        size: 2.75,
        f: '#c4c8ca',
      },
    );
  });
  y += 25;
  // beam picture
  {
    const k = INK.k;
    const X = (x) => ML + 12 + (x / m.L) * (W - 24);
    const lay = loadLayout(m, k);
    const hp = m.loads.some((l) => l.type === 'point' && !l.off);
    const th = 13;
    const top = y + Math.max(20, (lay.m.size ? lay.h : 0) + (hp ? (lay.m.size ? 11 : 23) : 5) + 3);
    const cy = top + th / 2;
    const pr = profile(m, th, 3);
    const ks = R.max.v.abs.v ? 3.6 / Math.abs(R.max.v.abs.v) : 0;
    const d = (x) => -evalAt(R, x).v * ks;
    const cw = 1500;
    const ch = Math.round((cw * (th + 9)) / W);
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const s = cw / W;
    field(cv.getContext('2d'), m, R, {
      W: cw,
      H: ch,
      X: (x) => (X(x) - ML) * s,
      yt: (x) => ch / 2 + (d(x) - pr(x) / 2) * s,
      yb: (x) => ch / 2 + (d(x) + pr(x) / 2) * s,
      mode: app.v.field,
      dark: false,
      dpr: 1,
    });
    g.image(cv.toDataURL('image/png'), ML, cy - ch / s / 2, W, ch / s);
    const up = [];
    const lo = [];
    for (let i = 0; i <= 160; i++) {
      const x = (m.L * i) / 160;
      up.push([X(x), cy + d(x) - pr(x) / 2]);
      lo.push([X(x), cy + d(x) + pr(x) / 2]);
    }
    g.poly(
      [...up, ...lo.reverse()],
      {
        s: INK.ink,
        w: 0.32,
      },
      true,
    );
    const lev = Math.max(0, ...R.reac.map((r) => +(Math.abs(r.M) > 1e-6) + +(Math.abs(r.Fx) > 1e-9)));
    drawBeam(g, m, {
      X,
      yt: (x) => cy + d(x) - pr(x) / 2,
      yb: (x) => cy + d(x) + pr(x) / 2,
      yc: (x) => cy + d(x),
      yt0: top,
      yb0: top + th,
      T: INK,
      k,
      reac: true,
      R,
      dims: top + th + 26 + lev * 4,
      x0: ML,
      x1: MR,
    });
    y = top + th + 32 + lev * 4;
  }
  table(
    [
      'Support',
      'Type',
      `x, ${unit('len')}`,
      `Vertical, ${unit('force')}`,
      `Moment, ${unit('moment')}`,
      `Horizontal, ${unit('force')}`,
    ],
    R.reac
      .map((r) => {
        const s = m.sups.find((q) => q.id === r.id);
        return [
          supName(m, r.id),
          SUPPORTS[s.type].label + (r.off ? ' (lifted off)' : ''),
          num(r.x, 'len'),
          num(r.Fy, 'force'),
          num(r.M, 'moment'),
          num(r.Fx, 'force'),
        ];
      })
      .concat(
        m.sups
          .filter((s) => s.type === 'found')
          .map((s) => [
            '',
            'Elastic foundation',
            `${num(s.x, 'len')} to ${num(s.x2, 'len')}`,
            `k = ${fmt(s.kf, 'kf')}`,
            '',
            '',
          ]),
      ),
    {
      full: 1,
      al: [0, 0, 1, 1, 1, 1],
    },
  );
  if (app.warn.length) {
    h2('Points to review');
    for (const w of app.warn) {
      inline(`${w.title}. ${w.text}`, 3.05);
    }
  }
  if (reportParts.on.input) {
    H('Input data', 50);
    const used = [];
    let x0 = 0;
    table(
      [
        `From, ${unit('len')}`,
        `To, ${unit('len')}`,
        'Section',
        'Material',
        `E, ${unit('E')}`,
        `Fy, ${unit('stress')}`,
      ],
      m.segs.map((s) => {
        const a = secById(m, s.sec);
        const b = s.sec2 && s.sec2 !== s.sec ? secById(m, s.sec2) : null;
        const mt = m.mats.find((q) => q.id === s.mat);
        const r = [
          num(x0, 'len'),
          num(s.to, 'len'),
          a.name + (b ? ' to ' + b.name : ''),
          mt.name,
          num(mt.E, 'E'),
          num(mt.Fy, 'stress'),
        ];
        x0 = s.to;
        for (const q of [a, b]) {
          if (q && !used.includes(q)) {
            used.push(q);
          }
        }
        return r;
      }),
      {
        full: 1,
        al: [0, 0, 0, 0, 1, 1],
      },
    );
    for (const s of used.slice(0, 4)) {
      const p = secProps(s);
      if (!p) {
        continue;
      }
      need(50);
      const y0 = y;
      drawSection(
        g,
        s,
        {
          x: ML + 4,
          y: y0,
          w: 50,
          h: 46,
        },
        INK,
        {
          dims: true,
          pad: 36,
        },
      );
      g.text(ML + 62, y0 + 6, s.name, {
        size: 3.6,
        b: 1,
      });
      g.text(
        ML + 62,
        y0 + 10.6,
        s.src === 'cat'
          ? `${REGION[s.cat.reg][0]} catalogue${s.geo ? ', values from dimensions' : ''}`
          : 'Computed from the outline',
        {
          size: 2.8,
          f: MU,
        },
      );
      const kv = [
        ['Area', fmt(p.A, 'area')],
        ['I', fmt(p.I, 'I')],
        ['S top', fmt(p.St, 'S')],
        ['S bottom', fmt(p.Sb, 'S')],
        ['Z', fmt(p.Z, 'S')],
        ['I, other axis', fmt(p.Iy, 'I')],
        ['Shear area', fmt(p.As, 'area')],
        ['r', fmt(p.r, 'dim')],
        ['r, other axis', fmt(p.ry, 'dim')],
        ...(p.J ? [['J', fmt(p.J, 'I')]] : []),
        ...(p.Cw ? [['Cw', fmt(p.Cw, 'Cw')]] : []),
        ['Mass', fmt(p.A * m.mats[0].rho * 1e6, 'mass')],
      ];
      kv.forEach((q, i) => {
        const c = i % 2;
        const x = ML + 62 + c * 59;
        const yy = y0 + 16.5 + Math.floor(i / 2) * 5;
        g.text(x, yy, q[0], {
          size: 2.95,
          f: MU,
        });
        g.text(x + 53, yy, q[1], {
          size: 2.95,
          b: 1,
          a: 'end',
        });
      });
      y = y0 + 49;
    }
    const lr = m.loads
      .filter((l) => !l.off)
      .map((l) =>
        l.type === 'point'
          ? [
              l.axle ? 'Axle of the moving load' : 'Point load',
              fmt(l.F, 'force') + (l.ang !== 90 ? ` at ${sig(l.ang, 3)}°` : ''),
              num(l.x, 'len'),
              CASES[l.case],
            ]
          : l.type === 'moment'
            ? [
                'Moment',
                `${fmt(Math.abs(l.M), 'moment')} ${l.M >= 0 ? 'counter-clockwise' : 'clockwise'}`,
                num(l.x, 'len'),
                CASES[l.case],
              ]
            : l.type === 'dist'
              ? [
                  'Distributed load',
                  Math.abs(l.w1 - l.w2) < 1e-12
                    ? fmt(l.w1, 'dist')
                    : `${num(l.w1, 'dist')} to ${fmt(l.w2, 'dist')}`,
                  `${num(l.x, 'len')} to ${num(l.x2, 'len')}`,
                  CASES[l.case],
                ]
              : [
                  'Temperature',
                  `${fmt(l.dT || 0, 'temp')} uniform, ${fmt(l.dG || 0, 'temp')} bottom minus top`,
                  `${num(l.x, 'len')} to ${num(l.x2, 'len')}`,
                  CASES[l.case],
                ],
      );
    if (m.opts.self) {
      lr.push(['Self weight', 'from section area and density', 'full length', 'Dead']);
    }
    if (lr.length) {
      h2('Loads', 40);
      table(['Load', 'Size', `x, ${unit('len')}`, 'Case'], lr, {
        full: 1,
        al: [0, 0, 0, 0],
      });
    }
    h2('Load combinations');
    const cs = Object.keys(CASES).filter((c) => m.combos.some((q) => q.f[c]));
    table(
      ['Name', 'Used for', ...cs.map((c) => CASES[c])],
      m.combos.map((c) => [
        c.name,
        {
          both: 'Strength and deflection',
          strength: 'Strength',
          service: 'Deflection',
        }[c.kind],
        ...cs.map((k) => sig(c.f[k] || 0, 3)),
      ]),
      {
        full: 1,
        al: [0, 0, ...cs.map(() => 1)],
      },
    );
  }
  const NM = {
    V: 'Shear force',
    M: 'Bending moment',
    t: 'Slope',
    v: 'Deflection',
    N: 'Axial force',
  };
  const KS = ['V', 'M', 't', 'v', ...(Math.abs(R.max.N.abs.v) ? ['N'] : [])];
  if (reportParts.on.diagrams) {
    H('Diagrams', 60);
    const X = (x) => ML + 12 + (x / m.L) * (W - 24);
    for (const k of KS) {
      const hh = KS.length > 4 ? 41 : 48;
      need(hh + 6);
      g.text(
        ML,
        y + 3.4,
        NM[k] + (k === 'M' ? (app.v.flip ? ', sagging drawn down' : ', sagging drawn up') : ''),
        {
          size: 3.3,
          b: 1,
        },
      );
      for (const s of m.sups.filter(isPoint)) {
        g.line(X(s.x), y + 6, X(s.x), y + hh, {
          s: INK.line,
          w: 0.2,
        });
      }
      drawDiagram(g, R, k, {
        X,
        y: y + 4,
        h: hh - 4,
        T: INK,
        x0: ML,
        x1: MR,
        flip: k === 'M' && app.v.flip,
        band: bandFor(k),
      });
      y += hh + 3;
    }
  }
  if (env) {
    H('Moving load', 60);
    inline(
      `Axle loads of ${m.train.map((a) => fmt(a.P, 'force')).join(', ')} at ${m.train.map((a) => num(a.d, 'len')).join(', ')} ${unit('len')} behind the first axle, crossing ${m.opts.movingBoth ? 'in both directions' : 'from left to right'} as live load. The results below are for “${app.cur.combo.name}”, over every position. No impact factor is added.`,
    );
    const at = (p: Place | null) => (p ? placeText(p, m) : 'train off the beam');
    const w = env.worst;
    table(
      ['Worst case', 'Value', 'At section', 'Position of the train'],
      [
        ['Moment', fmt(w.M.v, 'moment'), fmt(w.M.x, 'len'), at(w.M.place)],
        ['Shear', fmt(w.V.v, 'force'), fmt(w.V.x, 'len'), at(w.V.place)],
        ['Deflection', fmt(w.v.v, 'defl'), fmt(w.v.x, 'len'), at(w.v.place)],
        ...R.reac.flatMap((r) => {
          const e = env.R[r.id];
          const name = `Reaction ${supName(m, r.id)}`;
          return [
            [name, fmt(e.max, 'force'), fmt(r.x, 'len'), at(e.maxAt)],
            ...(e.min < -1e-6 * Math.abs(e.max)
              ? [[`${name}, uplift`, fmt(e.min, 'force'), fmt(r.x, 'len'), at(e.minAt)]]
              : []),
          ];
        }),
      ],
      { full: 1, al: [0, 1, 1, 0], b0: 1 },
    );
  }
  if (reportParts.on.table) {
    H('Values along the beam', 40);
    const xs = [
      ...new Set(
        [...Array(21).keys()]
          .map((i) => +((m.L * i) / 20).toFixed(3))
          .concat(
            [
              ...m.sups.map((s) => s.x),
              ...m.loads.filter((l) => !l.off).flatMap((l) => (l.x2 != null ? [l.x, l.x2] : [l.x])),
              R.max.M.abs.x,
              R.max.v.abs.x,
            ].map((x) => +x.toFixed(3)),
          ),
      ),
    ].sort((a, b) => a - b);
    const z = (k) => 1e-7 * Math.max(Math.abs(R.max[k].abs.v), 1e-9);
    const f = (k, x, kd) => {
      const a = evalAt(R, x, x <= 0 ? 1 : -1)[k];
      const b = evalAt(R, x, x >= m.L ? -1 : 1)[k];
      const q = (v) => num(Math.abs(v) < z(k) * 10 ? 0 : v, kd);
      return Math.abs(a - b) > 10 * z(k) ? `${q(a)} | ${q(b)}` : q(a);
    };
    table(
      [
        `x, ${unit('len')}`,
        `V, ${unit('force')}`,
        `M, ${unit('moment')}`,
        `Slope, ${unit('slope')}`,
        `Deflection, ${unit('defl')}`,
      ],
      xs.map((x) => [
        num(x, 'len'),
        f('V', x, 'force'),
        f('M', x, 'moment'),
        f('t', x, 'slope'),
        f('v', x, 'defl'),
      ]),
      {
        full: 1,
      },
    );
    inline('Two numbers mean the value jumps there: left side | right side.', 2.8, 0, MU);
  }
  if (reportParts.on.checks && ck) {
    H('Checks', 78);
    inline(`Method: ${METHODS[m.opts.method].label}. ${METHODS[m.opts.method].note}.`, 3.05);
    const cb = m.combos.length > 1;
    table(
      ['Check', 'Demand', 'Limit', 'Used', 'Reference', ...(cb ? ['Combination'] : [])],
      ck.rows.map((r) => [
        r.title,
        fmt(Math.abs(r.d), r.k),
        fmt(r.c, r.k),
        sig(r.ratio * 100, 3) + '%',
        r.ref,
        ...(cb ? [r.combo || ''] : []),
      ]),
      {
        full: 1,
        al: [0, 1, 1, 1, 0, 0],
        b0: 1,
        col: (j, i) => (i === 3 && !ck.rows[j].ok ? INK.load : undefined),
      },
    );
    for (const r of ck.rows) {
      h2(
        `${r.title}: ${sig(r.ratio * 100, 3)}%${r.x != null ? ` at x = ${fmt(r.x, 'len')}` : ''}${r.place ? `, ${placeText(r.place, m)}` : ''}`,
        16,
      );
      for (const t of r.tex) {
        eq(t);
      }
    }
  }
  if (reportParts.on.hand) {
    const h: any = handcalc(m, R, app.cur.combo.f, ck);
    H('Hand calculation', 40);
    h.blocks.forEach((b, i) => {
      if (b.h) {
        h2(b.h, 22);
      } else if (b.p) {
        inline(b.p);
      } else if (b.e) {
        eq(b.e, b.key);
      } else {
        table(b.t.head, b.t.rows, {
          total: b.t.total,
          math0: b.t.math0,
        });
      }
    });
    if (h.cmp) {
      h2('Agreement with the stiffness method', 30);
      table(
        ['Quantity', 'By hand', 'Stiffness method', 'Difference'],
        h.cmp.map((c) => [c[0], c[1], c[2], c[3] < 1e-6 ? 'none' : sig(c[3] * 100, 2) + '%']),
        {
          math0: 1,
        },
      );
    }
  }
  if (reportParts.on.proof) {
    H('Verification and basis', 50);
    for (const p of proof(R)) {
      inline(
        `${p.ok ? 'Confirmed' : 'Review'}: ${p.label.charAt(0).toLowerCase() + p.label.slice(1)}, $${p.eq}$${p.a != null ? ` (${sig(p.a / 1000, 5)} J against ${sig(p.b / 1000, 5)} J)` : ''}.`,
      );
    }
    y += 2;
    inline(
      'Linear elastic, small-deflection beam theory' +
        (m.opts.shear ? ' with shear deformation (Timoshenko)' : ' (Euler–Bernoulli)') +
        '. Stiffness method with element flexibility integrated along the real section. Sagging moment and upward reactions are positive.',
    );
    inline(
      'Not covered: torsion, bending about two axes, second-order effects, plastic redistribution, connections, fatigue and stiffeners.',
    );
    for (const s of m.secs.filter((q) => q.src === 'cat' && !(q.cat.fl & ROW.checked))) {
      inline(`${s.name}: ${catalogueStatus(s.cat)}`);
    }
    inline('This report is a design aid. A qualified engineer must review it before use.');
  }
  return addPageFrames(g);
}

function addPageFrames(g) {
  const I = app.m.info || {};
  const n = g.pages.length;
  const keep = g.pages;
  keep.forEach((ops, i) => {
    g.pages = [ops];
    if (I.company) {
      g.text(16, 15, I.company, {
        size: 3.4,
        b: 1,
      });
    } else {
      g.text(16, 15, 'Beam Lab', {
        size: 3.4,
        b: 1,
      });
    }
    g.text(194, 15, I.doc ? `${I.doc}${I.rev ? ', rev ' + I.rev : ''}` : 'Beam calculation', {
      size: 3,
      a: 'end',
      f: INK.mute,
    });
    g.line(16, 18, 194, 18, {
      s: INK.ink,
      w: 0.5,
    });
    g.text(16, 289, `${app.m.name}`, {
      size: 2.7,
      f: INK.mute,
    });
    g.text(194, 289, `Page ${i + 1} of ${n}`, {
      size: 2.7,
      a: 'end',
      f: INK.mute,
    });
  });
  g.pages = keep;
  return g;
}
