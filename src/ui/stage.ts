import { fmt } from '../engine/format';
import { SUPPORTS } from '../engine/model';
import { secProblem } from '../engine/section/properties';
import { hasTrain } from '../engine/solver/moving';
import { evalAt } from '../engine/solver/results';
import { unit } from '../engine/units';
import { clamp, esc } from '../engine/util';
import { drawBeam, loadLayout, profile } from '../render/beam';
import { field, fringeLut } from '../render/field';
import { SvgG, UI } from '../render/svg';
import { combinedEnvelope } from './compute';
import { $ } from './dom';
import { checkField } from './fields';
import { html } from './html';
import { LOADS, toolIcon } from './icons';
import { app } from './state';
import { isDark } from './theme';

/* ---------- stage ---------- */
export let geometry = null;

/** Rows of reaction labels reserved while a train is on the beam. */
let levels = 0;

function measureStage() {
  const W = Math.max(300, $('stage').clientWidth);
  const nar = W < 560;
  const ml = nar ? 34 : 60;
  const L = app.m.L;
  const X = (x) => ml + (x / L) * (W - 2 * ml);
  const lay = loadLayout(app.live, 1);
  const train = hasTrain(app.m);
  const hasP = train || app.m.loads.some((l) => l.type === 'point' && !l.off);
  const thick = nar ? 50 : 68;
  const top = Math.max(92, (lay.m.size ? lay.h : 0) + (hasP ? (lay.m.size ? 42 : 86) : 14) + 8);
  const yt0 = top;
  const yb0 = top + thick;
  const prof = profile(app.m, thick, 13);
  const cy = (yt0 + yb0) / 2;
  const R = app.R;
  let lev = R.ok && app.v.reac ? reacLevels(R, X, W) : 0;
  // while the train rolls, keep the height and the deflection scale steady
  const env = train && R.ok ? combinedEnvelope() : null;
  if (env) {
    lev = levels = Math.max(lev, levels);
  } else {
    levels = 0;
  }
  const peak = R.ok ? Math.max(Math.abs(R.max.v.abs.v), Math.abs(env?.worst.v.v ?? 0)) : 0;
  const k = app.v.bend && peak ? 20 / peak : 0;
  const d = (x) => (k ? -evalAt(R, x).v * k : 0);
  const dimY = yb0 + (app.v.reac && R.ok ? 118 + lev * 15 : 66);
  const H = dimY + 16;
  return {
    W,
    H,
    X,
    inv: (p) => clamp((p - ml) / (W - 2 * ml), 0, 1) * L,
    yt0,
    yb0,
    cy,
    prof,
    k,
    d,
    yt: (x) => cy - prof(x) / 2 + d(x),
    yb: (x) => cy + prof(x) / 2 + d(x),
    yc: (x) => cy + d(x),
    dimY,
    ml,
  };
}

function reacLevels(R, X, W) {
  let l = 0;
  let prev = -1e9;
  for (const r of R.reac.slice().sort((a, b) => a.x - b.x)) {
    const n = 1 + +(Math.abs(r.M) > 1e-6) + +(Math.abs(r.Fx) > 1e-9);
    l = Math.max(l, n - 1);
    if (X(r.x) - prev < 92) {
      l = Math.max(l, 1 + (n - 1));
    }
    prev = X(r.x);
  }
  return Math.min(l, 4);
}

export const currentGeometry = () => geometry;

