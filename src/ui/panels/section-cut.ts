import { vmAt } from '../../engine/checks/capacity';
import { fmt, num, sig, toInput } from '../../engine/format';
import { propsAt, secById } from '../../engine/model';
import { parse } from '../../engine/parse';
import { evalAt } from '../../engine/solver/results';
import { tx } from '../../engine/tex';
import { unit } from '../../engine/units';
import { clamp, clone, esc, lerp } from '../../engine/util';
import { drawBeam, loadLayout, profile } from '../../render/beam';
import { drawSection } from '../../render/section';
import { SvgG, UI } from '../../render/svg';
import { arrow, curl } from '../../render/symbols';
import { $ } from '../dom';
import { html } from '../html';
import { renderMath, texBlock } from '../math';
import { setCut } from '../stage-editing';
import { app } from '../state';
import { drawPanel } from '../tabs';

/* ---------- section cut ---------- */
function cutModel(R, xc) {
  // left part with everything beyond the cut removed
  const m = app.live;
  const mm = clone(m);
  mm.L = xc;
  mm.sups = mm.sups.filter((s) => s.x < xc - 1e-6 && s.type !== 'found');
  mm.loads = mm.loads
    .filter((l) => !l.off && l.x < xc - 1e-6)
    .map((l) => {
      if (l.x2 > xc) {
        if (l.type === 'dist') {
          l.w2 = lerp(l.w1, l.w2, (xc - l.x) / (l.x2 - l.x));
        }
        l.x2 = xc;
      }
      const f = app.cur.combo.f[l.case || 'D'] ?? 0;
      for (const k of ['F', 'M', 'w1', 'w2']) {
        if (l[k] != null) {
          l[k] *= f;
        }
      }
      return l;
    })
    .filter((l) => l.type !== 'temp' && (l.F || l.M || l.w1 || l.w2));
  return mm;
}

