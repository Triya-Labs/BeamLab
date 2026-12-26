/* Result views: diagrams, section cut, checks, hand calculation, moving load, vibration. */

import { fmt, num, toInput } from '../../engine/format';
import { isPoint } from '../../engine/model';
import { parse } from '../../engine/parse';
import { hasTrain } from '../../engine/solver/moving';
import { evalAt } from '../../engine/solver/results';
import type { Solution } from '../../engine/types';
import { unit } from '../../engine/units';
import { drawDiagram } from '../../render/diagram';
import { SvgG, UI } from '../../render/svg';
import { bandFor, type Band } from '../compute';
import { DIAGRAMS, diagramKeys } from '../diagram-info';
import { $ } from '../dom';
import { checkField } from '../fields';
import { html } from '../html';
import { currentGeometry } from '../stage';
import { moveCut, setCut } from '../stage-editing';
import { app } from '../state';

export interface DiagramView {
  /** Result to draw, the one on screen by default. */
  R?: Solution;
  band?: Band | null;
  X?: (x: number) => number;
  /** Leave out the cut marker. */
  bare?: boolean;
}

export function paintDiagram(key: string, W: number, H: number, o: DiagramView = {}) {
  const g = new SvgG();
  const G = currentGeometry();
  const R = o.R || app.R;
  const X = o.X || G.X;
  for (const s of app.m.sups.filter(isPoint)) {
    g.line(X(s.x), 26, X(s.x), H, {
      s: UI.line,
      w: 1,
    });
  }
  const d = drawDiagram(g, R, key, {
    X,
    y: 26,
    h: H - 28,
    T: UI,
    x0: 6,
    x1: W - 6,
    flip: key === 'M' && app.v.flip,
    band: o.band === undefined ? bandFor(key) : o.band,
  });
  if (!o.bare) {
    const e = evalAt(R, app.cut, app.cut <= 0 ? 1 : -1);
    const x = X(app.cut);
    const y = d.Y(e[key]);
    g.line(x, 0, x, H, {
      s: UI.ink,
      w: 1.5,
    });
    g.circle(x, y, 5, {
      f: 'var(--hot)',
      s: UI.ink,
      w: 1.5,
    });
    g.raw('<g class="hov"></g>');
  }
  return g;
}