export function drawStage() {
  geometry = measureStage();
  const m = app.live;
  const R = app.R;
  const g = new SvgG();
  const sv = $('beam');
  const T = UI;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const cv = $('field');
  sv.setAttribute('viewBox', `0 0 ${geometry.W} ${geometry.H}`);
  sv.style.height = geometry.H + 'px';
  cv.style.width = geometry.W + 'px';
  cv.style.height = geometry.H + 'px';
  if (cv.width !== Math.round(geometry.W * dpr) || cv.height !== Math.round(geometry.H * dpr)) {
    cv.width = Math.round(geometry.W * dpr);
    cv.height = Math.round(geometry.H * dpr);
  }
  const ok = m.secs.every((s) => !secProblem(s));
  if (ok) {
    app.lg = field(cv.getContext('2d'), m, R, {
      W: geometry.W,
      H: geometry.H,
      X: geometry.X,
      yt: geometry.yt,
      yb: geometry.yb,
      mode: app.v.field,
      dark: isDark(),
      dpr,
    });
  } else {
    cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  }
  // outline and section steps
  const up = [];
  const lo = [];
  const n = 160;
  const xs = [];
  for (let i = 0; i <= n; i++) {
    xs.push((m.L * i) / n);
  }
  for (const s of m.segs) {
    xs.push(s.to - 1e-6 * m.L, Math.min(m.L, s.to + 1e-6 * m.L));
  }
  xs.sort((a, b) => a - b);
  for (const x of xs) {
    up.push([geometry.X(x), geometry.yt(x)]);
    lo.push([geometry.X(x), geometry.yb(x)]);
  }
  g.poly(
    [...up, ...lo.reverse()],
    {
      s: T.ink,
      w: 1.5,
      j: 'round',
    },
    true,
  );
  if (R.ok && app.v.bend) {
    g.line(geometry.X(0), geometry.cy, geometry.X(m.L), geometry.cy, {
      s: T.ink,
      w: 0.8,
      d: '2 5',
      o: 0.4,
    });
  }
  // cut line
  const cx = geometry.X(app.cut);
  g.raw(
    `<g data-part="cut" style="cursor:ew-resize"><line x1="${cx}" y1="${geometry.yt0 - 14}" x2="${cx}" y2="${geometry.yb0 + 12}" stroke="var(--ink)" stroke-width="1.5"/><line x1="${cx}" y1="${geometry.yt0 - 14}" x2="${cx}" y2="${geometry.yb0 + 12}" stroke="transparent" stroke-width="18"/><rect x="${cx - 6}" y="${geometry.yb0 + 8}" width="12" height="12" rx="2" fill="var(--hot)" stroke="var(--ink)" stroke-width="1.4"/></g>`,
  );
  drawBeam(g, m, {
    X: geometry.X,
    yt: geometry.yt,
    yb: geometry.yb,
    yc: geometry.yc,
    yt0: geometry.yt0,
    yb0: geometry.yb0,
    T,
    k: 1,
    sel: app.sel,
    reac: app.v.reac,
    R,
    dims: geometry.dimY,
    hit: true,
    x0: 4,
    x1: geometry.W - 4,
    factors: app.cur.combo.f,
  });
  for (const s of m.segs.slice(0, -1)) {
    const x = geometry.X(s.to);
    const y = geometry.yb(s.to);
    g.raw(
      `<rect class="hnd on" data-id="${s.id}" data-part="seg" x="${x - 6}" y="${y - 6}" width="12" height="12" transform="rotate(45 ${x} ${y})"><title>Drag to move the section change</title></rect>`,
    );
  }
  if (!app.m.sups.length && !m.loads.length) {
    g.text(geometry.W / 2, geometry.yt0 - 40, 'Pick a support or load above, then click on the beam', {
      a: 'middle',
      size: 16,
      f: T.mute,
    });
  }
  sv.innerHTML = String(g);
  sv.classList.toggle('arm', !!app.tool);
  drawLegend();
}