export const sectionCutPanel = (el: HTMLElement, live: boolean) => {
  const R = app.R;
  const m = app.live;
  const xc = clamp(app.cut, m.L * 1e-3, m.L);
  const e = evalAt(R, xc, -1);
  const at = propsAt(m, xc, -1);
  const p = at.p;
  const G = p.geo;
  const W = el.clientWidth || 700;
  const nar = W < 860;
  if (!live || !el.querySelector('#cf1')) {
    el.innerHTML = html`<div class="bar">
        <label class="f" style="grid-template-columns:auto 96px auto;min-height:0"
          ><span class="no">Cut at x</span><input id="cutx" inputmode="decimal" /><em
            >${unit('len')}</em
          ></label
        ><input
          type="range"
          id="cutr"
          min="0"
          max="1000"
          style="flex:1;min-width:140px"
          aria-label="Cut position"
        />
      </div>
      <div class="cut">
        <figure style="grid-column:span 12">
          <figcaption>The part left of the cut must balance</figcaption>
          <svg id="cf1"></svg>
          <div id="cf1t"></div>
        </figure>
        <figure style="grid-column:span 7">
          <figcaption>Stress over the depth</figcaption>
          <svg id="cf2"></svg>
          <p class="help">Drag up or down to choose a fibre.</p>
        </figure>
        <figure style="grid-column:span 5">
          <figcaption>Mohr’s circle at that fibre</figcaption>
          <svg id="cf3"></svg>
        </figure>
        <figure style="grid-column:span 12" id="cft"></figure>
      </div>`;
    $('cutr').oninput = (q: any) => {
      setCut((q.target.value / 1000) * app.m.L);
    };
    $('cutx').onchange = (q: any) => {
      const v = parse(q.target.value, 'len');
      if (v != null) {
        setCut(v);
      }
    };
    const s2 = $('cf2');
    let on = 0;
    const mv = (q) => {
      const r = s2.getBoundingClientRect();
      const b = s2._b;
      app.fy = clamp((b[1] - ((q.clientY - r.top) * b[2]) / r.height) / (b[1] - b[0]), 0, 1);
      drawPanel(true);
    };
    s2.addEventListener('pointerdown', (q: any) => {
      on = 1;
      s2.setPointerCapture(q.pointerId);
      mv(q);
    });
    s2.addEventListener('pointermove', (q: any) => {
      if (on) {
        mv(q);
      }
    });
    for (const t of ['pointerup', 'pointercancel']) {
      s2.addEventListener(t, () => {
        on = 0;
      });
    }
  }
  if (document.activeElement !== $('cutx')) {
    $('cutx').value = toInput(app.cut, 'len');
  }
  if (document.activeElement !== $('cutr')) {
    $('cutr').value = (app.cut / m.L) * 1000;
  }
  {
    // free body
    const w = W - 32;
    const ml = nar ? 34 : 60;
    const mm = cutModel(R, xc);
    const k0 = m.L;
    const X = (x) => ml + (x / k0) * (w - 2 * ml);
    const lay = loadLayout(mm, 1);
    const hasP = mm.loads.some((l) => l.type === 'point');
    const top = Math.max(60, (lay.m.size ? lay.h : 0) + (hasP ? (lay.m.size ? 42 : 86) : 14) + 6);
    const th = 40;
    const yb = top + th;
    const cy = top + th / 2;
    const pr = profile(m, th, 10);
    const H = yb + 92;
    const g = new SvgG();
    const up = [];
    const lo = [];
    for (let i = 0; i <= 80; i++) {
      const x = (xc * i) / 80;
      const z = pr(Math.min(x, xc * 0.9999)) / 2;
      up.push([X(x), cy - z]);
      lo.push([X(x), cy + z]);
    }
    const gh = [];
    const ghl = [];
    for (let i = 0; i <= 40; i++) {
      const x = xc + ((m.L - xc) * i) / 40;
      const z = pr(x) / 2;
      gh.push([X(x), cy - z]);
      ghl.push([X(x), cy + z]);
    }
    if (xc < m.L * 0.999) {
      g.poly(
        [...gh, ...ghl.reverse()],
        {
          s: UI.mute,
          w: 1,
          d: '3 4',
          o: 0.6,
        },
        true,
      );
    }
    g.poly(
      [...up, ...lo.reverse()],
      {
        f: UI.steel,
        s: UI.ink,
        w: 1.5,
      },
      true,
    );
    const fake = {
      ok: true,
      lifted: [],
      reac: R.reac.filter((r) => r.x < xc - 1e-6),
    };
    mm.sups = [];
    drawBeam(g, mm, {
      X,
      yt: (x) => cy - pr(Math.min(x, xc)) / 2,
      yb: (x) => cy + pr(Math.min(x, xc)) / 2,
      yc: () => cy,
      yt0: top,
      yb0: yb - 6,
      T: UI,
      k: 1,
      reac: true,
      R: fake,
      x0: 4,
      x1: w - 4,
      names: m,
    });
    const xx = X(xc);
    const dV = e.V >= 0 ? 1 : -1;
    if (Math.abs(e.V) > 1e-9 * R.scaleF) {
      arrow(g, xx + 9, cy - dV * 24, xx + 9, cy + dV * 24, UI.V, 2.4, 9);
      g.text(xx + 16, cy + 42, `V = ${fmt(Math.abs(e.V), 'force')}`, {
        f: UI.V,
        b: 1,
        halo: 1,
        a: xx > w - 150 ? 'end' : 'start',
      });
    }
    if (Math.abs(e.M) > 1e-9 * R.scaleF * m.L) {
      curl(g, xx + 6, cy, 30, e.M > 0, UI.M, 2.4, 10);
      g.text(xx + (xx > w - 150 ? -40 : 44), cy - 24, `M = ${fmt(Math.abs(e.M), 'moment')}`, {
        f: UI.M,
        b: 1,
        halo: 1,
        a: xx > w - 150 ? 'end' : 'start',
      });
    }
    if (Math.abs(e.N) > 0) {
      const d = e.N > 0 ? 1 : -1;
      arrow(g, xx + (d > 0 ? 14 : 54), cy, xx + (d > 0 ? 54 : 14), cy, UI.N, 2.4, 9);
      g.text(xx + 60, cy + 5, `N = ${fmt(Math.abs(e.N), 'force')}`, {
        f: UI.N,
        b: 1,
        halo: 1,
        a: xx > w - 170 ? 'end' : 'start',
      });
    }
    const s = $('cf1');
    s.setAttribute('viewBox', `0 0 ${w} ${H}`);
    s.style.height = H + 'px';
    s.innerHTML = String(g);
    const up_ = R.reac.filter((r) => r.x < xc - 1e-6);
    const Ru = up_.reduce((a, r) => a + r.Fy, 0);
    const found = m.sups.some((q) => q.type === 'found');
    const t = $('cf1t');
    t.innerHTML = found
      ? ''
      : texBlock(
          `V = \\Sigma R - \\Sigma W = ${tx.n(Ru, 'force')} - ${tx.n(Ru - e.V, 'force').replace(/^-(.*)/, '($&)')} = ${tx.q(Math.abs(e.V) < 1e-7 * R.scaleF ? 0 : e.V, 'force')},\\qquad M = ${tx.q(Math.abs(e.M) < 1e-7 * R.scaleF * m.L ? 0 : e.M, 'moment')}\\;\\text{(${e.M >= 0 ? 'sagging' : 'hogging'})}`,
        );
    if (m.opts.self && !found) {
      t.insertAdjacentHTML(
        'beforeend',
        '<p class="help">Self weight is not drawn but is included in ΣW.</p>',
      );
    }
    renderMath(t);
  }
  const f = app.fy ?? (vmAt(p, e.M, e.V, e.N).y + G.yc - G.B.y0) / G.h;
  const y = G.B.y0 + clamp(f, 0, 1) * G.h;
  const S = (z) => e.N / p.A - (e.M * (z - G.yc)) / p.I;
  const tau = (z) => {
    const pf = G.prof;
    let a = pf[0];
    let b = pf[1];
    for (let i = 0; i + 1 < pf.length; i++) {
      if (pf[i].y <= z + 1e-9 && pf[i + 1].y >= z - 1e-9 && pf[i + 1].y > pf[i].y) {
        a = pf[i];
        b = pf[i + 1];
        if (Math.abs(z - b.y) > 1e-9) {
          break;
        }
      }
    }
    const u = b.y > a.y ? (z - a.y) / (b.y - a.y) : 0;
    const Q = lerp(a.Q, b.Q, u);
    const w = lerp(a.b, b.b, u);
    return w > 1e-6 ? (e.V * Q) / (G.I * w) : 0;
  };
  {
    // section with stress blocks
    const w = nar ? W - 32 : ((W - 32) * 7) / 12 - 9;
    const H = 330;
    const g = new SvgG();
    const bw = w * 0.36;
    const D = drawSection(
      g,
      at.sec,
      {
        x: 0,
        y: 22,
        w: bw,
        h: H - 50,
      },
      UI,
      {
        pad: 20,
        p,
      },
    );
    const y0 = D.Y(G.B.y0);
    const y1 = D.Y(G.B.y1);
    const Y = D.Y(y);
    const st = S(G.B.y1);
    const sb = S(G.B.y0);
    const sm = Math.max(Math.abs(st), Math.abs(sb), 1e-9);
    const c1 = w * 0.53;
    const c2 = w * 0.8;
    const r = w * 0.115;
    $('cf2')._b = [y1, y0, H];
    g.line(c1, y1, c1, y0, {
      s: UI.ink,
      w: 1,
    });
    const Yz = (z) => D.Y(z);
    const xs = (v) => c1 + (v / sm) * r;
    const zero = st * sb < 0 ? G.B.y0 + (G.h * sb) / (sb - st) : null;
    const tri = (za, zb) => {
      const v = S((za + zb) / 2);
      g.poly(
        [
          [c1, Yz(za)],
          [xs(S(za)), Yz(za)],
          [xs(S(zb)), Yz(zb)],
          [c1, Yz(zb)],
        ],
        {
          f: v > 0 ? 'var(--load)' : 'var(--shear)',
          o: 0.3,
        },
        true,
      );
    };
    if (zero == null) {
      tri(G.B.y0, G.B.y1);
    } else {
      tri(G.B.y0, zero);
      tri(zero, G.B.y1);
    }
    g.line(xs(sb), y0, xs(st), y1, {
      s: UI.ink,
      w: 1.8,
    });
    g.text(c1, 14, 'Bending σ', {
      size: 14,
      a: 'middle',
      b: 1,
    });
    g.text(c1, y1 - 6 < 30 ? y1 - 4 : y1 - 6, fmt(st, 'stress', 3), {
      a: 'middle',
      f: st > 0 ? UI.load : UI.V,
      halo: 1,
    });
    g.text(c1, y0 + 16, fmt(sb, 'stress', 3), {
      a: 'middle',
      f: sb > 0 ? UI.load : UI.V,
      halo: 1,
    });
    const tm = Math.max(Math.abs(e.V) * p.tk, 1e-9);
    const pts = G.prof.map((q) => [
      c2 + ((q.b > 1e-6 ? (Math.abs(e.V) * q.Q) / (G.I * q.b) : 0) / tm) * r * 1.25,
      Yz(q.y),
    ]);
    g.poly(
      [[c2, y0], ...pts, [c2, y1]],
      {
        f: 'var(--moment)',
        o: 0.22,
      },
      true,
    );
    g.poly(pts, {
      s: UI.ink,
      w: 1.8,
    });
    g.line(c2, y1, c2, y0, {
      s: UI.ink,
      w: 1,
    });
    g.text(c2 + r * 0.5, 14, 'Shear τ', {
      size: 14,
      a: 'middle',
      b: 1,
    });
    g.text(c2 + r * 0.6, y0 + 16, `peak ${fmt(Math.abs(e.V) * p.tk, 'stress', 3)}`, {
      a: 'middle',
      f: UI.mute,
    });
    g.line(4, Y, w - 4, Y, {
      s: UI.ink,
      w: 1.4,
    });
    g.rect(
      w - 14,
      Y - 6,
      12,
      12,
      {
        f: 'var(--hot)',
        s: UI.ink,
        w: 1.4,
      },
      2,
    );
    g.circle(xs(S(y)), Y, 4, {
      f: 'var(--hot)',
      s: UI.ink,
      w: 1.4,
    });
    g.circle(c2 + (Math.abs(tau(y)) / tm) * r * 1.25, Y, 4, {
      f: 'var(--hot)',
      s: UI.ink,
      w: 1.4,
    });
    const s = $('cf2');
    s.setAttribute('viewBox', `0 0 ${w} ${H}`);
    s.style.height = H + 'px';
    s.innerHTML = String(g);
  }
  const sx = S(y);
  const t = tau(y);
  const c = sx / 2;
  const rr = Math.sqrt(c * c + t * t);
  const s1 = c + rr;
  const s2 = c - rr;
  {
    const w = nar ? W - 32 : ((W - 32) * 5) / 12 - 9;
    const H = 300;
    const g = new SvgG();
    const sc = rr > 1e-9 ? Math.min((w - 90) / (2 * rr + Math.abs(c) * 0.4), (H - 70) / (2 * rr)) : 1;
    const cx = w / 2;
    const cy = H / 2;
    const X = (v) => cx + (v - c) * sc;
    const Yy = (v) => cy + v * sc;
    g.line(14, cy, w - 14, cy, {
      s: UI.mute,
      w: 1,
    });
    if (X(0) > 10 && X(0) < w - 10) {
      g.line(X(0), 18, X(0), H - 18, {
        s: UI.mute,
        w: 1,
      });
    }
    g.text(w - 12, cy - 6, 'σ', {
      a: 'end',
      f: UI.mute,
      size: 15,
    });
    g.text(X(0) + 6, H - 14, 'τ', {
      f: UI.mute,
      size: 15,
    });
    g.circle(X(c), cy, rr * sc, {
      s: UI.ink,
      w: 2,
      f: 'var(--hot)',
    });
    g.o[g.o.length - 1] = g.o[g.o.length - 1].replace(
      'fill="var(--hot)"',
      'fill="var(--hot)" fill-opacity=".22"',
    );
    g.line(X(sx), Yy(t), X(0), Yy(-t), {
      s: UI.ink,
      w: 1.4,
    });
    g.circle(X(sx), Yy(t), 4.5, {
      f: UI.load,
    });
    g.circle(X(0), Yy(-t), 4.5, {
      f: UI.V,
    });
    for (const [v, a, q] of [
      [s1, 'start', 'σ1'],
      [s2, 'end', 'σ2'],
    ] as [number, string, string][]) {
      g.circle(X(v), cy, 3.5, {
        f: UI.ink,
      });
      const tx = clamp(X(v) + (a === 'start' ? 8 : -8), a === 'start' ? 0 : 74, a === 'start' ? w - 76 : w);
      g.text(tx, cy + 18, `${q} ${num(v, 'stress', 3)}`, {
        a,
        b: 1,
        halo: 1,
      });
    }
    g.text(X(c), cy - rr * sc - 7, `τmax ${num(rr, 'stress', 3)}`, {
      a: 'middle',
      b: 1,
      halo: 1,
    });
    const s = $('cf3');
    s.setAttribute('viewBox', `0 0 ${w} ${H}`);
    s.style.height = H + 'px';
    s.innerHTML = String(g);
  }
  const th = rr > 1e-9 ? (0.5 * Math.atan2(2 * t, sx) * 180) / Math.PI : 0;
  const kv = [
    ['Section here', esc(at.sec.name || secById(m, at.s.sec).name)],
    ['Fibre height from the bottom', fmt(y - G.B.y0, 'dim')],
    ['Bending stress σ', fmt(sx, 'stress')],
    ['Shear stress τ = VQ/Ib', fmt(t, 'stress')],
    ['Principal stresses', `${num(s1, 'stress')} and ${fmt(s2, 'stress')}`],
    ['Principal direction', sig(th, 3) + '°'],
    ['Von Mises stress', fmt(Math.sqrt(sx * sx + 3 * t * t), 'stress')],
    ['Share of yield', sig((Math.sqrt(sx * sx + 3 * t * t) / at.mat.Fy) * 100, 3) + '%'],
  ];
  $('cft').innerHTML = html`<dl
    class="kv"
    style="grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:0 34px;margin-top:12px"
  >
    ${kv
      .map(
        ([a, b]) =>
          html`<div
            style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid var(--line)"
          >
            <dt>${a}</dt>
            <dd>${b}</dd>
          </div>`,
      )
      .join('')}
  </dl>`;
};