export const diagramsPanel = (el: HTMLElement, live: boolean) => {
  const R = app.R;
  const W = el.clientWidth || 700;
  const H = W < 560 ? 150 : 172;
  const ks = diagramKeys(R);
  const e = evalAt(R, app.cut, app.cut <= 0 ? 1 : -1);
  const r = evalAt(R, app.cut, 1);
  const jump = (k, kd) =>
    Math.abs(e[k] - r[k]) > 1e-6 * Math.max(Math.abs(R.max[k].abs.v), 1e-9) &&
    app.cut > 0 &&
    app.cut < app.m.L
      ? `${num(e[k], kd)} left, ${fmt(r[k], kd)} right`
      : fmt(e[k], kd);
  const drawn = [...el.querySelectorAll<HTMLElement>('.dg')].map((d) => d.dataset.dg).join();
  if (!live || drawn !== ks.join()) {
    el.innerHTML = html`<div class="bar">
        <label class="f" style="grid-template-columns:auto 96px auto;min-height:0"
          ><span class="no">Cut at x</span><input id="cutx" inputmode="decimal" autocomplete="off" /><em
            >${unit('len')}</em
          ></label
        >${checkField('v.slope', 'Slope')}${checkField('v.flip', 'Moment on tension side', 'Draws sagging moment below the line')}${app.runs.length > 1 ? checkField('v.env', 'Envelope of combinations') : ''}${hasTrain(app.m) ? checkField('v.roll', 'Envelope of the moving load', 'Shades the highest and lowest value over every position of the train') : ''}
      </div>
      ${ks
        .map(
          (k) =>
            html`<div class="dg" data-dg="${k}">
              <div class="cap"></div>
              <svg role="img"></svg>
            </div>`,
        )
        .join('')}
      <div class="pad" id="vt"></div>`;
    const cx = $('cutx');
    cx.onchange = () => {
      const v = parse(cx.value, 'len');
      if (v != null) {
        setCut(v);
      }
    };
    for (const d of el.querySelectorAll<HTMLElement>('.dg')) {
      bindDiagram(d);
    }
  }
  if (document.activeElement !== $('cutx')) {
    $('cutx').value = toInput(app.cut, 'len');
  }
  for (const d of el.querySelectorAll<HTMLElement>('.dg')) {
    const k = d.dataset.dg;
    const sv = d.querySelector('svg');
    const [n, kd] = DIAGRAMS[k];
    sv.setAttribute('viewBox', `0 0 ${W} ${H}`);
    sv.style.height = H + 'px';
    sv.setAttribute('aria-label', `${n} diagram. Largest value ${fmt(R.max[k].abs.v, kd)}`);
    sv.innerHTML = String(paintDiagram(k, W, H));
    d.querySelector('.cap').innerHTML = `${n}<span>${jump(k, kd)} at the cut</span>`;
  }
  const m = app.live;
  const xs = [
    ...new Set(
      [
        0,
        m.L,
        ...m.sups.flatMap((s) => (s.x2 != null ? [s.x, s.x2] : [s.x])),
        ...m.loads.filter((l) => !l.off).flatMap((l) => (l.x2 != null ? [l.x, l.x2] : [l.x])),
        R.max.M.pos.x,
        R.max.M.neg.x,
        R.max.v.abs.x,
      ]
        .filter(Number.isFinite)
        .map((x) => +x.toFixed(3)),
    ),
  ].sort((a, b) => a - b);
  const two = (k, x, kd) => {
    const a = evalAt(R, x, x <= 0 ? 1 : -1)[k];
    const b = evalAt(R, x, x >= m.L ? -1 : 1)[k];
    const z = 1e-6 * Math.max(Math.abs(R.max[k].abs.v), 1e-9);
    const f = (v) => num(Math.abs(v) < z ? 0 : v, kd);
    return Math.abs(a - b) > z ? `${f(a)} | ${f(b)}` : f(a);
  };
  const box = $('vt');
  clearTimeout(box._t);
  const tab = () => {
    box.innerHTML = html`<h2 style="margin-bottom:6px">Values at key points</h2>
      <div class="scroll">
        <table class="t">
          <thead>
            <tr>
              <th>x, ${unit('len')}</th>
              <th class="r">V, ${unit('force')}</th>
              <th class="r">M, ${unit('moment')}</th>
              <th class="r">Slope, ${unit('slope')}</th>
              <th class="r">Deflection, ${unit('defl')}</th>
            </tr>
          </thead>
          <tbody>
            ${xs
              .map(
                (x) =>
                  html`<tr>
                    <td>${num(x, 'len')}</td>
                    <td class="r">${two('V', x, 'force')}</td>
                    <td class="r">${two('M', x, 'moment')}</td>
                    <td class="r">${two('t', x, 'slope')}</td>
                    <td class="r">${two('v', x, 'defl')}</td>
                  </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
      <p class="help">Two numbers mean the value jumps there: left side | right side.</p>`;
  };
  if (live) {
    box._t = setTimeout(tab, 160);
  } else {
    tab();
  }
};

function bindDiagram(d: HTMLElement) {
  const sv = d.querySelector('svg');
  const k = d.dataset.dg;
  let on = false;
  const px = (e) => e.clientX - sv.getBoundingClientRect().left;
  sv.addEventListener('pointerdown', (e: any) => {
    on = true;
    sv.setPointerCapture(e.pointerId);
    moveCut(px(e));
  });
  sv.addEventListener('pointerup', () => {
    on = false;
  });
  sv.addEventListener('pointercancel', () => {
    on = false;
  });
  sv.addEventListener('pointerleave', () => {
    for (const h of document.querySelectorAll('.hov')) {
      h.innerHTML = '';
    }
  });
  sv.addEventListener('pointermove', (e: any) => {
    if (on) {
      moveCut(px(e));
      return;
    }
    if (e.pointerType !== 'mouse') {
      return;
    }
    const G = currentGeometry();
    const x = G.inv(px(e));
    const v = evalAt(app.R, x, -1)[k];
    const h = sv.querySelector('.hov');
    if (!h) {
      return;
    }
    const g = new SvgG();
    const X = G.X(x);
    const H = sv.clientHeight;
    const t = `${fmt(v, DIAGRAMS[k][1])} at ${num(x, 'len')}`;
    const w = g.width(t, 13);
    const a = X + w + 12 > sv.clientWidth ? 'end' : 'start';
    g.line(X, 0, X, H, {
      s: UI.mute,
      w: 1,
      d: '3 3',
    });
    g.text(X + (a === 'end' ? -6 : 6), H - 6, t, {
      a,
      halo: 1,
      b: 1,
    });
    h.innerHTML = String(g);
  });
}