function drawLegend() {
  const el = $('legend');
  if (!el) {
    return;
  }
  if (!app.R.ok || app.v.field === 'plain') {
    el.innerHTML = '';
    return;
  }
  const lg = app.lg || {};
  const txt = {
    fringe: `1 fringe = ${fmt(lg.fringe || 0, 'stress', 2)}`,
    sigma: `compression to tension, ±${fmt(lg.peak || 0, 'stress', 3)}`,
    util: '0 to 100% of yield',
  }[app.v.field];
  if (!el.querySelector('canvas')) {
    el.innerHTML = '<canvas width="240" height="1"></canvas><span></span>';
  }
  el.querySelector('span').textContent = txt;
  el.title =
    app.v.field === 'fringe'
      ? 'What a clear plastic model of this beam would show between crossed polarisers. Each repeat of the colours is one more step of principal stress difference σ1 − σ2.'
      : '';
  const c = el.querySelector('canvas').getContext('2d');
  const im = c.createImageData(240, 1);
  const L = fringeLut()[isDark() ? 0 : 1] as number[];
  const N = fringeLut().N as number;
  for (let i = 0; i < 240; i++) {
    let r;
    let g;
    let b;
    const t = i / 239;
    if (app.v.field === 'fringe') {
      const q = Math.round(((t * 3) / 5) * (N - 1)) * 3;
      r = L[q];
      g = L[q + 1];
      b = L[q + 2];
    } else if (app.v.field === 'sigma') {
      const z = 2 * t - 1;
      const e = Math.abs(z) ** 0.8;
      const a = isDark() ? [58, 60, 62] : [240, 241, 241];
      const q =
        z > 0 ? (isDark() ? [255, 110, 84] : [205, 48, 22]) : isDark() ? [104, 158, 255] : [32, 84, 196];
      [r, g, b] = a.map((v, j) => v + (q[j] - v) * e);
    } else {
      const s: any[] =
        t < 0.33
          ? [[232, 235, 236], [20, 140, 125], t / 0.33]
          : t < 0.66
            ? [[20, 140, 125], [255, 206, 30], (t - 0.33) / 0.33]
            : [[255, 206, 30], [214, 40, 16], (t - 0.66) / 0.34];
      [r, g, b] = s[0].map((v, j) => v + (s[1][j] - v) * s[2]);
    }
    im.data.set([r, g, b, 255], i * 4);
  }
  c.putImageData(im, 0, 0);
}

export function drawTools() {
  const t = (k: string, ld = false) =>
    html`<button
      class="tl"
      data-tool="${ld ? 'L' : 'S'}:${k}"
      aria-label="${ld ? LOADS[k][0] : SUPPORTS[k].label}"
      title="${ld ? `${LOADS[k][0]}. ${LOADS[k][1]}` : `${SUPPORTS[k].label}. ${SUPPORTS[k].help}`}"
    >
      ${toolIcon(k, ld)}
    </button>`;
  $('tools').innerHTML = html`<div class="tset" role="group" aria-label="Loads">
      <span>Loads</span>${Object.keys(LOADS)
        .map((k) => t(k, true))
        .join('')}
    </div>
    <div class="tset" role="group" aria-label="Supports">
      <span>Supports</span>${Object.keys(SUPPORTS)
        .map((k) => t(k))
        .join('')}
    </div>`;
}

export function drawViewbar() {
  const c = app.m.combos;
  const v = app.v;
  const el = $('viewbar');
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') {
    return;
  }
  el.innerHTML = html`<div class="seg" role="group" aria-label="Beam colour">
      ${[
        ['fringe', 'Photoelastic'],
        ['sigma', 'Bending stress'],
        ['util', 'Use of yield'],
        ['plain', 'Plain'],
      ]
        .map(
          ([k, t]) =>
            html`<button
              data-field="${k}"
              class="${v.field === k ? 'on' : ''}"
              aria-pressed="${v.field === k}"
            >
              ${t}
            </button>`,
        )
        .join('')}
    </div>
    ${checkField('v.bend', 'Bend beam')}${checkField('v.reac', 'Reactions')}<label class="chk" for="f-snap"
      >Snap
      <select id="f-snap" style="height:30px;width:auto">
        ${[0, ...(unit('len') === 'ft' ? [1, 3, 6, 12].map((i) => i * 25.4) : [10, 50, 100, 250, 500, 1000])].map((s) => html`<option value="${s}" ${Math.abs(s - v.snap) < 1e-9 ? ' selected' : ''}>${s ? fmt(s, unit('len') === 'ft' ? 'dim' : 'len') : 'auto'}</option>`).join('')}
      </select></label
    >${
      c.length > 1
        ? html`<label class="chk" for="f-cmb"
            >Showing
            <select id="f-cmb" style="height:30px;width:auto">
              ${c.map((q) => html`<option value="${q.id}" ${q.id === app.combo ? ' selected' : ''}>${esc(q.name)}</option>`).join('')}
            </select></label
          >`
        : ''
    }
    <div class="legend" id="legend"></div>`;
  drawLegend();
}
